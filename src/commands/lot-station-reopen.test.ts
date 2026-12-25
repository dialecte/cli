/**
 * `dialecte lot station <lot> start test-writer|implementer --step <n> --reopen "<why>"` on a ready lot that landed
 * through its change request (RW-1 design 3.2, 3.3, 3.5, 4.2): it records the reopen transition and then the start, the
 * lot reads working, the walk serves the step anew; a retry writes no second transition; an approved head is taken out
 * of the queue first; a start of another station is written as today. Every case is red on the base by assertion, where
 * `--reopen` is a usage fault, but O9.
 */
import { recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { writeApproval, writeRound } from '../../test/reopen-lot-rounds.ts'
import { LANDED_NUMBER, REOPEN_REASON, VERB_NOW } from '../../test/reopen-lot.constants.ts'
import { reopenHost, reopenableLot, startIn, writeReopen } from '../../test/reopen-lot.ts'
import { OTHER_HEAD } from '../../test/reopen-station.constants.ts'
import {
	approvedQueuedHost,
	expectedTransitionOf,
	holdsLine,
	landingBytesOf,
	newTransitionsOf,
	recordsOf,
	reopenWords,
	startsOf,
	startRunOf,
	stateNameOf,
	walkOf,
} from '../../test/reopen-station.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { SHORT_SHA_LENGTH } from '../lib/gate-records/gate-records.constants.ts'
import { REOPEN_LINES } from '../lib/store/reopen-lot.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RecordingHost } from '../../test/land-lot.types.ts'
import type { ReadyLot } from '../../test/landed-status-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Case = { observed: unknown; expected: unknown }

type Row = { name: string; run: () => Case }

/** The values of the reopen lines of change request #7 landed at `head`. */
function valuesOf(head: string): Record<string, string> {
	return {
		lot: LOT_NAME,
		number: String(LANDED_NUMBER),
		head: head.slice(0, SHORT_SHA_LENGTH),
		round: '1',
	}
}

/** A reopening start of `station` on a fresh ready lot: the facts O1 and O2 compare. */
function reopenAt(station: string): Case {
	const lot = reopenableLot()
	const host = reopenHost({ head: lot.head })
	const before = recordsOf(lot)
	const landing = landingBytesOf(lot)

	const result = startIn({ lot, words: reopenWords({ station }), now: VERB_NOW, host: host.host })

	const after = recordsOf(lot)
	return {
		observed: {
			exitCode: result.exitCode,
			starts: startsOf(after.events),
			transitions: newTransitionsOf({ lot, count: before.transitions.length }),
			landing: landingBytesOf(lot),
			calls: host.calls,
		},
		expected: {
			exitCode: 0,
			starts: [{ station, step: 1, reopen: REOPEN_REASON }],
			transitions: [
				expectedTransitionOf({ lot, before: before.transitions.at(-1)!, station, round: 1 }),
			],
			landing,
			calls: [],
		},
	}
}

/** A reopening start of a fresh ready lot, its answer kept (a refusal is a fact the row compares). */
function startedReopenOf(): { lot: ReadyLot; started: number; run: string } {
	const lot = reopenableLot()
	const result = startIn({
		lot,
		words: reopenWords(),
		now: VERB_NOW,
		host: reopenHost({ head: lot.head }).host,
	})
	return { lot, started: result.exitCode, run: /--run (\S+)/.exec(result.output)?.[1] ?? 'no-run' }
}

const ROWS: Row[] = [
	{
		name: 'O1: ready, test-writer --step 1 --reopen -> exit 0, one start carrying reopen, one reopen transition (working, #7, landed head, round 1), landing.json kept, no host call',
		run: function reopenTestWriter() {
			return reopenAt('test-writer')
		},
	},
	{
		name: 'O2: ready, implementer --step 1 --reopen -> as O1, the station implementer',
		run: function reopenImplementer() {
			return reopenAt('implementer')
		},
	},
	{
		name: 'O3: O1 then end test-writer --step 1 -> the walk asks tdd-red, step 1',
		run: function walkAskedTddRedAfterEnd() {
			const { lot, started, run } = startedReopenOf()

			const ended = startIn({ lot, words: ['end', 'test-writer', '--run', run], now: VERB_NOW })

			const next = walkOf(lot)?.next
			return {
				observed: {
					started,
					ended: ended.exitCode,
					kind: next?.kind,
					check: next?.check,
					step: next?.step,
				},
				expected: { started: 0, ended: 0, kind: 'check', check: 'tdd-red', step: 1 },
			}
		},
	},
	{
		name: "O4: O1 -> the walk reads test-writer running with the start's run (what lot revised reads)",
		run: function walkRunningAfterStart() {
			const { lot, started } = startedReopenOf()

			const walk = walkOf(lot)

			return {
				observed: { started, kind: walk?.next.kind, station: walk?.next.station, run: walk?.run },
				expected: {
					started: 0,
					kind: 'running',
					station: 'test-writer',
					run: startRunOf(lot),
				},
			}
		},
	},
	{
		name: 'O5: O1, text -> the started line and the reopened line filled',
		run: function textAnswer() {
			const lot = reopenableLot()
			const host = reopenHost({ head: lot.head })

			const result = startIn({ lot, words: reopenWords(), now: VERB_NOW, host: host.host })

			const run = startRunOf(lot)
			return {
				observed: {
					exitCode: result.exitCode,
					// a literal: Rule L keeps STATION_LINES out of the expectations
					started: result.output.includes(
						`lot station: ${LOT_NAME} test-writer started, run ${run}`,
					),
					reopened: holdsLine({
						output: result.output,
						line: { template: REOPEN_LINES.reopened, values: valuesOf(lot.head) },
					}),
				},
				expected: { exitCode: 0, started: true, reopened: true },
			}
		},
	},
	{
		name: 'O6: O1, --json -> reopened { number 7, head, round 1 }',
		run: function jsonAnswer() {
			const lot = reopenableLot()
			const host = reopenHost({ head: lot.head })

			const result = startIn({
				lot,
				words: [...reopenWords(), '--json'],
				now: VERB_NOW,
				host: host.host,
			})

			return {
				observed: {
					exitCode: result.exitCode,
					reopened: (JSON.parse(result.output) as { reopened?: unknown }).reopened,
				},
				expected: {
					exitCode: 0,
					reopened: { number: LANDED_NUMBER, head: lot.head, round: 1 },
				},
			}
		},
	},
	{
		name: "O7: already reopened (the transition written, the landed head approved, the change request queued), O1's start again -> exit 0, no second transition, one start, the already line, no host call",
		run: function retryOfAReopen() {
			const lot = reopenableLot()
			writeReopen({ lot })
			const host = approvedQueuedHost({ lot })
			const before = recordsOf(lot)

			const result = startIn({ lot, words: reopenWords(), now: VERB_NOW, host: host.host })

			const after = recordsOf(lot)
			return {
				observed: {
					exitCode: result.exitCode,
					transitions: after.transitions.length,
					starts: startsOf(after.events).length,
					already: holdsLine({
						output: result.output,
						line: { template: REOPEN_LINES.already, values: valuesOf(lot.head) },
					}),
					calls: host.calls,
				},
				expected: {
					exitCode: 0,
					transitions: before.transitions.length,
					starts: 1,
					already: true,
					calls: [],
				},
			}
		},
	},
	{
		name: "O8: the landed head approved, change request #7 ready and queued, O1's start -> exit 0, the host drafts it back (read 7 then draft-back 7 queued ready, exactly), the dequeued line, the transition",
		run: function approvedHeadIsDequeued() {
			const lot = reopenableLot()
			writeApproval({ lot, head: lot.head })
			const host = reopenHost({ head: lot.head, draft: false, queued: true })
			const before = recordsOf(lot)

			const result = startIn({ lot, words: reopenWords(), now: VERB_NOW, host: host.host })

			return {
				observed: {
					exitCode: result.exitCode,
					calls: host.calls,
					dequeued: holdsLine({
						output: result.output,
						line: { template: REOPEN_LINES.dequeued, values: valuesOf(lot.head) },
					}),
					transitions: recordsOf(lot).transitions.length - before.transitions.length,
				},
				expected: {
					exitCode: 0,
					calls: [`read ${LANDED_NUMBER}`, `draft-back ${LANDED_NUMBER} queued ready`],
					dequeued: true,
					transitions: 1,
				},
			}
		},
	},
	{
		name: 'O9: ready, test-reviewer --step 1 (no --reopen) -> exit 0, a start, no transition, the lot reads ready',
		run: function otherStationWritesAStart() {
			const lot = reopenableLot()
			const before = recordsOf(lot)

			const result = startIn({
				lot,
				words: ['start', 'test-reviewer', '--step', '1'],
				now: VERB_NOW,
			})

			const after = recordsOf(lot)
			return {
				observed: {
					exitCode: result.exitCode,
					starts: startsOf(after.events),
					transitions: after.transitions.length,
					state: stateNameOf(lot),
				},
				expected: {
					exitCode: 0,
					starts: [{ station: 'test-reviewer', step: 1 }],
					transitions: before.transitions.length,
					state: 'ready',
				},
			}
		},
	},
	{
		name: "O10: round 1 snapshotted and approved, O1's start -> the reopen round is 2",
		run: function reopenRoundFollowsSnapshots() {
			const lot = reopenableLot()
			writeRound({ lot, round: 1, verdict: 'approve' })
			const host = reopenHost({ head: lot.head })

			const result = startIn({ lot, words: reopenWords(), now: VERB_NOW, host: host.host })

			return {
				observed: {
					exitCode: result.exitCode,
					round: recordsOf(lot).transitions.at(-1)?.reopened?.round,
				},
				expected: { exitCode: 0, round: 2 },
			}
		},
	},
	{
		name: "O11: the landed head approved, change request #7 closed on the host, O1's start -> exit 0, the transition, no draft call, the notQueued line (closed)",
		run: function closedChangeRequestIsLeft() {
			const lot = reopenableLot()
			writeApproval({ lot, head: lot.head })
			const host = reopenHost({ head: lot.head, state: 'closed' })
			const before = recordsOf(lot)

			const result = startIn({ lot, words: reopenWords(), now: VERB_NOW, host: host.host })

			return notQueuedCase({ lot, host, result, before, state: 'closed' })
		},
	},
	{
		name: "O12: the landed head approved, the host holds no change request, O1's start -> exit 0, the transition, no draft call, the notQueued line",
		run: function absentChangeRequestIsLeft() {
			const lot = reopenableLot()
			writeApproval({ lot, head: lot.head })
			const host = recordingHost()
			const before = recordsOf(lot)

			const result = startIn({ lot, words: reopenWords(), now: VERB_NOW, host: host.host })

			return notQueuedCase({ lot, host, result, before, state: undefined })
		},
	},
	{
		name: "O13: an approval recorded at another head than the landed one, change request #7 ready and queued, O1's start -> exit 0, the transition written, no host call (an approval is per head)",
		run: function approvalOfAnotherHead() {
			const lot = reopenableLot()
			writeApproval({ lot, head: OTHER_HEAD })
			const host = reopenHost({ head: lot.head, draft: false, queued: true })
			const before = recordsOf(lot)

			const result = startIn({ lot, words: reopenWords(), now: VERB_NOW, host: host.host })

			return {
				observed: {
					exitCode: result.exitCode,
					transitions: recordsOf(lot).transitions.length - before.transitions.length,
					calls: host.calls,
				},
				expected: { exitCode: 0, transitions: 1, calls: [] },
			}
		},
	},
]

/** The facts of O11 and O12: nothing was drafted, the reopen is written, and the line names the change request and its state when read. */
function notQueuedCase(params: {
	lot: ReadyLot
	host: RecordingHost
	result: { exitCode: number; output: string }
	before: ReturnType<typeof recordsOf>
	state: string | undefined
}): Case {
	const { lot, host, result, before, state } = params
	return {
		observed: {
			exitCode: result.exitCode,
			drafted: host.calls.filter((call) => call.startsWith('draft-back')),
			transitions: recordsOf(lot).transitions.length - before.transitions.length,
			notQueued: holdsLine({
				output: result.output,
				line: {
					template: REOPEN_LINES.notQueued,
					values: {
						number: String(LANDED_NUMBER),
						...(state !== undefined && { state }),
					},
				},
			}),
		},
		expected: { exitCode: 0, drafted: [], transitions: 1, notQueued: true },
	}
}

describe('dialecte lot station: --reopen on a ready lot', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$name', ({ run }) => {
		const { observed, expected } = run()

		expect(observed).toEqual(expected)
	})
})
