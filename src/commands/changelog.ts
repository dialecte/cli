/**
 * `dialecte changelog check [--base <revision>] | release <x.y.z> [--date YYYY-MM-DD]`: the changelog fragments of the
 * package (`changes/<name>.md`, one per lot). `check` reads every fragment and the Unreleased part, then the released
 * sections: against `--base` when given (CI hands the commit the change goes onto), else against the base branch and
 * where the change left it; `release` folds the fragments, after the Unreleased entries, into a new version section of
 * `CHANGELOG.md` and deletes them, with the no-entry notes (`changes/<name>.none.md`) - nothing written when a fragment
 * or the Unreleased part cannot be read. A version `CHANGELOG.md` already holds is folded again (its entries first, its
 * summary kept) when the base branch has not released it; the base branch is asked, and a refusal says why and what to do.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { readChangelogParts } from '../lib/changelog/changelog-parts.ts'
import {
	CHANGELOG_FILE,
	FOLD_REFUSALS,
	RELEASE_DATE_PATTERN,
	RELEASE_VERSION_PATTERN,
} from '../lib/changelog/changelog.constants.ts'
import { readFragments } from '../lib/changelog/fragments.ts'
import { foldChangelog, readUnreleasedOf } from '../lib/changelog/release-changelog.ts'
import { releasedSectionChanges } from '../lib/changelog/released-sections.ts'
import { sectionItemsOf } from '../lib/changelog/section-items.ts'
import { getArg } from '../lib/config.ts'
import { errorReasonOf } from '../lib/error-reason.ts'
import { SHORT_SHA_LENGTH } from '../lib/gate-records/gate-records.constants.ts'
import { readFilesAtRevision, readGit } from '../lib/git.ts'
import { printOut, textOf } from '../lib/print/print.ts'
import {
	baseBranchReleaseOf,
	releasedChangeMessage,
	releasedTextsOf,
	verifiedCommitOf,
} from '../lib/rules/released-changelog.ts'
import {
	BASE_ENTRY_REASONS,
	CHANGELOG_LINES,
	CHANGELOG_USAGE,
	CHANGELOG_VERBS,
} from './changelog.constants.ts'

import type {
	BaseHolds,
	Fragment,
	FragmentProblem,
	FragmentsRead,
	NoEntryNote,
	ReleaseBase,
	ReleaseFold,
} from '../lib/changelog/changelog.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

export async function run(argv: string[]): Promise<void> {
	const result = runChangelog({ cwd: process.cwd(), argv })
	printOut({ stream: result.exitCode === 0 ? 'stdout' : 'stderr', text: result.output })
	if (result.exitCode !== 0) process.exit(result.exitCode)
}

export function runChangelog(params: { cwd: string; argv: string[] }): CommandResult {
	const [verb, version] = params.argv
	if (!(CHANGELOG_VERBS as readonly (string | undefined)[]).includes(verb)) return usageError()
	const date = getArg(params.argv, 'date') ?? localDay()
	if (
		verb === 'release' &&
		(version === undefined ||
			!RELEASE_VERSION_PATTERN.test(version) ||
			!RELEASE_DATE_PATTERN.test(date))
	)
		return usageError()
	const read = readFragments({ root: params.cwd })
	if (read.problems.length > 0) return problemsOf({ problems: read.problems })
	const file = join(params.cwd, CHANGELOG_FILE)
	const text = existsSync(file) ? readFileSync(file, 'utf8') : undefined
	if (verb === 'check') return checkChangelog({ cwd: params.cwd, argv: params.argv, text, read })
	if (text === undefined || version === undefined)
		return refusedWith({ problem: FOLD_REFUSALS.noChangelog })
	const folded = releaseFold({
		cwd: params.cwd,
		text,
		version,
		date,
		fragments: read.fragments,
		notes: read.notes,
	})
	if (!('text' in folded.result)) return refusedWith({ problem: folded.result.refusal })
	writeFileSync(file, folded.result.text)
	const leftovers = deleteFragments({
		cwd: params.cwd,
		files: [...read.fragments, ...read.notes].map((entry) => entry.file),
	})
	const counted = foldCountOf({ fragments: read.fragments.length, notes: read.notes.length })
	const line = (folded.refolded ? CHANGELOG_LINES.refolded : CHANGELOG_LINES.released)
		.replace('{version}', version)
		.replace('{date}', date)
		.replace('{fragments}', counted)
	const breaking =
		folded.refolded && joinedBreaking({ text, fragments: read.fragments })
			? [CHANGELOG_LINES.refoldBreaking.replace('{version}', version)]
			: []
	return {
		exitCode: leftovers.length > 0 ? 1 : 0,
		output: textOf([line, ...breaking, ...leftovers]),
	}
}

/**
 * The fold of the release: a version `text` already holds is folded again only when the base branch has not released
 * it (no base branch, or one that holds it, refuses). `refolded` says which fold was written.
 */
