import { HOST_VENDOR_NAMES } from '../host/host.constants.ts'
import { MODEL_TIERS, VENDOR_HOSTS, VENDOR_IDS } from '../models/model-tiers.constants.ts'
import { AGENT_SKILL_FOLDERS } from '../skills/sync-skills.constants.ts'
import { CLAUDE_MODEL_ALIASES } from '../stations/station-agents.constants.ts'
import {
	BACKTICK_RUN_PATTERN,
	BLANK_LINE_PATTERN,
	FENCE_LINE_PATTERN,
	FLAG_LEADING_PATTERN,
	FLAG_PATTERN,
	GLUE_CHARACTERS,
	NO_NAME_MODEL,
	SHARED_SKILLS_KEY,
} from './public-names.constants.ts'

import type { NameContext, PageNameFinding, TextRange } from './public-names.types.ts'

/** The names the public text must not hold, read from the registries: lowercase, without duplicates. */
export function registryNames(): string[] {
	const models = Object.values(MODEL_TIERS.vendors)
		.flatMap((vendor) => Object.values(vendor.tiers))
		.map((tier) => tier.model)
		.filter((model) => model !== NO_NAME_MODEL)
	const names = [
		...VENDOR_IDS,
		...models,
		...models.filter((model) => model.includes(' ')).map((model) => model.split(' ')[0]),
		...CLAUDE_MODEL_ALIASES,
		...VENDOR_HOSTS.map((host) => host.agent),
		...VENDOR_HOSTS.filter((host) => host.agent.includes('-')).map(
			(host) => host.agent.split('-')[0],
		),
		...Object.keys(AGENT_SKILL_FOLDERS).filter((key) => key !== SHARED_SKILLS_KEY),
		...HOST_VENDOR_NAMES,
	]
	return [...new Set(names.map((name) => name.toLowerCase()))]
}

/** The text with every character but the newlines replaced by spaces. */
function blank(matched: string): string {
	return matched.replace(/[^\n]/g, ' ')
}

