/**
 * The opening lines of a review (VDF-1): position alone says where `Design:`, `Verdict:` and `Supersedes:` are read, and
 * a READY review holding one further down is not read.
 */
import { misplacedLineOf, verdictOfText } from './design-verdicts.ts'

import { describe, expect, it } from 'vitest'

import type { VerdictRead } from './design.types.ts'

const HASH = 'f32caf8212e2'.padEnd(64, '0')
const PREFIX = HASH.slice(0, 12)
const OTHER_PREFIX = '66f378ffbfc4'
const OLDER_PREFIX = '29054b0845e6'
const FENCE = '```'
const DESIGN = `Design: ${PREFIX}`
const READY = 'Verdict: READY'
const NOT_READY = 'Verdict: NOT READY'
const READ_READY = { word: 'ready', written: 'READY' } as const
const READ_NOT_READY = { word: 'not-ready', written: 'NOT READY' } as const
const DISAGREE = {
	word: 'unrecognized',
	written: 'Verdict: lines that disagree',
	cause: 'disagree',
} as const

type ReadCase = { name: string; lines: readonly string[]; eol?: string; expected: VerdictRead }

type MisplacedCase = {
	name: string
	lines: readonly string[]
	expected: { key: string; line: number } | undefined
}

/** The verdict of a review that is not read, its first key line further down at `line`. */
function notReadVerdict(params: { line: number }): NonNullable<VerdictRead['verdict']> {
	return {
		word: 'unrecognized',
		written: `not read (line ${params.line} is outside the opening lines)`,
	}
}

/** A review's text: its lines, each ended. */
function textOf(params: { lines: readonly string[]; eol?: string }): string {
	const eol = params.eol ?? '\n'
	return params.lines.map((line) => `${line}${eol}`).join('')
}

/** `line` between the fences of a list item, which the fence walk does not see. */
function listFenced(line: string): string[] {
	return [`- ${FENCE}`, '  sample', `  ${FENCE}`, line, `- ${FENCE}`, '  sample', `  ${FENCE}`]
}

const SAMPLE_IN_MARGIN_FENCE = [
	DESIGN,
	'',
	`- ${FENCE}`,
	'  sample',
	`  ${FENCE}`,
	FENCE,
	READY,
	FENCE,
	`- ${FENCE}`,
	`  ${FENCE}`,
]
const REAL_REFUSAL_UNDER_READY = [DESIGN, READY, '', ...listFenced(NOT_READY)]
const TITLED_REFUSAL = ['# Review', DESIGN, NOT_READY]

/** READY reviews whose first line is no key line: their `Design:` line, the second, is the first further down. */
const UNDER_A_FIRST_LINE: { name: string; lines: string[]; line: number }[] = [
	{ name: 'a title', lines: ['# Review', DESIGN, READY], line: 2 },
	{ name: 'a # Design: heading', lines: [`# ${DESIGN}`, READY], line: 1 },
	{ name: 'a blank line', lines: ['', DESIGN, READY], line: 2 },
	{ name: 'an HTML comment', lines: ['<!-- round 2 -->', DESIGN, READY], line: 2 },
]

const SHAPES: { shape: string; wrap: (line: string) => string[]; at: number }[] = [
	{ shape: 'bare', wrap: (line) => [line], at: 4 },
	{ shape: 'indented', wrap: (line) => [`    ${line}`], at: 4 },
	{ shape: 'quoted', wrap: (line) => [`> ${line}`], at: 4 },
	{ shape: 'fenced', wrap: (line) => [FENCE, line, FENCE], at: 5 },
	{ shape: 'commented', wrap: (line) => ['<!--', line, '-->'], at: 5 },
]

const KEY_LINES: { key: string; line: string; designs: string[] }[] = [
	{ key: 'Verdict', line: READY, designs: [PREFIX] },
	{ key: 'Design', line: `Design: ${OTHER_PREFIX}`, designs: [PREFIX, OTHER_PREFIX] },
	{ key: 'Supersedes', line: `Supersedes: ${OLDER_PREFIX}`, designs: [PREFIX] },
]

/** A READY review with each key line, in each shape, below its opening lines. */
const FURTHER_DOWN = KEY_LINES.flatMap(({ key, line, designs }) =>
	SHAPES.map(({ shape, wrap, at }) => ({
		name: `${shape} ${key}: line`,
		lines: [DESIGN, READY, '', ...wrap(line)],
		key,
		designs,
		at,
	})),
)