function releaseFold(params: {
	cwd: string
	text: string
	version: string
	date: string
	fragments: readonly Fragment[]
	notes: readonly NoEntryNote[]
}): ReleaseFold {
	const { cwd, version } = params
	const first = foldChangelog(params)
	if (!('held' in first)) return { result: first, refolded: false }
	const releaseBase = baseBranchReleaseOf({ root: cwd })
	if (releaseBase === undefined)
		return {
			result: { refusal: FOLD_REFUSALS.noBaseBranch.replace('{version}', version) },
			refolded: false,
		}
	const onBase = baseHolds({ cwd, releaseBase, version })
	if ('unreadable' in onBase)
		return {
			result: {
				refusal: FOLD_REFUSALS.baseUnreadable
					.replace('{branch}', () => releaseBase.name)
					.replace('{reason}', () => onBase.unreadable),
			},
			refolded: false,
		}
	if (onBase.holds)
		return {
			result: {
				refusal: FOLD_REFUSALS.releasedOnBase
					.replace('{version}', version)
					.replace('{branch}', () => releaseBase.name),
			},
			refolded: false,
		}
	// `held` cannot come back with `refold`; the mapping satisfies the type
	const again = foldChangelog({ ...params, refold: true })
	return {
		result:
			'held' in again ? { refusal: FOLD_REFUSALS.noSection.replace('{version}', version) } : again,
		refolded: true,
	}
}

/**
 * Whether the `CHANGELOG.md` of the release base holds a section of `version`. A changelog the base does not have holds
 * none; one git cannot read, or that is not a file there, is unreadable (the fold then refuses rather than guess).
 */
function baseHolds(params: { cwd: string; releaseBase: ReleaseBase; version: string }): BaseHolds {
	const { cwd, releaseBase } = params
	const entry = baseEntryOf({ cwd, commit: releaseBase.commit })
	if ('unreadable' in entry) return entry
	if (entry.type === undefined) return { holds: false }
	if (entry.type !== 'blob') return { unreadable: BASE_ENTRY_REASONS[entry.type] ?? entry.type }
	const baseText = readFilesAtRevision({
		root: cwd,
		revision: releaseBase.commit,
		files: [CHANGELOG_FILE],
	}).get(CHANGELOG_FILE)
	if (baseText === undefined) return { unreadable: BASE_ENTRY_REASONS.unread }
	return {
		holds: readChangelogParts({ text: baseText }).parts.some(
			(part) => part.kind === 'version' && part.version === params.version,
		),
	}
}

/** The git object type of `CHANGELOG.md` at `commit` (undefined when the commit has no such path), or why git failed. */
function baseEntryOf(params: {
	cwd: string
	commit: string
}): { type: string | undefined } | { unreadable: string } {
	try {
		const line = readGit({
			root: params.cwd,
			args: ['ls-tree', params.commit, '--', CHANGELOG_FILE],
		}).trim()
		return { type: line === '' ? undefined : line.split(/\s+/)[1] }
	} catch (error) {
		return { unreadable: errorReasonOf(error).trim() }
	}
}

/** Whether an Unreleased entry or a fragment folded into a version again holds a breaking item. */
function joinedBreaking(params: { text: string; fragments: readonly Fragment[] }): boolean {
	const unreleased = readUnreleasedOf({ text: params.text })
	const entries = [
		...('sections' in unreleased ? unreleased.sections : []),
		...params.fragments.flatMap((fragment) => fragment.sections),
	]
	return entries.some((entry) =>
		sectionItemsOf({ text: entry.text }).some((block) => block.breaking),
	)
}

