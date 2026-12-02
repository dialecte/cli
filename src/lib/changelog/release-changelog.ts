/** The release fold: the Unreleased entries and the fragments become the new version's section of the changelog. */
import { readChangelogParts } from './changelog-parts.ts'
import {
	CHANGELOG_SECTIONS,
	FOLD_REFUSALS,
	REFOLD_SOURCE,
	UNRELEASED_HEADING,
	UNRELEASED_SOURCE,
} from './changelog.constants.ts'
import { breakingFirst, sectionItemsOf } from './section-items.ts'
import { readSections, reorderedProblem } from './sections.ts'

import type {
	ChangelogPart,
	ChangelogParts,
	FoldResult,
	Fragment,
	NoEntryNote,
	OrderedSection,
	SourcedEntry,
	SectionsContent,
	SectionsRead,
} from './changelog.types.ts'

/**
 * `text` (a changelog, LF or CRLF) with `## [<version>] - <date>` written under an emptied `## [Unreleased]`: the
 * summaries first (the version's own when it is folded again, then the Unreleased part's: its text before the first
 * section), then each section in the changelog's order, holding the version's own entries when folded again, then the
 * Unreleased entries, then each fragment's in the fragments' order, its breaking items lifted first and its blocks
 * joined as a markdown formatter leaves them. A changelog with no Unreleased heading gets one above its first version
 * (or its link block, or at its end).
 *
 * Without `refold`, a changelog already holding `[version]` is not touched: the fact `{ held: true }` comes back, for the
 * caller to judge whether that section is released. With `refold: true` the version's section, which must be the first
 * version part and must read, is written again in place with the new entries. Refused when the Unreleased part cannot be
 * read, a join reads otherwise, or there is nothing to fold (no entry, no no-entry note, no Unreleased summary); a
 * notes-only first fold writes the bare heading.
 *
 * @intent write a release's changelog section from the fragments, or write it again with what came since
 * @internal
 */
export function foldChangelog(params: {
	text: string
	version: string
	date: string
	fragments: readonly Fragment[]
	notes: readonly NoEntryNote[]
	refold?: true
}): FoldResult {
	const { version } = params
	const read = readChangelogParts({ text: params.text })
	const { lines } = read
	const held = read.parts.find((part) => part.kind === 'version' && part.version === version)
	if (held === undefined && params.refold)
		return { refusal: FOLD_REFUSALS.noSection.replace('{version}', version) }
	if (held !== undefined && !params.refold) return { held: true }
	const existing = held === undefined ? undefined : readExisting({ read, held, version })
	if (existing && 'refusal' in existing) return existing
	const part = unreleasedPart({ read })
	const unreleased = readUnreleased({ lines: lines.slice(part.from, part.to) })
	if ('problem' in unreleased)
		return { refusal: FOLD_REFUSALS.unreleased.replace('{problem}', () => unreleased.problem) }
	if (params.fragments.length === 0 && params.notes.length === 0 && isEmpty({ unreleased }))
		return {
			refusal: (existing ? FOLD_REFUSALS.nothingNew : FOLD_REFUSALS.nothing).replace(
				'{version}',
				version,
			),
		}
	const entries = [
		...(existing?.read.sections ?? []).map((entry) => ({
			...entry,
			source: REFOLD_SOURCE.replace('{version}', version),
		})),
		...unreleased.sections.map((entry) => ({ ...entry, source: UNRELEASED_SOURCE })),
		...params.fragments.flatMap((fragment) =>
			fragment.sections.map((entry) => ({ ...entry, source: fragment.file })),
		),
	]
	const sections = orderedSections({ entries })
	const refused = sections
		.map((entry) => reorderRefusalOf({ entry }))
		.find((refusal) => refusal !== undefined)
	if (refused !== undefined) return { refusal: refused }
	const summaries = [existing?.read.leading ?? '', unreleased.leading].filter((text) => text !== '')
	const release = [
		`## [${version}] - ${params.date}`,
		'',
		...summaries.flatMap((summary) => [summary, '']),
		...sections.flatMap((entry) =>
			'text' in entry.ordered ? [`### ${entry.section}`, '', entry.ordered.text, ''] : [],
		),
	]
	return {
		text: replaceParts({
			lines,
			ranges: [
				{ from: part.heading, to: part.to },
				...(held === undefined ? [] : [{ from: held.heading, to: held.end }]),
			],
			release,
		}),
	}
}

/**
 * The lines with `ranges` (the Unreleased part, the version's own section) cut out and the emptied Unreleased heading
 * with `release` written where the first of them stood; everything else stays in file order.
 */
