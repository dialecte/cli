/** The holds answer is the same before the plan of a re-judge is recorded and after. */
import {
	LOST_PASS,
	LOST_PASS_OLDER_ACCEPT,
	LOST_REVISED_PASS,
} from '../../../test/base-rejudge-lot.constants.ts'
import { baseRejudgeLot } from '../../../test/base-rejudge-lot.ts'
import { recordRejudge, rejudgeBaseEvidence } from './base-rejudge.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RejudgeScenario } from '../../../test/base-rejudge-lot.types.ts'
import type { BaseRejudge } from './base-rejudge.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-12-01T10:00:00.000Z')

type Row = { row: string; scenario: RejudgeScenario; expected: boolean[] }

/** Records the answer's plan, when it holds one. */
function recorded(params: { root: string; answer: BaseRejudge }): void {
	const { root, answer } = params
	if ('planned' in answer && answer.planned) recordRejudge({ root, planned: answer.planned })
}

/** What the answer says of holding; a refused answer whole. */
function holdsOf(answer: BaseRejudge) {
	return 'holds' in answer ? answer.holds : answer
}

describe('rejudgeBaseEvidence, recordRejudge, rejudgeBaseEvidence', function () {
	it.each<Row>([
		{
			row: 'I1 a lost base-accepted pass: does not hold, before and after',
			scenario: LOST_PASS,
			expected: [false, false],
		},
		{
			row: 'I2 a lost revised pass with a base accept: holds by its red, before and after',
			scenario: LOST_REVISED_PASS,
			expected: [true, true],
		},
		{
			row: 'I3 a lost pass accepted on base at an older case hash: does not hold, before and after',
			scenario: LOST_PASS_OLDER_ACCEPT,
			expected: [false, false],
		},
	])('$row', { timeout: 60_000 }, async function (row) {
		const root = await baseRejudgeLot(row.scenario)

		const first = await rejudgeBaseEvidence({ root, now: () => NOW })
		recorded({ root, answer: first })
		const second = await rejudgeBaseEvidence({ root, now: () => NOW })

		expect([holdsOf(first), holdsOf(second)]).toEqual(row.expected)
	})
})
