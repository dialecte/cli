/**
 * The answer a `revised` receipt keeps of what the case did on the lot base (design RDB-1b D2, D3; row 1.4b): the
 * causes of "no answer", each with no path of the throwaway copy. With it, the two readers of `covered-on-base.ts`
 * that an exact entry and a run with no lot reach.
 */
import { coveredVerdictOf, testCodeChangedRefusal } from './covered-on-base.ts'
import { revisedOnBaseOf } from './revised-on-base.ts'
import {
	BASE_LACKS_IGNORED_INPUT,
	BASE_RED_FOLDER_PREFIX,
	BASE_RED_TREE_FOLDER,
	TEST_CODE_CHANGED_AFTER_GREEN,
} from './tdd.constants.ts'

import { describe, expect, it } from 'vitest'

import type { BaseRedVerdict } from './base-red.types.ts'
import type { RevisedOnBase } from './revised-on-base.types.ts'
import type { RunCase, TddContext } from './tdd.types.ts'

const BASE = 'a'.repeat(40)
const COPY = `/private/tmp/${BASE_RED_FOLDER_PREFIX}Ab12/${BASE_RED_TREE_FOLDER}`

type AnswerRow = {
	row: string
	verdict: BaseRedVerdict
	expected: Omit<RevisedOnBase, 'at' | 'base'>
}

const ANSWER_ROWS: AnswerRow[] = [
	{ row: 'it passes there', verdict: { kind: 'passes' }, expected: { answer: 'passes' } },
	{
		row: 'it fails there',
		verdict: {
			kind: 'red',
			failure: { kind: 'assertion', message: 'expected 1 to be 2' },
			productionHash: 'b'.repeat(64),
		},
		expected: { answer: 'red' },
	},
	{
		row: 'a missing export → the first line of the cause',
		verdict: {
			kind: 'refused',
			reason: 'missing-export (not a red): extra is not a function\n    at src/sum.test.ts:4',
			cannotJudge: true,
		},
		expected: { answer: 'none', why: 'missing-export (not a red): extra is not a function' },
	},
	{
		row: 'a cause naming a file of the throwaway copy → the path of the copy cut out',
		verdict: { kind: 'refused', reason: `error (not a red): cannot find '${COPY}/src/size.ts'` },
		expected: { answer: 'none', why: "error (not a red): cannot find 'src/size.ts'" },
	},
	{
		row: 'a git-ignored input the base copy lacks → it lacks a file the test reads',
		verdict: { kind: 'refused', reason: BASE_LACKS_IGNORED_INPUT, cannotJudge: true },
		expected: { answer: 'none', why: 'it lacks a file the test reads' },
	},
	{
		row: 'a run past its bound → its run there did not end in time',
		verdict: { kind: 'refused', reason: 'timeout (not a red): killed', timedOut: true },
		expected: { answer: 'none', why: 'its run there did not end in time' },
	},
	{
		row: 'production files the lot adds → they are named, once each, and no cause',
		verdict: {
			kind: 'refused',
			reason: 'error (not a red): cannot find the module',
			cannotJudge: true,
			evidence: [
				{ file: 'src/size.test.ts', target: 'src/size.ts', names: ['size'], entirelyNew: true },
				{ file: 'src/test/wanted.ts', target: 'src/size.ts', names: ['size'], entirelyNew: true },
				{ file: 'src/size.test.ts', target: 'src/sum.ts', names: ['extra'], entirelyNew: false },
			],
		},
		expected: { answer: 'none', lacks: ['src/size.ts'] },
	},
]

describe('revisedOnBaseOf', () => {
	it.each(ANSWER_ROWS)('$row', ({ verdict, expected }) => {
		expect(revisedOnBaseOf({ verdict, base: BASE })).toEqual({ ...expected, base: BASE })
	})
})

const COVERED_CASE = { file: 'src/sum.test.ts', name: 'sum > a', project: '' } as RunCase

describe('coveredVerdictOf', () => {
	it.each([
		{
			row: 'a file the lot adds → revised, none, the file named',
			verdict: {
				kind: 'refused',
				reason: 'error (not a red): cannot find the module',
				cannotJudge: true,
				evidence: [
					{ file: 'src/sum.test.ts', target: 'src/size.ts', names: ['size'], entirelyNew: true },
				],
			} satisfies BaseRedVerdict,
			expected: { answer: 'none', lacks: ['src/size.ts'] },
		},
		{
			row: 'another cause → revised, none, its cause',
			verdict: {
				kind: 'refused',
				reason: 'missing-export (not a red): extra is not a function',
				cannotJudge: true,
			} satisfies BaseRedVerdict,
			expected: { answer: 'none', why: 'missing-export (not a red): extra is not a function' },
		},
	])('at the lot base, an exact entry, $row', ({ verdict, expected }) => {
		const judgement = coveredVerdictOf({
			testCase: COVERED_CASE,
			verdict,
			context: { base: BASE, atLotBase: true } as TddContext,
			covering: {
				entry: { case: 'src/sum.test.ts::sum > a', reason: 'reworded' },
				lot: '0001-lot',
			},
		})

		expect({ kind: judgement.kind, onBase: judgement.onBase }).toEqual({
			kind: 'revised',
			onBase: { ...expected, base: BASE },
		})
	})
})

describe('testCodeChangedRefusal', () => {
	it('after a green, a run with no lot → the reason and the changed files, no route', () => {
		const judgement = testCodeChangedRefusal({
			testCase: COVERED_CASE,
			files: ['src/test/wanted.ts', 'src/sum.test.ts'],
			lot: undefined,
			afterGreen: true,
		})

		expect(judgement.detail).toBe(
			`${TEST_CODE_CHANGED_AFTER_GREEN} (src/test/wanted.ts, src/sum.test.ts)`,
		)
	})
})
