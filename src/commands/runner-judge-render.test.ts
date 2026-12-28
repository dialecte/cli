/** What `runner judge` says of a run: the lines a person reads, no review, and the `--json` object. */
import {
	answeredBut,
	ANSWERED,
	answeredWith,
	APPROVES_NOTHING,
	COST,
	EVERY_RESULT,
	FAILED,
	FIELDS,
	FILE_HASH,
	FLATTENED,
	HEAD,
	HEADER,
	HOLDING,
	HOSTILE,
	INVALID,
	LOOKS_REFUSED,
	outcomeOf,
	reportOf,
	settledClaimOf,
} from '../factory/judgement/__tests__/judgement-kit.ts'
import { vocabularyFixtureOf } from '../factory/runner/__tests__/station-kit.ts'
import { verdictOfText } from '../lib/design/design-verdicts.ts'
import { escapeControlCharacters, textOf } from '../lib/print/print.ts'
import { runnerFaultsOf } from './__tests__/runner-verb-case.ts'
import { judgementLinesOf, judgementObjectOf } from './runner-judge-render.ts'

import { describe, expect, it } from 'vitest'

import type { ReportChange } from '../factory/judgement/__tests__/judgement-kit.ts'
import type { JudgementReport, SettledClaim } from '../factory/judgement/judgement.types.ts'

const ALL_HOLD = '2 claims: 2 hold, 0 absent as said, 0 differ, 0 not found, 0 unproven'

/** The lines of a run whose two claims hold, up to the cost line. */
const BEFORE_COST = [HEADER, ALL_HOLD, '', APPROVES_NOTHING]
const COSTED_BY = 'Checked by design-facts (cccccccccccc): tier standard, model model-s'

function linesOf(report: JudgementReport): string[] {
	const vocabulary = {
		...vocabularyFixtureOf(),
		escape: (text: string) => escapeControlCharacters({ text }),
	}
	return judgementLinesOf({ report, vocabulary })
}

describe('judgementLinesOf: an answer -> the counts, the claims that do not hold, the cost line', () => {
	it.each<{ name: string; change: ReportChange; lines: string[] }>([
		{
			name: 'every result, with local changes -> what holds is counted, the rest listed in order',
			change: {
				tree: { root: '/work/repository', head: HEAD, changed: true },
				end: { state: 'answered', claims: EVERY_RESULT },
			},
			lines: [
				`${HEADER}, with local changes`,
				'6 claims: 2 hold, 1 absent as said, 1 differ, 1 not found, 1 unproven',
				'',
				'- line 28, differs: x is 1: it is 2 (src/x.ts:5)',
				'- line 60, not found: y is called: looked in src',
				'- line 71, unproven: z is so: the place named is not in the repository (src/y.ts:900)',
				'',
				APPROVES_NOTHING,
				COST,
			],
		},
		{
			name: 'all claims holding, a clean tree -> no claim listed',
			change: {},
			lines: [HEADER, ALL_HOLD, '', APPROVES_NOTHING, COST],
		},
		{
			name: 'two models, a partial count -> both named, partial',
			change: {
				observation: { servedModels: ['model-s', 'model-t'], partial: true, askedTier: 'strong' },
			},
			lines: [
				...BEFORE_COST,
				'Checked by design-facts (cccccccccccc): tier strong, model model-s+model-t, tokens 1000 (partial), 212.4 s',
			],
		},
		{
			name: 'no served model -> unknown',
			change: { observation: { servedModels: [] } },
			lines: [
				...BEFORE_COST,
				'Checked by design-facts (cccccccccccc): tier standard, model unknown, tokens 1000 (exact), 212.4 s',
			],
		},
		{
			name: 'nothing held, a partial count -> tokens unknown',
			change: { observation: { tokens: {}, partial: true } },
			lines: [...BEFORE_COST, `${COSTED_BY}, tokens unknown (partial), 212.4 s`],
		},
		{
			name: 'parts held and no total -> their figure',
			change: { observation: { tokens: { input: 100, output: 200 }, partial: true } },
			lines: [...BEFORE_COST, `${COSTED_BY}, tokens 300 (partial), 212.4 s`],
		},
	])('$name', ({ change, lines }) => {
		expect(outcomeOf(() => linesOf(reportOf(change)))).toEqual(lines)
	})
})

