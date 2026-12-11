import { shellQuote, shellWord } from '../shell-quote.ts'
import { shellCommands } from '../tdd/shell-words.ts'
import { VITEST_RUN_SUBCOMMANDS, VITEST_VALUE_FLAGS } from '../tdd/tdd.constants.ts'
import { matchesProjectName } from '../tdd/vitest-selection.ts'
import { NPM_RUN_PATTERN, VITEST_COMMAND_PATTERN } from './gate-config.constants.ts'
import {
	CHANGED_WITH_REF_PREFIX,
	CHANGED_WORD,
	OWED_DROPPED_FILES_NOTE,
	OWED_LEFT_OPEN_NOTE,
	OWED_NOT_REWRITABLE_NOTE,
	OWED_RUN_FLAGS,
	OWED_UNKNOWN_ENTRY_NOTE,
	SHELL_EXPANSION_PATTERN,
} from './owed-keys.constants.ts'
import { isVitestTestStep, projectOfKey, testProjectsOf } from './step-projects.ts'
import { fileOfTestKey, sortedUnique } from './vitest-output.ts'

import type { PackageJson } from '../package-json.types.ts'
import type { TestFailure } from '../tdd/tests-record.types.ts'
import type { GateStep } from './gate-config.types.ts'
import type {
	ChangedOnlyOwedRun,
	ChangedOnlyOwedRunParams,
	OwedFiles,
	OwedFilesParams,
	OwedDraft,
	OwedLedger,
	OwedPlan,
	OwedPlansParams,
	WithoutChangedWord,
	WithoutChangedWordParams,
} from './owed-keys.types.ts'

/** The files the open ledger entries owe, the notes of the read, and the keys left open. */
export function owedFilesOf(params: OwedFilesParams): OwedFiles {
	const { failures, hasFile, claim } = params
	const keys = failures.flatMap(keysOf)
	const hasUnknown = failures.some(isUnknownEntry)
	const leftOpen = sortedUnique(keys.filter((key) => !isTaken({ key, claim })))
	const taken = keys.filter((key) => isTaken({ key, claim }))
	const files = sortedUnique(taken.map(fileOfTestKey))
	const held = files.filter(hasFile)
	const dropped = files.filter((file) => !hasFile(file))
	return {
		files: held,
		notes: [
			...(hasUnknown ? [OWED_UNKNOWN_ENTRY_NOTE] : []),
			...(dropped.length ? [`${OWED_DROPPED_FILES_NOTE}: ${dropped.join(', ')}`] : []),
			...(leftOpen.length ? [`${OWED_LEFT_OPEN_NOTE}: ${leftOpen.join(', ')}`] : []),
		],
		leftOpen,
	}
}

/**
 * What each changed-only vitest test step of a run runs once more on the owed files (a step that is not one has no
 * entry): its command without `--changed` and the files the open entries owe to its project claim (read before the
 * files are appended). Notes: a refused step carries its own refusal; the first changed-only step carries the
 * run-level notes (an unknown entry, dropped files); every rewritable step names the owed keys that no step of the
 * run takes.
 */
export function owedPlansOf(params: OwedPlansParams): Map<GateStep, OwedPlan> {
	const { packageJson, owed } = params
	const steps = params.steps.filter(
		(step) => step.changedOnly === true && isVitestTestStep({ step, packageJson }),
	)
	const drafts = steps.map((step) => draftOf({ step, packageJson, owed }))
	const runNotes = drafts.find((draft) => draft.run !== undefined)?.runNotes ?? []
	const rewritable = drafts.filter((draft) => draft.run !== undefined)
	const untaken = rewritable.length
		? rewritable
				.map((draft) => draft.leftOpen)
				.reduce((kept, keys) => kept.filter((key) => keys.includes(key)))
		: []
	return new Map(
		drafts.map((draft, at) => [
			draft.step,
			{
				...(draft.run !== undefined && { run: draft.run }),
				files: draft.files,
				notes: [
					...(draft.refusal ? [draft.refusal] : []),
					...(at === 0 ? runNotes : []),
					...(draft.run !== undefined && untaken.length
						? [`${OWED_LEFT_OPEN_NOTE}: ${untaken.join(', ')}`]
						: []),
				],
			},
		]),
	)
}

