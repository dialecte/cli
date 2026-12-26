/**
 * Where a `Supersedes:` line is read (G1-DV): only in the opening lines of a review, the unbroken run of key lines that
 * starts at its first line.
 */
import { createHash } from 'node:crypto'

import { notRead } from './design-verdicts-superseded.fixtures.ts'
import { verdictOfText, verdictStandingOf } from './design-verdicts.ts'

import { describe, expect, it } from 'vitest'

import type { VerdictFile, VerdictStanding } from './design.types.ts'

const HASH = 'f32caf8212e2'.padEnd(64, '0')
const EARLIER_HASH = '66f378ffbfc4'.padEnd(64, '1')
const PREFIX = HASH.slice(0, 12)
const FENCE = '```'
const NOT_READY = 'Verdict: NOT READY'
const READY = 'Verdict: READY'

/** A review file as the readers give it, read from its whole text. */
function reviewFile(params: { name: string; text: string }): VerdictFile {
	const { name, text } = params
	return {
		file: `/plans/topic/${name}`,
		name,
		hash: createHash('sha256').update(text).digest('hex'),
		text,
		read: verdictOfText({ text }),
	}
}

/** A review of `design` with its `verdict` lines, then `lines`; its name makes its bytes its own. */
function review(params: {
	name: string
	verdict: string
	lines?: readonly string[]
	design?: string
}): VerdictFile {
	const text = [
		`Design: ${params.design ?? PREFIX}`,
		params.verdict,
		...(params.lines ?? []),
		'',
		`The review saved as ${params.name}.`,
		'',
	].join('\n')
	return reviewFile({ name: params.name, text })
}

/** The first 12 characters of a review file's sha256. */
function shortOf(file: VerdictFile): string {
	return file.hash.slice(0, 12)
}

/** The line that supersedes each of `files`. */
function supersedes(...files: VerdictFile[]): string[] {
	return files.map(function lineOf(file) {
		return `Supersedes: ${shortOf(file)}`
	})
}

const N1 = review({ name: 'critic-2.md', verdict: NOT_READY })
const N2 = review({ name: 'critic-3.md', verdict: NOT_READY })
const R_OF_N1 = review({ name: 'critic-5.md', verdict: READY, lines: supersedes(N1) })

type StandingCase = {
	name: string
	files: VerdictFile[]
	state: VerdictStanding['state']
	blocking: VerdictFile[]
	/** The names of the reviews that pass the hash, a superseded READY included. */
	ready: string[]
}

/** A READY review holding `lines`, beside N1 and N2. */
function besideN1AndN2(params: {
	name: string
	lines: readonly string[]
	older?: VerdictFile
}): StandingCase {
	const older = params.older ?? N2
	return {
		name: params.name,
		files: [N1, older, review({ name: 'critic-5.md', verdict: READY, lines: params.lines })],
		state: 'blocked',
		blocking: [older],
		ready: ['critic-5.md'],
	}
}

/** A READY review whose one line is `lines`, beside N1. */
function accepted(params: { name: string; lines: readonly string[] }): StandingCase {
	return {
		name: params.name,
		files: [N1, review({ name: 'critic-5.md', verdict: READY, lines: params.lines })],
		state: 'ready',
		blocking: [],
		ready: ['critic-5.md'],
	}
}

const HEAD_LINES = [`Design: ${PREFIX}`, READY]
const NAMES_N1 = `Supersedes: ${shortOf(N1)}`
const NAMES_N2 = `Supersedes: ${shortOf(N2)}`

/** A review written from `lines`, its first line first. */
function written(params: { name: string; lines: readonly string[]; eol?: string }): VerdictFile {
	const text = [...params.lines, '', 'The review.', ''].join(params.eol ?? '\n')
	return reviewFile({ name: params.name, text })
}

/** A READY review written from `lines`, beside N1. */
function headed(params: { name: string; lines: readonly string[]; eol?: string }): StandingCase {
	const later = written({ ...params, name: 'critic-5.md' })
	return { ...accepted(params), files: [N1, later] }
}

/** N1, N2, R > N1, and a READY naming N2 under a first line that is no key line. */
function titled([name, first]: readonly [string, string]): StandingCase {
	const later = written({ name: 'critic-6.md', lines: [first, ...HEAD_LINES, NAMES_N2] })
	return {
		name,
		files: [N1, N2, R_OF_N1, later],
		state: 'blocked',
		blocking: [N2, later],
		ready: ['critic-5.md'],
	}
}

/** N1, N2 and a READY whose opening lines name N1, then `after`, which names N2 outside them. */
function outsideTheRun([name, after]: readonly [string, readonly string[]]): StandingCase {
	return notRead(besideN1AndN2({ name, lines: [NAMES_N1, ...after] }))
}

const TITLES: [string, string][] = [
	['P-2: a title first -> not read', '# Review'],
	['P-2: a # Design: heading first -> not read', `# Design: ${PREFIX}`],
	['P-2: a blank line first -> not read', ''],
	['P-2: an HTML comment first -> not read', '<!-- round 2 -->'],
]

const AFTER_THE_RUN: [string, string[]][] = [
	['P-3: after a blank line -> not read', ['', NAMES_N2]],
	['P-3: after Round: 2 -> not read', ['Round: 2', NAMES_N2]],
	['P-3: after a line of text -> not read', ['The review.', NAMES_N2]],
	['P-4: indented by one space -> not read', [` ${NAMES_N2}`]],
	['P-4: quoted -> not read', [`> ${NAMES_N2}`]],
	['P-4: in a fence -> not read', [FENCE, NAMES_N2, FENCE]],
	['P-4: in a fence opened by ```Design: x -> not read', [`${FENCE}Design: x`, NAMES_N2, FENCE]],
	[
		'P-4: in a fence opened by - ```Design: x on a list item -> not read',
		[`- ${FENCE}Design: x`, NAMES_N2, `  ${FENCE}`, FENCE],
	],
	['P-4: inside an HTML comment -> not read', ['<!--', NAMES_N2, '-->']],
	[
		'P-5: a margin fence between two list-item fences -> not read',
		[`- ${FENCE}`, '  sample', `  ${FENCE}`, FENCE, NAMES_N2, FENCE, `- ${FENCE}`, `  ${FENCE}`],
	],
]

const supersededCases: StandingCase[] = [
	headed({
		name: 'P-1: Supersedes: on line 1, before the two others -> read',
		lines: [NAMES_N1, ...HEAD_LINES],
	}),
	headed({
		name: 'P-1: all three lines bold list items -> read',
		lines: [`- **Design:** ${PREFIX}`, '- **Verdict:** READY', `- **${NAMES_N1}**`],
	}),
	headed({ name: 'P-1: CRLF line ends -> read', lines: [...HEAD_LINES, NAMES_N1], eol: '\r\n' }),
	...TITLES.map(titled),
	...AFTER_THE_RUN.map(outsideTheRun),
]

describe('verdictStandingOf - superseded reviews', () => {
	it.each(supersededCases)('$name', ({ files, state, blocking, ready }) => {
		const standing = verdictStandingOf({ hash: HASH, earlier: [EARLIER_HASH], files })

		expect({
			state: standing.state,
			blocking: standing.blocking,
			ready: standing.ready.map(function nameOf(file) {
				return file.name
			}),
		}).toEqual({ state, blocking, ready })
	})
})