/** `check`: the Unreleased part, then the released sections, then the count of fragments read. */
function checkChangelog(params: {
	cwd: string
	argv: string[]
	text: string | undefined
	read: FragmentsRead
}): CommandResult {
	const { text, read } = params
	const unreleased = text === undefined ? undefined : readUnreleasedOf({ text })
	if (unreleased && 'problem' in unreleased)
		return refusedWith({
			problem: FOLD_REFUSALS.unreleased.replace('{problem}', () => unreleased.problem),
		})
	const released = releasedProblemsOf({ cwd: params.cwd, base: getArg(params.argv, 'base') })
	if ('unknownBase' in released)
		return {
			exitCode: 2,
			output: textOf([
				CHANGELOG_LINES.refused.replace('{problem}', () =>
					CHANGELOG_LINES.unknownBase.replace('{value}', () => released.unknownBase),
				),
			]),
		}
	if (released.messages.length > 0)
		return {
			exitCode: 1,
			output: textOf(
				released.messages.map((message) =>
					CHANGELOG_LINES.refused.replace('{problem}', () => message),
				),
			),
		}
	return {
		exitCode: 0,
		output: textOf([
			CHANGELOG_LINES.readable.replace('{fragments}', countOf({ count: read.fragments.length })),
		]),
	}
}

/** Deletes each fragment, every one tried; the line of each that could not be deleted. */
function deleteFragments(params: { cwd: string; files: readonly string[] }): string[] {
	return params.files.flatMap(function deleteFragment(file) {
		try {
			rmSync(join(params.cwd, file))
			return []
		} catch (error) {
			return [
				`changelog: ${FOLD_REFUSALS.leftover.replace('{file}', () => file).replace('{reason}', () => errorReasonOf(error))}`,
			]
		}
	})
}

/** Today in the machine's time zone, `YYYY-MM-DD`. */
function localDay(): string {
	const now = new Date()
	return `${now.getFullYear()}-${twoDigits({ value: now.getMonth() + 1 })}-${twoDigits({ value: now.getDate() })}`
}

function twoDigits(params: { value: number }): string {
	return String(params.value).padStart(2, '0')
}

function usageError(): CommandResult {
	return { exitCode: 2, output: textOf([CHANGELOG_USAGE]) }
}

function refusedWith(params: { problem: string }): CommandResult {
	return {
		exitCode: 1,
		output: textOf([CHANGELOG_LINES.refused.replace('{problem}', () => params.problem)]),
	}
}

function problemsOf(params: { problems: readonly FragmentProblem[] }): CommandResult {
	return {
		exitCode: 1,
		output: textOf(
			params.problems.map((entry) =>
				CHANGELOG_LINES.problem
					.replace('{file}', () => entry.file)
					.replace('{problem}', () => entry.problem),
			),
		),
	}
}

/** `1 fragment`, `2 fragments`. */
function countOf(params: { count: number }): string {
	return `${params.count} fragment${params.count === 1 ? '' : 's'}`
}

/** What a fold folded: `1 fragment`, then `, 2 no-entry notes` when there are notes (notes alone: `1 no-entry note`). */
function foldCountOf(params: { fragments: number; notes: number }): string {
	const notes = `${params.notes} no-entry note${params.notes === 1 ? '' : 's'}`
	if (params.fragments === 0 && params.notes > 0) return notes
	const fragments = countOf({ count: params.fragments })
	return params.notes === 0 ? fragments : `${fragments}, ${notes}`
}

/**
 * The lines of the released sections the change altered: against `base` alone when given (two-way: it is the commit
 * the change goes onto), else against the base branch and where the change left it; none without a base branch. An
 * unknown `base` is answered as such, never read as a base without a changelog.
 */
function releasedProblemsOf(params: {
	cwd: string
	base: string | undefined
}): { messages: string[] } | { unknownBase: string } {
	const { cwd, base } = params
	if (base !== undefined) {
		const commit = verifiedCommitOf({ root: cwd, revision: base })
		if (commit === undefined) return { unknownBase: base }
		return messagesOf({
			cwd,
			releaseBase: { commit, name: commit.slice(0, SHORT_SHA_LENGTH) },
			threeWay: false,
		})
	}
	const releaseBase = baseBranchReleaseOf({ root: cwd })
	return releaseBase === undefined
		? { messages: [] }
		: messagesOf({ cwd, releaseBase, threeWay: true })
}

function messagesOf(params: { cwd: string; releaseBase: ReleaseBase; threeWay: boolean }): {
	messages: string[]
} {
	const { releaseBase } = params
	const changes = releasedSectionChanges(
		releasedTextsOf({ root: params.cwd, base: releaseBase, threeWay: params.threeWay }),
	)
	return {
		messages: changes.map((change) => releasedChangeMessage({ change, base: releaseBase.name })),
	}
}
