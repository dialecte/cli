/**
 * The reviews a later READY review supersedes (G1-DV): a `Supersedes:` line holding the sha256 of an older review file
 * takes that file out of what blocks a recorded hash.
 */
import { createHash } from 'node:crypto'

import { notRead } from './design-verdicts-superseded.fixtures.ts'
import { verdictOfText, verdictStandingOf } from './design-verdicts.ts'

import { describe, expect, it } from 'vitest'

import type { VerdictFile, VerdictStanding } from './design.types.ts'

const HASH = 'f32caf8212e2'.padEnd(64, '0')
const EARLIER_HASH = '66f378ffbfc4'.padEnd(64, '1')
const PREFIX = HASH.slice(0, 12)
const EARLIER_PREFIX = EARLIER_HASH.slice(0, 12)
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
const N2_COPY = reviewFile({ name: 'critic-4.md', text: N2.text })
const R_OF_N1 = review({ name: 'critic-5.md', verdict: READY, lines: supersedes(N1) })

/** N1, R1 > N1, N2 > R1: a NOT READY that names the READY before it. */
const LATER_NOT_READY = review({
	name: 'critic-6.md',
	verdict: NOT_READY,
	lines: supersedes(R_OF_N1),
})

const DISAGREEING = review({
	name: 'critic-2.md',
	verdict: `${NOT_READY}\n\n    ${READY}`,
})
const OPEN_FENCED = reviewFile({
	name: 'critic-2.md',
	text: `Design: ${PREFIX}\n${READY}\n\n${FENCE}\nsample\n`,
})
const WITH_FIXES = review({ name: 'critic-2.md', verdict: 'Verdict: READY WITH FIXES' })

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

/** A READY review whose `lines` only show the line that supersedes N1, beside N1: it is not read. */
function sampled(params: { name: string; lines: readonly string[] }): StandingCase {
	return notRead(accepted(params))
}

