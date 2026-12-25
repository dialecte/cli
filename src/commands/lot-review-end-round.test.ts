/**
 * `dialecte lot review` of a reopened lot whose approving reviewer end names no round (RND-1 rows T1, T2): a paired end
 * counts at its start's round (the approve line is ready); a legacy end recorded alone is named with the route through `lot status`.
 */
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { VERB_NOW } from '../../test/reopen-lot.constants.ts'
import { reopenHost } from '../../test/reopen-lot.ts'
import { KEYED_RUN, REOPEN_ROUND } from '../../test/station-end-key.constants.ts'
import { keyedRun, reopenedLotWith } from '../../test/station-end-key.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { REOPEN_APPROVE_LINES } from '../lib/store/reopen-lot.constants.ts'
import { runLotReview } from './lot-review.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LotEvent } from '../lib/events/event.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const ROUND = String(REOPEN_ROUND)

const APPROVE = { verdict: 'approve' }

/** What the review output says of the approve line: ready, the `noReview` line, the `legacyEndNoRound` line. */
function approveFactsOf(output: string, end: string) {
	return {
		ready: output.includes('approve: ready:'),
		noReview: output.includes(
			fillMessage({
				template: REOPEN_APPROVE_LINES.noReview,
				values: { lot: LOT_NAME, round: ROUND },
			}),
		),
		endWithoutRound: output.includes(
			`lot approve: ${LOT_NAME} was reopened and no approving review round covers it: the approving reviewer end ${end} names no round, so round ${ROUND} is not covered: dialecte lot status ${LOT_NAME} names the step`,
		),
	}
}

const ROWS: { name: string; events: LotEvent[]; end: string; expected: unknown }[] = [
	{
		name: 'T1: a paired approving end with no round, its start at the reopen round → the approve line is ready, no noReview',
		events: keyedRun({
			run: KEYED_RUN,
			station: 'reviewer',
			start: { round: REOPEN_ROUND },
			end: APPROVE,
		}),
		end: `ev-${KEYED_RUN}-end`,
		expected: { ready: true, noReview: false, endWithoutRound: false },
	},
	{
		name: 'T2: an approving end recorded alone with no round → the approve line names that end and its repair',
		events: keyedRun({
			run: KEYED_RUN,
			station: 'reviewer',
			start: null,
			end: APPROVE,
			endId: 'ev-alone-1',
		}),
		end: 'ev-alone-1',
		expected: { ready: false, noReview: false, endWithoutRound: true },
	},
]

describe(
	'lot review of a reopened lot with a roundless approving end',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(ROWS)('$name', ({ events, end, expected }) => {
			const lot = reopenedLotWith({ events })
			const { host } = reopenHost({ head: lot.head, draft: false, approvable: true })

			const result = runLotReview({
				cwd: lot.workspace.repository,
				argv: [LOT_NAME, '--no-open'],
				now: VERB_NOW,
				host,
			})

			expect(approveFactsOf(result.output, end)).toEqual(expected)
		})
	},
)