describe("judgementLinesOf: an unproven claim -> the engine's reason; after a refused look, the note", () => {
	it.each<{
		name: string
		unproven: Partial<SettledClaim>[]
		refusedLooks?: number
		listed: string[]
		said?: string[]
	}>([
		{
			name: 'a line past the end of the judged file',
			unproven: [
				{ line: 81, at: 'src/a.ts:1' },
				{ line: 82, result: 'not-found', note: 'looked in src' },
			],
			listed: [
				'- line 81, unproven: a name is so: the design has no such line (src/a.ts:1)',
				'- line 82, unproven: a name is so: the design has no such line',
			],
		},
		{
			name: 'a claim that holds with no place',
			unproven: [{ line: 3 }, { line: 5, result: 'differs' }],
			listed: [
				'- line 3, unproven: a name is so: no place was named',
				'- line 5, unproven: a name is so: no place was named',
			],
		},
		{
			name: 'nothing found, after refused looks',
			unproven: [
				{ line: 4, result: 'not-found', note: 'looked in src' },
				{ line: 80, result: 'absent', note: 'looked in lib' },
			],
			refusedLooks: 2,
			listed: [
				'- line 4, unproven: a name is so: looked in src',
				'- line 80, unproven: a name is so: looked in lib',
			],
			said: [LOOKS_REFUSED],
		},
		{
			name: 'a file and a line, or a range, that is not there -> not in the repository',
			unproven: [
				{ line: 6, at: 'src/none.ts:1' },
				{ line: 7, at: 'src/a.ts:3-900' },
			],
			listed: [
				'- line 6, unproven: a name is so: the place named is not in the repository (src/none.ts:1)',
				'- line 7, unproven: a name is so: the place named is not in the repository (src/a.ts:3-900)',
			],
		},
		{
			name: 'a place that reads as neither form -> not a file and a line',
			unproven: [
				{ line: 8, result: 'differs', at: 'src/a.ts:9-3' },
				{ line: 9, at: 'src/a.ts' },
				{ line: 10, at: 'src/a.ts:1,3' },
				{ line: 11, result: 'differs', at: 'src/a.ts:x' },
			],
			listed: [
				'- line 8, unproven: a name is so: the place named is not a file and a line (src/a.ts:9-3)',
				'- line 9, unproven: a name is so: the place named is not a file and a line (src/a.ts)',
				'- line 10, unproven: a name is so: the place named is not a file and a line (src/a.ts:1,3)',
				'- line 11, unproven: a name is so: the place named is not a file and a line (src/a.ts:x)',
			],
		},
	])('$name', ({ unproven, refusedLooks = 0, listed, said = [] }) => {
		const claims = [
			...HOLDING,
			...unproven.map((change) => settledClaimOf({ ...change, settled: 'unproven' })),
		]
		const change: ReportChange = { end: { state: 'answered', claims }, refusedLooks }

		expect(outcomeOf(() => linesOf(reportOf(change)))).toEqual([
			HEADER,
			`${claims.length} claims: 2 hold, 0 absent as said, 0 differ, 0 not found, ${unproven.length} unproven`,
			'',
			...listed,
			'',
			APPROVES_NOTHING,
			...said,
			COST,
		])
	})
})

