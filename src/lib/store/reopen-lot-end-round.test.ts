/**
 * `reopenReviewReasonOf` and the approving end of a reopened lot (RND-1 D3, D4, rows A1-A7b): an end counts at its
 * start's round when it names none; an approving reviewer end recorded after the reopen with no round at all is named,
 * with its repair command, not the bare `noReview`.
 */
import { LOT_NAME } from '../../../test/lot-describe.constants.ts'
import { GIVEN_TIME } from '../../../test/reopen-lot.constants.ts'
import {
	AFTER_REOPEN_END,
	BEFORE_REOPEN,
	KEYED_RUN,
	LATER_END,
	OTHER_KEYED_RUN,
	REOPEN_ROUND,
} from '../../../test/station-end-key.constants.ts'
import { keyedRun, reopenedLotWith } from '../../../test/station-end-key.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { REOPEN_APPROVE_LINES } from './reopen-lot.constants.ts'
import { reopenReviewReasonOf } from './reopen-lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LotEvent } from '../events/event.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const ROUND = String(REOPEN_ROUND)

/** The `noReview` line of the lot's reopen round. */
const NO_REVIEW = fillMessage({
	template: REOPEN_APPROVE_LINES.noReview,
	values: { lot: LOT_NAME, round: ROUND },
})

/** The `endWithoutRound` line naming `end`. */
function endWithoutRoundOf(end: string): string {
	return fillMessage({
		template: REOPEN_APPROVE_LINES.endWithoutRound,
		values: { lot: LOT_NAME, end, round: ROUND },
	})
}

/** The repair the line gives, as an operator types it. */
const REPAIR = `dialecte lot station ${LOT_NAME} end reviewer --round ${ROUND} --verdict approve`

const APPROVE = { verdict: 'approve' }

/** An approving reviewer end recorded alone (no start) at `endAt`, with `fields` over the verdict. */
function aloneEnd(params: {
	run: string
	id: string
	endAt?: string
	fields?: Record<string, unknown>
}): LotEvent[] {
	return keyedRun({
		run: params.run,
		station: 'reviewer',
		start: null,
		end: { ...APPROVE, ...params.fields },
		endId: params.id,
		endAt: params.endAt,
	})
}

/** `expected` is read lazily: the `endWithoutRound` line needs the constant the lot adds. */
type Row = {
	name: string
	events: LotEvent[]
	expected: () => string | undefined
	contains?: string[]
}

const ROWS: Row[] = [
	{
		name: 'A1: a paired approving end with no round, its start at the reopen round (the 0705 shape) → the approval counts',
		events: keyedRun({
			run: KEYED_RUN,
			station: 'reviewer',
			start: { round: REOPEN_ROUND },
			end: APPROVE,
		}),
		expected: () => undefined,
	},
	{
		name: 'A2: the same, its start at an earlier round → noReview',
		events: keyedRun({
			run: KEYED_RUN,
			station: 'reviewer',
			start: { round: REOPEN_ROUND - 1 },
			end: APPROVE,
		}),
		expected: () => NO_REVIEW,
	},
	{
		name: 'A3: two approving ends recorded alone with no round after the reopen → endWithoutRound names the last one and the repair',
		events: [
			...aloneEnd({ run: KEYED_RUN, id: 'ev-alone-1', endAt: AFTER_REOPEN_END }),
			...aloneEnd({ run: OTHER_KEYED_RUN, id: 'ev-alone-2', endAt: LATER_END }),
		],
		expected: () => endWithoutRoundOf('ev-alone-2'),
		contains: [REPAIR, 'ev-alone-2'],
	},
	{
		name: 'A4: an approving end that names its round → the approval counts',
		events: aloneEnd({ run: KEYED_RUN, id: 'ev-alone-1', fields: { round: REOPEN_ROUND } }),
		expected: () => undefined,
	},
	{
		name: 'A5: a roundless end that is no approval → noReview',
		events: aloneEnd({
			run: KEYED_RUN,
			id: 'ev-alone-1',
			fields: { verdict: 'fix-then-repass' },
		}),
		expected: () => NO_REVIEW,
	},
	{
		name: 'A6: a reviewer start with no round and its approving end with no round → endWithoutRound',
		events: keyedRun({ run: KEYED_RUN, station: 'reviewer', start: {}, end: APPROVE }),
		expected: () => endWithoutRoundOf(`ev-${KEYED_RUN}-end`),
	},
	{
		name: 'A7: the roundless approving end was written before the reopen → noReview, that end not named',
		events: aloneEnd({ run: KEYED_RUN, id: 'ev-alone-1', endAt: BEFORE_REOPEN }),
		expected: () => NO_REVIEW,
	},
	{
		name: 'A7b: the roundless approving end carries the reopen’s own time → endWithoutRound (the bound is “at or after”)',
		events: aloneEnd({ run: KEYED_RUN, id: 'ev-alone-1', endAt: GIVEN_TIME }),
		expected: () => endWithoutRoundOf('ev-alone-1'),
	},
]

describe('the approving end of a reopened lot (RND-1)', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$name', ({ events, expected, contains }) => {
		const lot = reopenedLotWith({ events })

		const reason = reopenReviewReasonOf({ lotFolder: lot.lotFolder, worktree: lot.worktree })

		expect(reason).toBe(expected())
		for (const text of contains ?? []) expect(reason).toContain(text)
	})
})
