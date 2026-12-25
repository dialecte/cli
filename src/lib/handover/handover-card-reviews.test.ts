/** The card's `reviews` row (RVE-1 section 4.4): who ran the judging ends of the lot, read from its events file. */
import { lotWithRuns } from '../../../test/handover-reviews.ts'
import { showArguments } from '../../../test/handover-usage.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../../test/scratch-checks.constants.ts'
import { runHandoverShow } from '../../commands/handover.ts'

import { describe, expect, it } from 'vitest'

import type { RecordedRun } from '../../../test/handover-reviews.types.ts'

const WIDE_CARD = 400

/** The rows of the card the runs make, as the text a person reads. */
function cardRowsOf(params: { runs: RecordedRun[] }): string[] {
	const lot = lotWithRuns(params)
	const shown = runHandoverShow({ ...showArguments({ lot }), columns: WIDE_CARD })
	return shown.output.split('\n').map((line) => line.replace(/^│ /, '').replace(/\s*│$/, ''))
}

/** The `reviews` row the card prints for the runs; undefined when the card has none. */
function reviewsRowOf(params: { runs: RecordedRun[] }): string | undefined {
	return cardRowsOf(params).find((line) => line.startsWith('reviews'))
}

/** The `stationReviews` data of the card under --json. */
function stationReviewsOf(params: { runs: RecordedRun[] }): unknown {
	const lot = lotWithRuns(params)
	return JSON.parse(runHandoverShow(showArguments({ lot, json: true })).output).stationReviews
}

const EDIT_RUNS: RecordedRun[] = [
	{ station: 'test-writer', verdict: 'approve', byRunner: false },
	{ station: 'implementer', verdict: 'approve', byRunner: false },
]

const EDIT_END: RecordedRun = { station: 'implementer', byRunner: false }

const REVIEW_BY_RUNNER: RecordedRun = {
	station: 'test-reviewer',
	verdict: 'approve',
	byRunner: true,
}

describe('the card reviews row', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('C1: three judging ends all run by the runner, two of them again words -> the row counts them and the re-rolls', () => {
		expect(
			reviewsRowOf({
				runs: [
					{ station: 'test-reviewer', verdict: 'failed', byRunner: true },
					{ station: 'test-reviewer', verdict: 'limit', byRunner: true },
					REVIEW_BY_RUNNER,
				],
			}),
		).toBe('reviews  3 judging ends, each run by the runner · 2 runs ended failed or limit')
	})

	it('C2: hand ends with no stamped line before them -> neutral, by hand, before the runner rule', () => {
		expect(
			reviewsRowOf({
				runs: [
					EDIT_END,
					{ station: 'test-reviewer', verdict: 'approve', byRunner: false },
					{ station: 'reviewer', verdict: 'approve', byRunner: false, step: 2 },
				],
			}),
		).toBe('reviews  2 judging ends · 2 by hand, before the runner rule')
	})

	it('C3: a lot holding only edit-station ends -> the usage row and no reviews row', () => {
		const rows = cardRowsOf({ runs: EDIT_RUNS })

		expect({
			usageRow: rows.some((line) => line.startsWith('usage')),
			reviewsRow: rows.some((line) => line.startsWith('reviews')),
			stationReviews: stationReviewsOf({ runs: EDIT_RUNS }),
		}).toEqual({ usageRow: true, reviewsRow: false, stationReviews: undefined })
	})

	it('C4: --json -> stationReviews holds the counts', () => {
		expect(
			stationReviewsOf({
				runs: [
					{ station: 'implementer', verdict: 'failed', byRunner: true },
					{ station: 'test-writer', verdict: 'approve', byRunner: false },
					{ station: 'test-reviewer', verdict: 'failed', byRunner: true },
					REVIEW_BY_RUNNER,
					{ station: 'independent-reviewer', verdict: 'approve', byRunner: false, step: 2 },
				],
			}),
		).toEqual({ ends: 3, byRunner: 2, byHandBeforeRule: 1, rerolls: 1 })
	})

	it('C6: own-word judging ends carrying runner and no stamp -> counted as run by the runner', () => {
		expect(
			reviewsRowOf({
				runs: [
					REVIEW_BY_RUNNER,
					{ station: 'reviewer', verdict: 'approve', byRunner: true, step: 2 },
				],
			}),
		).toBe('reviews  2 judging ends, each run by the runner')
	})

	it('mixed: one runner own-word end and one hand own-word end -> no "each run by the runner", the hand end counted', () => {
		expect(
			reviewsRowOf({
				runs: [
					REVIEW_BY_RUNNER,
					{ station: 'reviewer', verdict: 'approve', byRunner: false, step: 2 },
				],
			}),
		).toBe('reviews  2 judging ends · 1 by hand, before the runner rule')
	})

	it('a hand end with --exit 1 and no word -> not counted as a hand own-word end', () => {
		expect(
			stationReviewsOf({
				runs: [REVIEW_BY_RUNNER, { station: 'reviewer', exit: 1, byRunner: false, step: 2 }],
			}),
		).toEqual({ ends: 2, byRunner: 1, byHandBeforeRule: 0, rerolls: 0 })
	})

	it('a runner own-word end and a hand failed end -> the hand again word is a re-roll, not a hand own-word end', () => {
		const runs: RecordedRun[] = [
			REVIEW_BY_RUNNER,
			{ station: 'reviewer', verdict: 'failed', byRunner: false, step: 2 },
		]

		expect({ row: reviewsRowOf({ runs }), data: stationReviewsOf({ runs }) }).toEqual({
			row: 'reviews  2 judging ends · 1 runs ended failed or limit',
			data: { ends: 2, byRunner: 1, byHandBeforeRule: 0, rerolls: 1 },
		})
	})
})