describe('judgementLinesOf: a first answer refused, or looks refused -> one line each says so', () => {
	it.each<{ name: string; change: ReportChange; said: string[] }>([
		{ name: 'refused looks', change: { refusedLooks: 2 }, said: [LOOKS_REFUSED] },
		{
			name: 'a first answer with two faults',
			change: { refused: ['$.claims: missing', '$.extra: unknown key'] },
			said: ['A first answer was refused: $.claims: missing; $.extra: unknown key'],
		},
		{
			name: 'both',
			change: { refusedLooks: 2, refused: ['$.claims: missing'] },
			said: [LOOKS_REFUSED, 'A first answer was refused: $.claims: missing'],
		},
	])('$name', ({ change, said }) => {
		expect(outcomeOf(() => linesOf(reportOf(change)))).toEqual([
			HEADER,
			ALL_HOLD,
			'',
			APPROVES_NOTHING,
			...said,
			COST,
		])
	})
})

describe('judgementLinesOf: a run without an answer -> says there is none, and why', () => {
	it.each<{ name: string; change: ReportChange; why: string; said: string[] }>([
		{
			name: 'two answers of a wrong form',
			change: {
				end: { state: 'invalid-answer', faults: ['$.claims: below minItems 1', '$.x: missing'] },
				refused: ['$.claims: missing'],
			},
			why: 'No answer: $.claims: below minItems 1; $.x: missing',
			said: ['A first answer was refused: $.claims: missing'],
		},
		{
			name: 'a silent agent',
			change: { end: { state: 'failed', outcome: { kind: 'stalled', silentMs: 900_000 } } },
			why: 'No answer: stalled',
			said: [],
		},
		{
			name: 'a spent budget, after refused looks',
			change: {
				end: {
					state: 'failed',
					outcome: { kind: 'budget', stoppedBy: 'runner', limit: 'maxTotalTokens' },
				},
				refusedLooks: 2,
			},
			why: 'No answer: budget: maxTotalTokens',
			said: [LOOKS_REFUSED],
		},
	])('$name', ({ change, why, said }) => {
		expect(outcomeOf(() => linesOf(reportOf(change)))).toEqual([
			HEADER,
			why,
			'',
			APPROVES_NOTHING,
			...said,
			COST,
		])
	})
})

describe('judgementLinesOf: texts with key lines, fences, breaks or control characters -> no review, nothing raw', () => {
	it.each<{ name: string; change: ReportChange }>([
		{ name: 'in a claim', change: answeredWith({ claim: HOSTILE }) },
		{ name: 'in a note', change: answeredWith({ note: HOSTILE }) },
		{ name: 'in a place', change: answeredWith({ at: HOSTILE, settled: 'unproven' }) },
		{
			name: 'in the name of the judged file',
			change: { subject: { name: HOSTILE, hash: FILE_HASH, text: 'one\ntwo\n' } },
		},
		{
			name: 'in the repository folder',
			change: { tree: { root: HOSTILE, head: HEAD, changed: false } },
		},
		{ name: 'in a fault of the first answer', change: { refused: [HOSTILE] } },
		{
			name: 'in a fault of the second answer',
			change: { end: { state: 'invalid-answer', faults: [HOSTILE] } },
		},
		{
			name: "in an agent's error",
			change: {
				end: { state: 'failed', outcome: { kind: 'agent-error', code: 1, message: HOSTILE } },
			},
		},
		{ name: 'in a served model', change: { observation: { servedModels: [HOSTILE] } } },
	])('$name', ({ change }) => {
		const read = outcomeOf(() => {
			const lines = linesOf(reportOf(change))
			return {
				review: verdictOfText({ text: textOf(lines) }),
				raw: lines.filter((line) => escapeControlCharacters({ text: line }) !== line),
				flattened: lines.filter((line) => line.includes(FLATTENED)).length,
			}
		})
		expect(read).toEqual({ review: { designs: [] }, raw: [], flattened: 1 })
	})

	it('a claim opening a fence and a key line -> one listed line, the whole output names nothing', () => {
		const change = answeredWith({ claim: HOSTILE, note: 'a\u2028b\u202ec\td' })
		const read = outcomeOf(() => linesOf(reportOf(change)).slice(2, 4))

		expect(read).toEqual([
			'',
			`- line 1, differs: ${FLATTENED}: a\\u{2028}b\\u{202e}c\\u{9}d (src/a.ts:1)`,
		])
	})
})