/** One step's read of the owed files: its rewritten command, its files, what its claim leaves open, its notes. */
function draftOf(params: {
	step: GateStep
	packageJson: PackageJson
	owed: OwedLedger
}): OwedDraft {
	const { step, packageJson, owed } = params
	const stripped = withoutChangedWord({ run: step.run })
	if ('note' in stripped)
		return { step, files: [], leftOpen: [], runNotes: [], refusal: stripped.note }
	const claim = testProjectsOf({ step: { ...step, run: stripped.run }, packageJson })
	const read = owedFilesOf({ ...owed, claim })
	return {
		step,
		run: stripped.run,
		files: read.files,
		leftOpen: read.leftOpen,
		runNotes: read.notes.filter((note) => !note.startsWith(OWED_LEFT_OPEN_NOTE)),
	}
}

/** The step's command without its bare `--changed` word, or the note refusing it (a `=ref`, a space ref, a chain, an npm script). */
export function withoutChangedWord(params: WithoutChangedWordParams): WithoutChangedWord {
	const { run } = params
	const commands = shellCommands(run)
	const words = commands[0] ?? []
	const index = words.indexOf(CHANGED_WORD)
	const refused =
		commands.length !== 1 ||
		NPM_RUN_PATTERN.test(run) ||
		!VITEST_COMMAND_PATTERN.test(words.join(' ')) ||
		index < 0 ||
		words.some((word) => word.startsWith(CHANGED_WITH_REF_PREFIX)) ||
		isRefOf({ next: words[index + 1] }) ||
		words.some((word) => SHELL_EXPANSION_PATTERN.test(word)) ||
		hasPositionalFilter(words)
	if (refused) return { note: OWED_NOT_REWRITABLE_NOTE }
	return {
		run: words
			.filter((_word, at) => at !== index)
			.map(shellWord)
			.join(' '),
	}
}

/** The command (already without `--changed`) with the quoted owed files, the reporter and no-test flags appended. */
export function changedOnlyOwedRun(params: ChangedOnlyOwedRunParams): ChangedOnlyOwedRun {
	const { run, files } = params
	return { run: [run, ...files.map(shellQuote), ...OWED_RUN_FLAGS].join(' ') }
}

/** The keys one ledger entry owes: its own key, or the keys its nameless run ran; none for an unknown entry. */
function keysOf(failure: TestFailure): string[] {
	if ('unknown' in failure) return []
	return failure.key === null ? failure.ranFiles : [failure.key]
}

function isUnknownEntry(failure: TestFailure): boolean {
	return 'unknown' in failure
}

/** A key the claim takes: a bare file, or any key when no claim is made, or a project the claim matches. */
function isTaken(params: { key: string; claim: readonly string[] | undefined }): boolean {
	const project = projectOfKey(params.key)
	if (!params.claim || !project) return true
	return matchesProjectName({ project, names: params.claim })
}

/** The word after `--changed` is a ref (a word that is not another flag). */
function isRefOf(params: { next: string | undefined }): boolean {
	return params.next !== undefined && !params.next.startsWith('-')
}

/**
 * The command already holds a file filter: a word after the vitest word that is no flag, no run subcommand and no
 * value of the flag before it (launcher words before the vitest word are not filters).
 */
function hasPositionalFilter(words: readonly string[]): boolean {
	const start = words.findIndex((word) => VITEST_COMMAND_PATTERN.test(word))
	return words
		.slice(start + 1)
		.some(
			(word, at, after) =>
				!word.startsWith('-') &&
				!(at === 0 && VITEST_RUN_SUBCOMMANDS.includes(word)) &&
				!VITEST_VALUE_FLAGS.includes(after[at - 1] ?? ''),
		)
}