const readCases: ReadCase[] = [
	{
		name: 'O-1: list-item fences around a margin fence showing READY -> not read',
		lines: SAMPLE_IN_MARGIN_FENCE,
		expected: { designs: [PREFIX], verdict: notReadVerdict({ line: 7 }) },
	},
	{
		name: 'O-2: a real NOT READY between list-item fences, under a READY -> disagree',
		lines: REAL_REFUSAL_UNDER_READY,
		expected: { designs: [PREFIX], verdict: DISAGREE },
	},
	{
		name: 'O-3: a real NOT READY between list-item fences, alone -> NOT READY',
		lines: [DESIGN, '', ...listFenced(NOT_READY)],
		expected: { designs: [PREFIX], verdict: READ_NOT_READY },
	},
	...UNDER_A_FIRST_LINE.map(({ name, lines, line }) => ({
		name: `O-4: READY under ${name} -> not read`,
		lines,
		expected: { designs: [PREFIX], verdict: notReadVerdict({ line }) },
	})),
	{
		name: 'O-5: a title, then NOT READY -> NOT READY, the hash named',
		lines: TITLED_REFUSAL,
		expected: { designs: [PREFIX], verdict: READ_NOT_READY },
	},
	...FURTHER_DOWN.map(({ name, lines, designs, at }) => ({
		name: `O-6: ${name} -> not read`,
		lines,
		expected: { designs, verdict: notReadVerdict({ line: at }) },
	})),
	...['Design:513 (T-3)', 'Design :66-67 says', '**Design:** only', 'Supersedes: the old plan'].map(
		(prose) => ({
			name: `O-7: ${prose} further down -> ready`,
			lines: [DESIGN, READY, '', prose],
			expected: { designs: [PREFIX], verdict: READ_READY },
		}),
	),
	{
		name: 'O-8: a title, Design:, no Verdict: line -> not read',
		lines: ['# Review', DESIGN],
		expected: { designs: [PREFIX], verdict: notReadVerdict({ line: 2 }) },
	},
	{
		name: 'O-9: Verdict: before Design: -> ready',
		lines: [READY, DESIGN],
		expected: { designs: [PREFIX], verdict: READ_READY },
	},
	{
		name: 'O-9: bold list items -> ready',
		lines: [`- **Design:** ${PREFIX}`, '- **Verdict:** READY'],
		expected: { designs: [PREFIX], verdict: READ_READY },
	},
	{
		name: 'O-9: CRLF line ends -> ready',
		lines: [DESIGN, READY, '', 'The review.'],
		eol: '\r\n',
		expected: { designs: [PREFIX], verdict: READ_READY },
	},
	...[
		'**3. Verdict: NOT READY**',
		'> **- Verdict: NOT READY**',
		'- **> Verdict: NOT READY**',
		'**3.** Verdict: NOT READY',
		'**3**. Verdict: NOT READY',
		'**Ver**dict: NOT READY',
		'<b>Verdict:</b> NOT READY',
		'[Verdict](x.md): NOT READY',
		'- [x] Verdict: NOT READY',
		'| 3 | Verdict: NOT READY |',
		'iv. Verdict: NOT READY',
		'<!-- Verdict: NOT READY -->',
	].map((line) => ({
		name: `O-11: ${line} under a READY -> disagree`,
		lines: [DESIGN, READY, '', line],
		expected: { designs: [PREFIX], verdict: DISAGREE },
	})),
	...[
		'Final Verdict: NOT READY',
		'**3. Design:** only the section',
		'The old review said "Verdict: NOT READY" and is gone.',
	].map((line) => ({
		name: `O-11: ${line} under a READY -> ready`,
		lines: [DESIGN, READY, '', line],
		expected: { designs: [PREFIX], verdict: READ_READY },
	})),
	{
		name: 'O-11: emphasis on a word of a sentence that mentions the verdict -> ready',
		lines: [DESIGN, READY, '', 'The **last** Verdict: NOT READY is gone.'],
		expected: { designs: [PREFIX], verdict: READ_READY },
	},
	...['<br>rev 2', '&nbsp;rev 3', '~old', '</b>x', '[ ]a', '](x)b'].map((glued) => ({
		name: `O-12: a title, Design: <hash>${glued}, NOT READY -> the hash named`,
		lines: ['# Review', `${DESIGN}${glued}`, NOT_READY],
		expected: { designs: [PREFIX], verdict: READ_NOT_READY },
	})),
]

const misplacedCases: MisplacedCase[] = [
	...UNDER_A_FIRST_LINE.map(({ name, lines, line }) => ({
		name: `O-10: READY under ${name} -> its Design line`,
		lines,
		expected: { key: 'Design', line },
	})),
	...FURTHER_DOWN.map(({ name, lines, key, at }) => ({
		name: `O-10: ${name} -> that line`,
		lines,
		expected: { key, line: at },
	})),
	{
		name: 'O-10: lines that disagree -> none',
		lines: REAL_REFUSAL_UNDER_READY,
		expected: undefined,
	},
	{ name: 'O-10: a NOT READY under a title -> none', lines: TITLED_REFUSAL, expected: undefined },
	{ name: 'O-10: a clean READY -> none', lines: [DESIGN, READY], expected: undefined },
	{
		name: 'O-10: a READY under a title that leaves a fence open -> none',
		lines: ['# Review', DESIGN, READY, '', FENCE, 'sample'],
		expected: undefined,
	},
]

describe('verdictOfText - the opening lines', () => {
	it.each(readCases)('$name', ({ lines, eol, expected }) => {
		expect(verdictOfText({ text: textOf({ lines, eol }) })).toEqual(expected)
	})
})

describe('misplacedLineOf', () => {
	it.each(misplacedCases)('$name', ({ lines, expected }) => {
		expect(misplacedLineOf({ text: textOf({ lines }) })).toEqual(expected)
	})
})

/** The quickest of several readings of a review whose last line opens `length` links and tags it never closes. */
function quickestReading(params: { length: number }): number {
	const text = textOf({
		lines: [DESIGN, READY, '', `${'<a'.repeat(params.length)}${']('.repeat(params.length)}`],
	})
	const times = Array.from({ length: 9 }, () => {
		const start = performance.now()
		verdictOfText({ text })
		return performance.now() - start
	})
	return Math.min(...times)
}

describe('verdictOfText - a long line of unclosed markup', () => {
	it('O-13: a line four times as long costs far less than sixteen times as much', () => {
		const short = quickestReading({ length: 2000 })

		expect(quickestReading({ length: 8000 })).toBeLessThan(10 * short)
	})
})