function replaceParts(params: {
	lines: readonly string[]
	ranges: readonly { from: number; to: number }[]
	release: readonly string[]
}): string {
	const { lines, ranges } = params
	const start = Math.min(...ranges.map((range) => range.from))
	const before = trimTrailingBlank({ lines: lines.slice(0, start) })
	const rest = lines
		.slice(start)
		.filter(
			(_, offset) =>
				!ranges.some((range) => start + offset >= range.from && start + offset < range.to),
		)
	return [
		...before,
		...(before.length > 0 ? [''] : []),
		UNRELEASED_HEADING,
		'',
		...params.release,
		...rest,
	].join('\n')
}

/** Whether the Unreleased part holds no entry and no summary. */
function isEmpty(params: { unreleased: SectionsContent }): boolean {
	return params.unreleased.sections.length === 0 && params.unreleased.leading === ''
}

/**
 * The section of the version being folded again, read as the Unreleased part is: refused when it is not the first
 * version part or does not read.
 */
function readExisting(params: {
	read: ChangelogParts
	held: ChangelogPart
	version: string
}): { read: SectionsContent } | { refusal: string } {
	const { read, held, version } = params
	const first = read.parts.find((part) => part.kind === 'version')
	if (first !== held && first?.kind === 'version')
		return {
			refusal: FOLD_REFUSALS.notFirst
				.replaceAll('{version}', version)
				.replaceAll('{newest}', () => first.version),
		}
	const section = readUnreleased({ lines: read.lines.slice(held.heading + 1, held.end) })
	if ('problem' in section)
		return {
			refusal: FOLD_REFUSALS.releaseSection
				.replace('{version}', version)
				.replace('{problem}', () => section.problem),
		}
	return { read: section }
}

/**
 * The Unreleased part of the changelog `text` read as `foldChangelog` reads it: its summary and its sections (a
 * repeated section merged), or the problem that refuses a release.
 *
 * @intent check the Unreleased part before a release folds it
 * @internal
 */
export function readUnreleasedOf(params: { text: string }): SectionsRead {
	const read = readChangelogParts({ text: params.text })
	const part = unreleasedPart({ read })
	return readUnreleased({ lines: read.lines.slice(part.from, part.to) })
}

/**
 * Where the Unreleased part is: its heading line (`heading`, where a missing one is inserted), its first and its
 * end line (excluded), as the parts reader cut it. With no Unreleased heading, the insertion point is the first
 * version heading or the link block, whichever comes first, else the end.
 */
function unreleasedPart(params: { read: ChangelogParts }): {
	heading: number
	from: number
	to: number
} {
	const { read } = params
	const found = read.parts.find((part) => part.kind === 'unreleased')
	if (found) return { heading: found.heading, from: found.heading + 1, to: found.end }
	const at = Math.min(
		read.parts[0]?.heading ?? read.lines.length,
		read.linkLine ?? read.lines.length,
	)
	return { heading: at, from: at, to: at }
}

function readUnreleased(params: { lines: readonly string[] }): SectionsRead {
	return readSections({ text: params.lines.join('\n'), mode: 'unreleased' })
}

/**
 * Each section that holds entries, in the changelog's order, with its blocks (each entry read on its own) ordered
 * breaking first, or the block that order would read otherwise.
 */
function orderedSections(params: { entries: readonly SourcedEntry[] }): OrderedSection[] {
	return CHANGELOG_SECTIONS.flatMap(function orderedSection(section): OrderedSection[] {
		const sourced = params.entries
			.filter((entry) => entry.section === section)
			.flatMap((entry) =>
				sectionItemsOf({ text: entry.text }).map((block) => [block, entry.source] as const),
			)
		if (sourced.length === 0) return []
		const blocks = sourced.map(([block]) => block)
		return [{ section, ordered: breakingFirst({ blocks }), sources: new Map(sourced) }]
	})
}

/**
 * The refusal of a section whose joined blocks read otherwise, naming the file the block comes from and, when another,
 * the file of the block it joins; undefined when the section joins cleanly.
 */
function reorderRefusalOf(params: { entry: OrderedSection }): string | undefined {
	const { entry } = params
	const { ordered, sources } = entry
	if (!('moved' in ordered)) return undefined
	const from = sources.get(ordered.moved) ?? ''
	const after = ordered.after === undefined ? undefined : sources.get(ordered.after)
	return FOLD_REFUSALS.reorderedFrom
		.replace('{problem}', () => reorderedProblem({ section: entry.section, moved: ordered.moved }))
		.replace('{sources}', () =>
			after === undefined || after === from ? from : `${from}, after ${after}`,
		)
}

function trimTrailingBlank(params: { lines: readonly string[] }): string[] {
	const kept = [...params.lines]
	while (kept.length > 0 && kept.at(-1)?.trim() === '') kept.pop()
	return kept
}