const supersededCases: StandingCase[] = [
	{
		name: 'S-1: a READY naming the NOT READY, its name sorted before -> ready',
		files: [review({ name: 'critic-1.md', verdict: READY, lines: supersedes(N1) }), N1],
		state: 'ready',
		blocking: [],
		ready: ['critic-1.md'],
	},
	{
		name: 'S-2: a READY naming two NOT READY -> ready',
		files: [N1, N2, review({ name: 'critic-5.md', verdict: READY, lines: supersedes(N1, N2) })],
		state: 'ready',
		blocking: [],
		ready: ['critic-5.md'],
	},
	{
		name: 'S-3: a READY naming a review whose lines disagree -> ready',
		files: [
			DISAGREEING,
			review({ name: 'critic-5.md', verdict: READY, lines: supersedes(DISAGREEING) }),
		],
		state: 'ready',
		blocking: [],
		ready: ['critic-5.md'],
	},
	{
		name: 'S-3: a READY naming a review that leaves a fence open -> ready',
		files: [
			OPEN_FENCED,
			review({ name: 'critic-5.md', verdict: READY, lines: supersedes(OPEN_FENCED) }),
		],
		state: 'ready',
		blocking: [],
		ready: ['critic-5.md'],
	},
	{
		name: 'S-3: a READY naming a READY WITH FIXES -> ready',
		files: [
			WITH_FIXES,
			review({ name: 'critic-5.md', verdict: READY, lines: supersedes(WITH_FIXES) }),
		],
		state: 'ready',
		blocking: [],
		ready: ['critic-5.md'],
	},
	{
		name: 'S-4: NOT READY, READY, NOT READY, READY, each READY naming the one before it -> ready',
		files: [
			N1,
			R_OF_N1,
			LATER_NOT_READY,
			review({ name: 'critic-7.md', verdict: READY, lines: supersedes(LATER_NOT_READY) }),
		],
		state: 'ready',
		blocking: [],
		ready: ['critic-5.md', 'critic-7.md'],
	},
	{
		name: 'S-5: a NOT READY after the READY, naming it -> blocked by that one alone',
		files: [N1, R_OF_N1, LATER_NOT_READY],
		state: 'blocked',
		blocking: [LATER_NOT_READY],
		ready: ['critic-5.md'],
	},
	{
		name: 'S-6: two NOT READY, one named -> blocked by the other',
		files: [N1, N2, R_OF_N1],
		state: 'blocked',
		blocking: [N2],
		ready: ['critic-5.md'],
	},
	(function notReadySupersedesNothing(): StandingCase {
		const third = review({ name: 'critic-6.md', verdict: NOT_READY, lines: supersedes(N2) })
		return {
			name: 'S-7: a NOT READY naming a NOT READY supersedes nothing -> blocked by both',
			files: [N1, N2, R_OF_N1, third],
			state: 'blocked',
			blocking: [N2, third],
			ready: ['critic-5.md'],
		}
	})(),
	(function supersededLinesDoNotCount(): StandingCase {
		const fixes = review({
			name: 'critic-6.md',
			verdict: 'Verdict: READY WITH FIXES',
			lines: supersedes(N2),
		})
		return {
			name: 'F-1: a superseded review naming a NOT READY supersedes nothing -> blocked by it',
			files: [
				N1,
				N2,
				R_OF_N1,
				fixes,
				review({ name: 'critic-7.md', verdict: READY, lines: supersedes(fixes) }),
			],
			state: 'blocked',
			blocking: [N2],
			ready: ['critic-5.md', 'critic-7.md'],
		}
	})(),
	{
		name: 'S-8: a READY of the earlier design naming the other -> blocked by it',
		files: [
			N1,
			N2,
			R_OF_N1,
			review({
				name: 'critic-6.md',
				verdict: READY,
				design: EARLIER_PREFIX,
				lines: supersedes(N2),
			}),
		],
		state: 'blocked',
		blocking: [N2],
		ready: ['critic-5.md'],
	},
	(function quotedReadyIsNotRead(): StandingCase {
		const verdict = [...supersedes(N2), `> ${READY}`].join('\n')
		const quoted = review({ name: 'critic-6.md', verdict })
		return {
			name: 'S-9: a quoted-only READY naming the other -> blocked by it',
			files: [N1, N2, R_OF_N1, quoted],
			state: 'blocked',
			blocking: [N2, quoted],
			ready: ['critic-5.md'],
		}
	})(),
	{
		name: 'S-10: two reviews of the same bytes, their hash named -> blocked by both',
		files: [
			N1,
			N2,
			N2_COPY,
			review({ name: 'critic-5.md', verdict: READY, lines: supersedes(N1, N2) }),
		],
		state: 'blocked',
		blocking: [N2, N2_COPY],
		ready: ['critic-5.md'],
	},
	{
		name: 'F-3: two reviews of the same bytes, their full hash named -> blocked by both',
		files: [
			N1,
			N2,
			N2_COPY,
			review({
				name: 'critic-5.md',
				verdict: READY,
				lines: [...supersedes(N1), `Supersedes: ${N2.hash}`],
			}),
		],
		state: 'blocked',
		blocking: [N2, N2_COPY],
		ready: ['critic-5.md'],
	},
	besideN1AndN2({
		name: 'F-3: a longer prefix differing from the hash after 12 characters -> fits no file',
		lines: [...supersedes(N1), `Supersedes: ${shortOf(N2)}${N2.hash[12] === '0' ? '1' : '0'}`],
	}),
	accepted({ name: 'M-1: the full hash -> read', lines: [`Supersedes: ${N1.hash}`] }),
	accepted({
		name: 'M-1: **Supersedes:** with backticks and notes -> read',
		lines: [`**Supersedes:** \`${shortOf(N1)}…\` (the round 1 review)`],
	}),
	accepted({
		name: 'M-1: a list item in upper case -> read',
		lines: [`- SUPERSEDES: ${shortOf(N1).toUpperCase()}`],
	}),
	sampled({
		name: 'M-3: indented fence under a list item -> its Supersedes line not read',
		lines: [
			'- the earlier reviews:',
			'  - the line a later one would hold:',
			'',
			`    ${FENCE}`,
			...supersedes(N1).map(function indented(line) {
				return `    ${line}`
			}),
			`    ${FENCE}`,
		],
	}),
	sampled({
		name: 'M-3: fence opened by a list item -> its Supersedes line not read',
		lines: [
			`- ${FENCE}`,
			...supersedes(N1).map(function indented(line) {
				return `  ${line}`
			}),
			`  ${FENCE}`,
			'',
			`${FENCE}text`,
			'sample',
			FENCE,
		],
	}),
	besideN1AndN2({
		name: 'M-2: 11 characters -> not read',
		lines: [...supersedes(N1), `Supersedes: ${N2.hash.slice(0, 11)}`],
	}),
	besideN1AndN2({
		name: 'M-2: a letter after 12 characters -> not read',
		lines: [...supersedes(N1), `Supersedes: ${shortOf(N2)}g`],
	}),
	besideN1AndN2({
		name: 'M-2: 65 characters -> not read',
		lines: [...supersedes(N1), `Supersedes: ${N2.hash}0`],
	}),
	notRead(
		besideN1AndN2({
			name: 'M-2: a quoted line -> not read',
			lines: [...supersedes(N1), '', `> Supersedes: ${shortOf(N2)}`],
		}),
	),
	notRead(
		besideN1AndN2({
			name: 'M-2: a fenced line -> not read',
			lines: [...supersedes(N1), '', FENCE, `Supersedes: ${shortOf(N2)}`, FENCE],
		}),
	),
	besideN1AndN2({
		name: 'M-2: a file name -> not read',
		lines: [...supersedes(N1), `Supersedes: ${N2.name}`],
	}),
	besideN1AndN2({
		name: 'M-2: two hashes on one line -> the first alone read',
		lines: [`Supersedes: ${shortOf(N1)} ${shortOf(N2)}`],
	}),
	besideN1AndN2({
		name: 'M-2: the hash of the review before an edit -> fits no file',
		lines: supersedes(N1, N2),
		older: reviewFile({ name: N2.name, text: `${N2.text}Edited.\n` }),
	}),
	besideN1AndN2({
		name: 'M-2: Round: 9 -> not read',
		lines: [...supersedes(N1), 'Round: 9'],
	}),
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