describe("judgementObjectOf: each end of a run -> one object the runner's schema accepts", () => {
	it.each<{ name: string; change: ReportChange; object: Record<string, unknown> }>([
		{
			name: 'answered -> every claim, what holds included',
			change: { end: { state: 'answered', claims: EVERY_RESULT } },
			object: ANSWERED,
		},
		{
			name: 'answered after a refusal and refused looks, on a changed tree',
			change: {
				end: { state: 'answered', claims: HOLDING },
				refused: ['$.claims: missing'],
				refusedLooks: 2,
				tree: { root: '/work/repository', head: HEAD, changed: true },
			},
			object: {
				...FIELDS,
				state: 'answered',
				claims: HOLDING,
				refused: ['$.claims: missing'],
				refusedLooks: 2,
				changed: true,
			},
		},
		{
			name: 'an invalid answer -> its faults, no claim',
			change: {
				end: { state: 'invalid-answer', faults: ['$.claims: missing'] },
				refused: ['$: not an object'],
			},
			object: {
				...FIELDS,
				state: 'invalid-answer',
				faults: ['$.claims: missing'],
				refused: ['$: not an object'],
			},
		},
		{
			name: 'a failed run -> its outcome, no claim',
			change: { end: { state: 'failed', outcome: { kind: 'stalled', silentMs: 900_000 } } },
			object: { ...FIELDS, state: 'failed', outcome: { kind: 'stalled', silentMs: 900_000 } },
		},
		{
			name: 'texts of the agent -> kept as written',
			change: { end: { state: 'invalid-answer', faults: [HOSTILE] } },
			object: { ...FIELDS, state: 'invalid-answer', faults: [HOSTILE] },
		},
	])('$name', ({ change, object }) => {
		const read = outcomeOf(() => {
			const made = judgementObjectOf({ report: reportOf(change) })
			return { made, faults: runnerFaultsOf(JSON.stringify(made)) }
		})
		expect(read).toStrictEqual({ made: object, faults: [] })
	})
})

function isAccepted(object: unknown): boolean {
	return runnerFaultsOf(JSON.stringify(object)).length === 0
}

describe("the runner's schema: a judgement object that is not whole -> refused", () => {
	const unsettled = { line: 1, claim: 'a', result: 'holds', note: 'n' }

	it.each<{ name: string; whole: unknown; half: unknown }>([
		{ name: 'answered without claims', ...answeredBut({ claims: undefined }) },
		{ name: 'answered with no claim at all', ...answeredBut({ claims: [] }) },
		{ name: 'a claim the engine did not settle', ...answeredBut({ claims: [unsettled] }) },
		{
			name: 'a claim settled as something else',
			...answeredBut({ claims: [{ ...unsettled, settled: 'proven' }] }),
		},
		{
			name: 'claims beside a failed state',
			whole: FAILED,
			half: { ...FAILED, claims: HOLDING },
		},
		{
			name: 'an invalid answer without faults',
			whole: INVALID,
			half: { ...INVALID, faults: undefined },
		},
		{ name: 'an empty list of first faults', ...answeredBut({ refused: [] }) },
		{ name: 'no count of refused looks', ...answeredBut({ refusedLooks: undefined }) },
		{ name: 'an unknown key', ...answeredBut({ verdict: 'READY' }) },
	])('$name', ({ whole, half }) => {
		expect([isAccepted(whole), isAccepted(half)]).toEqual([true, false])
	})

	it('the whole answered object -> no fault', () => {
		expect(runnerFaultsOf(JSON.stringify(ANSWERED))).toEqual([])
	})
})
