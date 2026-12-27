/**
 * The readers of a reopened lot (RW-1 design 3.5, 3.6, rows A1-A6, T1-T3, N1): `lot approve` needs a review of the
 * reopened head, `lot review` lists the reason, `lot status` names the reopen and its CI-red line names the reopen
 * station. Every Given is a raw record; the one verb under test is each row's When.
 */
import { appendFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

import { statusNextOf } from '../../test/landed-status-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { writeRound } from '../../test/reopen-lot-rounds.ts'
import {
	APPROVER,
	GIVEN_TIME,
	LANDED_NUMBER,
	REOPEN_REASON,
	SECOND_FILE,
	VERB_NOW,
} from '../../test/reopen-lot.constants.ts'
import {
	commitChange,
	reopenHost,
	reopenableLot,
	rewriteLandingHead,
	writeReadyMark,
	writeReopen,
} from '../../test/reopen-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { CI_RECORD_FILE } from '../lib/landing/ci-record.constants.ts'
import {
	REOPEN_APPROVE_LINES,
	REOPEN_FIX_NEXT,
	REOPEN_STATUS_SUFFIX,
} from '../lib/store/reopen-lot.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runLotApprove } from './lot-approve.ts'
import { runLotReview } from './lot-review.ts'
import { runLot } from './lot.ts'
import { lineReadinessOf } from './orchestrate-line-readiness.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RecordingHost } from '../../test/land-lot.types.ts'
import type { ReadyLot } from '../../test/landed-status-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Case = { observed: unknown; expected: unknown }

type Row = { name: string; run: () => Case }

/** An approvable change request #7 at the lot's head (open, not a draft, green checks, a merge queue). */
function approvableHost(lot: ReadyLot): RecordingHost {
	return reopenHost({ head: lot.head, draft: false, approvable: true })
}

/** `lot <verb> <lot> ...words` run from the repository, with the host (`runLot` hands it to `status` only). */
function lotVerb(params: { lot: ReadyLot; words: string[]; host?: RecordingHost }) {
	const [verb, ...rest] = params.words
	const host = params.host?.host ?? approvableHost(params.lot).host
	const common = {
		cwd: params.lot.workspace.repository,
		argv: [LOT_NAME, ...rest],
		now: VERB_NOW,
	}
	if (verb === 'approve') return runLotApprove({ ...common, host })
	if (verb === 'review') return runLotReview({ ...common, host })
	return runLot({ ...common, argv: [verb, LOT_NAME, ...rest], host })
}

/** `lot approve --by person-a` with an approvable host; the result, whether an approval was written and the host's calls. */
function approveFacts(lot: ReadyLot) {
	const recording = approvableHost(lot)
	const result = lotVerb({ lot, words: ['approve', '--by', APPROVER], host: recording })
	const approvals = join(lot.lotFolder, STORE_FILES.approvals)
	return { result, written: existsSync(approvals), calls: recording.calls }
}

/** The reopened lot of A3-A6: a reopen (round 1), an approving round 1, then the land's ready mark. */
function reopenedAndLanded(params: { withRound: boolean }): ReadyLot {
	const lot = reopenableLot()
	writeReopen({ lot })
	if (params.withRound) writeRound({ lot, round: 1, verdict: 'approve' })
	writeReadyMark({ lot })
	return lot
}

/** The lot of A5: A4's Givens, then a commit changing the second file and a landing rewritten at its head. */
function reopenedAndRebased(): ReadyLot {
	const lot = reopenableLot()
	writeReopen({ lot })
	writeRound({ lot, round: 1, verdict: 'approve' })
	const head = commitChange({ lot, file: SECOND_FILE })
	rewriteLandingHead({ lot, head })
	writeReadyMark({ lot, head })
	return { ...lot, head }
}

/** A failing CI record of `shard 2` at the lot's head, as `lot review` keeps it. */
function recordFailingCi(lot: ReadyLot): void {
	appendFileSync(
		join(lot.lotFolder, CI_RECORD_FILE),
		`${JSON.stringify({
			schema: 1,
			at: '2026-11-27T10:00:00.000Z',
			by: 'review',
			number: LANDED_NUMBER,
			head: lot.head,
			state: 'failing',
			checks: [{ name: 'shard 2', outcome: 'failing', run: '111' }],
		})}\n`,
	)
}

/** The JSON of `lot status` of the lot. */
function statusJsonOf(lot: ReadyLot): Record<string, unknown> {
	const result = lotVerb({ lot, words: ['status', '--json'] })
	return JSON.parse(result.output) as Record<string, unknown>
}

const ROWS: Row[] = [
	{
		name: 'A1: a reopened lot is refused before the host, nothing recorded',
		run: function approveReopened() {
			const lot = reopenableLot()
			writeReopen({ lot })

			const { result, written, calls } = approveFacts(lot)

			return {
				observed: { exitCode: result.exitCode, output: result.output, written, calls },
				expected: {
					exitCode: 1,
					output: fillMessage({
						template: REOPEN_APPROVE_LINES.reopened,
						values: { lot: LOT_NAME, reason: REOPEN_REASON },
					}),
					written: false,
					calls: [],
				},
			}
		},
	},
	{
		name: 'A2: lot review lists the reason of the reopen and no ready approve line',
		run: function reviewReopened() {
			const lot = reopenableLot()
			writeReopen({ lot })

			const { output } = lotVerb({ lot, words: ['review', '--no-open'] })

			return {
				observed: {
					reopened: output.includes(
						fillMessage({
							template: REOPEN_APPROVE_LINES.reopened,
							values: { lot: LOT_NAME, reason: REOPEN_REASON },
						}),
					),
					ready: output.includes('approve: ready:'),
				},
				expected: { reopened: true, ready: false },
			}
		},
	},
	{
		name: 'A3: a landed reopen with no review round after it names noReview, nothing recorded',
		run: function approveWithoutReview() {
			const lot = reopenedAndLanded({ withRound: false })

			const { result, written } = approveFacts(lot)

			return {
				observed: { exitCode: result.exitCode, output: result.output, written },
				expected: {
					exitCode: 1,
					output: fillMessage({
						template: REOPEN_APPROVE_LINES.noReview,
						values: { lot: LOT_NAME, round: '1' },
					}),
					written: false,
				},
			}
		},
	},
	{
		name: 'A3b: an approving round before the reopen round does not count → noReview of round 2',
		run: function approveWithEarlierRound() {
			const lot = reopenableLot()
			writeRound({ lot, round: 1, verdict: 'approve' })
			writeReopen({ lot })
			writeReadyMark({ lot })

			const { result, written } = approveFacts(lot)

			return {
				observed: { exitCode: result.exitCode, output: result.output, written },
				expected: {
					exitCode: 1,
					output: fillMessage({
						template: REOPEN_APPROVE_LINES.noReview,
						values: { lot: LOT_NAME, round: '2' },
					}),
					written: false,
				},
			}
		},
	},
	{
		name: 'A3c: a reopen round that did not approve → noReview of round 1',
		run: function approveWithFixRound() {
			const lot = reopenableLot()
			writeReopen({ lot })
			writeRound({ lot, round: 1, verdict: 'fix-then-repass' })
			writeReadyMark({ lot })

			const { result, written } = approveFacts(lot)

			return {
				observed: { exitCode: result.exitCode, output: result.output, written },
				expected: {
					exitCode: 1,
					output: fillMessage({
						template: REOPEN_APPROVE_LINES.noReview,
						values: { lot: LOT_NAME, round: '1' },
					}),
					written: false,
				},
			}
		},
	},
	{
		name: 'A4b: an approving round at the reopen round and the head unmoved → approved (passes on the base)',
		run: function approveAfterReview() {
			const lot = reopenedAndLanded({ withRound: true })

			const { result, written } = approveFacts(lot)

			return {
				observed: { exitCode: result.exitCode, written },
				expected: { exitCode: 0, written: true },
			}
		},
	},
	{
		name: 'A5: a rebase moved the tree after the approving round → treeMoved, nothing recorded',
		run: function approveAfterRebase() {
			const lot = reopenedAndRebased()

			const { result, written } = approveFacts(lot)

			return {
				observed: { exitCode: result.exitCode, output: result.output, written },
				expected: {
					exitCode: 1,
					output: fillMessage({
						template: REOPEN_APPROVE_LINES.treeMoved,
						values: { lot: LOT_NAME, round: '1', next: '2' },
					}),
					written: false,
				},
			}
		},
	},
	{
		name: 'A6b: a person verified the moved tree → approved (passes on the base)',
		run: function approveAfterVerify() {
			const lot = reopenedAndRebased()
			lotVerb({ lot, words: ['verify', '--by', APPROVER, '--note', 'rebased'] })

			const { result, written } = approveFacts(lot)

			return {
				observed: { exitCode: result.exitCode, written },
				expected: { exitCode: 0, written: true },
			}
		},
	},
	{
		name: 'T1: lot status names the reopen on its state line',
		run: function statusLine() {
			const lot = reopenableLot()
			writeReopen({ lot })

			const [first] = lotVerb({ lot, words: ['status'] }).output.split('\n')

			return {
				observed: first,
				expected:
					`${LOT_NAME} working since ${GIVEN_TIME}` +
					fillMessage({ template: REOPEN_STATUS_SUFFIX, values: { reason: REOPEN_REASON } }),
			}
		},
	},
	{
		name: 'T2: lot status --json reports the reopen',
		run: function statusReopenedJson() {
			const lot = reopenableLot()
			writeReopen({ lot })

			return {
				observed: statusJsonOf(lot).reopened,
				expected: {
					at: GIVEN_TIME,
					reason: REOPEN_REASON,
					number: LANDED_NUMBER,
					head: lot.head,
					round: 1,
				},
			}
		},
	},
	{
		name: 'T3: a ready lot reports no reopened key (passes on the base)',
		run: function statusReadyJson() {
			const lot = reopenableLot()

			return { observed: 'reopened' in statusJsonOf(lot), expected: false }
		},
	},
	{
		name: 'A7: the orchestrate line readiness refuses the approve line of a landed reopen with no review round, naming noReview',
		run: function readinessWithoutReview() {
			const lot = reopenedAndLanded({ withRound: false })
			const text = `cd ${lot.workspace.repository} && dialecte lot approve ${LOT_NAME} --by ${APPROVER}`

			const readiness = lineReadinessOf({ text, host: approvableHost(lot).host })

			return {
				observed: {
					state: readiness.state,
					verb: readiness.verb,
					named: readiness.reasons.includes(
						fillMessage({
							template: REOPEN_APPROVE_LINES.noReview,
							values: { lot: LOT_NAME, round: '1' },
						}),
					),
				},
				expected: { state: 'refused', verb: 'approve', named: true },
			}
		},
	},
	{
		name: 'N1: a ready lot with a failing CI record names the reopen station in its next line',
		run: function nextOnRedCi() {
			const lot = reopenableLot()
			recordFailingCi(lot)

			return {
				observed: statusNextOf(lot),
				expected: fillMessage({
					template: REOPEN_FIX_NEXT,
					values: { failing: 'shard 2', name: LOT_NAME },
				}),
			}
		},
	},
	{
		name: 'N2: the CI-red next line names the manual route: vitest on the failing files',
		run: function nextNamesManualRoute() {
			const lot = reopenableLot()
			recordFailingCi(lot)

			return {
				observed: statusNextOf(lot)?.includes(
					'fix shard 2 in a reopened station: dialecte lot station 0001-repo-x start test-writer --step <n> --reopen "<why>" (implementer for a production-only fix), then follow lot status; reproduce it by hand with vitest on the failing files',
				),
				expected: true,
			}
		},
	},
]

describe('the readers of a reopened lot', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$name', ({ run }) => {
		const { observed, expected } = run()

		expect(observed).toEqual(expected)
	})
})