/** The text with its link targets and bare URLs blanked to spaces: offsets and newlines stay; code spans stay. */
export function withoutTargets(text: string): string {
	return text.replace(/\]\([^)\n]*\)/g, blank).replace(/https?:\/\/[^\s`]+/g, blank)
}

/** The offsets of a page's lines: the start and end (exclusive of the newline) of each, in order. */
function lineRanges(text: string): TextRange[] {
	return text.split('\n').reduce<TextRange[]>((ranges, line) => {
		const start = ranges.length === 0 ? 0 : ranges[ranges.length - 1].end + 1
		return [...ranges, { start, end: start + line.length }]
	}, [])
}

/**
 * The ranges inside fenced blocks, fence lines included: a fence closes on the same character, at least as long; an
 * unclosed one runs to the page end; a backtick fence whose info string holds a backtick opens nothing.
 */
function fenceRanges(params: { text: string; lines: TextRange[] }): TextRange[] {
	const { text, lines } = params
	const ranges: TextRange[] = []
	let open: { start: number; marker: string } | undefined
	for (const line of lines) {
		const content = text.slice(line.start, line.end)
		const match = FENCE_LINE_PATTERN.exec(content)
		if (!open) {
			const opens = match !== null && !(match[1][0] === '`' && match[2].includes('`'))
			if (opens) open = { start: line.start, marker: match[1] }
			continue
		}
		const closing =
			match !== null &&
			match[1][0] === open.marker[0] &&
			match[1].length >= open.marker.length &&
			match[2].trim() === ''
		if (closing) {
			ranges.push({ start: open.start, end: line.end })
			open = undefined
		}
	}
	return open ? [...ranges, { start: open.start, end: text.length }] : ranges
}

/** The text with the fenced ranges blanked to spaces (newlines kept), so offsets stay those of the page. */
function proseOf(params: { text: string; fences: TextRange[] }): string {
	return params.fences.reduce(
		(prose, range) =>
			prose.slice(0, range.start) +
			prose.slice(range.start, range.end).replace(/[^\n]/g, ' ') +
			prose.slice(range.end),
		params.text,
	)
}

/** The paragraph index of each offset (both lists ascending): the blank-line breaks before it, in one walk. */
function paragraphIndexes(params: {
	offsets: readonly number[]
	breaks: readonly number[]
}): number[] {
	const { offsets, breaks } = params
	let passed = 0
	return offsets.map(function paragraphOf(offset) {
		while (passed < breaks.length && breaks[passed] < offset) passed++
		return passed
	})
}

/**
 * The content ranges of the code spans of a text: a run of backticks closes at the next run of the same length in
 * the same paragraph; a blank line ends the paragraph, so an unclosed run never pairs with a run past it.
 */
function codeSpanRanges(prose: string): TextRange[] {
	const breaks = [...prose.matchAll(BLANK_LINE_PATTERN)].map((blank) => blank.index)
	const starts = [...prose.matchAll(BACKTICK_RUN_PATTERN)]
	const paragraphs = paragraphIndexes({ offsets: starts.map((run) => run.index), breaks })
	const runs = starts.map((run, at) => ({
		start: run.index,
		end: run.index + run[0].length,
		paragraph: paragraphs[at],
	}))
	const spans: TextRange[] = []
	for (let index = 0; index < runs.length; index++) {
		const open = runs[index]
		const closeIndex = runs.findIndex(
			(run, at) =>
				at > index &&
				run.paragraph === open.paragraph &&
				run.end - run.start === open.end - open.start,
		)
		if (closeIndex === -1) continue
		spans.push({ start: open.end, end: runs[closeIndex].start })
		index = closeIndex
	}
	return spans
}

/** The one pattern matching the registry names, longest first, as whole words, case-insensitive. */
function namePattern(names: readonly string[]): RegExp {
	const escaped = [...names]
		.sort((first, second) => second.length - first.length)
		.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
	return new RegExp(`(?<![\\p{L}\\p{N}_])(?:${escaped.join('|')})(?![\\p{L}\\p{N}_])`, 'giu')
}

/** The code span or fenced block holding an offset, as a context; undefined for prose. */
function contextAt(params: {
	text: string
	index: number
	fences: TextRange[]
	spans: TextRange[]
}): NameContext | undefined {
	const { text, index, fences, spans } = params
	const fence = fences.find((range) => index >= range.start && index < range.end)
	if (fence)
		return { text: text.slice(fence.start, fence.end), offset: fence.start, isCodeSpan: false }
	const span = spans.find((range) => index >= range.start && index < range.end)
	if (!span) return undefined
	const content = text.slice(span.start, span.end)
	return { text: content, offset: span.start, isCodeSpan: true }
}

/**
 * Whether a lowercase name at an index is shown as an identifier in its context: the whole span, glued after a path
 * or list character, or after a flag.
 */
function isIdentifier(params: { context: NameContext; index: number; matched: string }): boolean {
	const { context, index, matched } = params
	if (matched !== matched.toLowerCase()) return false
	const at = index - context.offset
	if (context.isCodeSpan && context.text.trim() === matched) return true
	if (at > 0 && GLUE_CHARACTERS.includes(context.text[at - 1])) return true
	const lineStart = context.text.lastIndexOf('\n', at - 1) + 1
	const word = context.text.slice(lineStart, at).trimEnd().split(/\s+/).pop() ?? ''
	return FLAG_PATTERN.test(word.replace(FLAG_LEADING_PATTERN, ''))
}

/**
 * The registry names a command page holds as prose, one finding per occurrence with its 1-based line: a name is
 * allowed only as an identifier shown as code (a whole code span, a path or flag value inside a code span or a
 * fenced block); link targets and URLs are left out and the longest name wins at each position. Known limits: a
 * backslash-escaped backtick pairs as a span delimiter, a double-backtick span around a backticked name reads as
 * prose, and only a blank line or a fenced block ends a paragraph: a heading, a list item or a thematic break does
 * not, so a span can still pair across them.
 */
export function commandPageNameFindings(params: {
	text: string
	names: readonly string[]
}): PageNameFinding[] {
	const text = withoutTargets(params.text)
	if (params.names.length === 0) return []
	const fences = fenceRanges({ text, lines: lineRanges(text) })
	const spans = codeSpanRanges(proseOf({ text, fences }))
	return [...text.matchAll(namePattern(params.names))].flatMap((match) => {
		const context = contextAt({ text, index: match.index, fences, spans })
		const allowed =
			context !== undefined && isIdentifier({ context, index: match.index, matched: match[0] })
		return allowed
			? []
			: [{ line: text.slice(0, match.index).split('\n').length, name: match[0].toLowerCase() }]
	})
}
