/**
 * `dialecte lot station <lot> end` writes its start's step, round and attempt (RND-1 design 3.1, 3.2, 5.0): an end that
 * names its run carries the key of that start on the event; a repeat of an end (the run again, `--event` again) is `already` with or
 * without the key, even after a first end written before this lot. One column each for a step station (S), a round
 * station (R) and another station whose start carries `--attempt 2` (K). The last row is the flow of a reopened lot whose reviewer end names no round.
 */
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { writeRound } from '../../test/reopen-lot-rounds.ts'
import { VERB_NOW } from '../../test/reopen-lot.constants.ts'
import { reopenHost, reopenableLot, startIn, writeReadyMark } from '../../test/reopen-lot.ts'
import { recordsOf, reopenWords } from '../../test/reopen-station.ts'
import { ATTESTED_SESSION } from '../../test/runner-attestation.constants.ts'
import {
	END_EVENT,
	END_KINDS,
	END_VERDICT,
	REOPEN_ROUND,
} from '../../test/station-end-key.constants.ts'
import {
	callIn,
	endEventsOf,
	endKeysOf,
	endKeyLot,
	endWords,
	keyOf,
	startRun,
	startRunIn,
	writeFromFile,
	writeLegacyEnd,
} from '../../test/station-end-key.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { REOPEN_APPROVE_LINES } from '../lib/store/reopen-lot.constants.ts'
import { runLotReview } from './lot-review.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { EndKind } from '../../test/station-end-key.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const ROUND = String(REOPEN_ROUND)

type Case = { observed: unknown; expected: unknown }

type Row = { name: string; run: (kind: EndKind) => Case }

const ROWS: Row[] = [
	{
		name: "E1: --run with no key field -> the end is written with its start's key",
		run: function endNamingRunOnly(kind) {
			const lot = endKeyLot()
			const run = startRun({ lot, kind })

			const ended = callIn({ lot, words: endWords({ kind, tail: ['--run', run] }) })

			return {
				observed: { exitCode: ended.exitCode, keys: endKeysOf(lot) },
				expected: { exitCode: 0, keys: [kind.key] },
			}
		},
	},
	{
		name: 'E5: --run already ended, the retry without the key -> already, one end',
		run: function retryWithoutKey(kind) {
			const lot = endKeyLot()
			const run = startRun({ lot, kind })
			const words = endWords({ kind, tail: ['--run', run] })

			const answers = [callIn({ lot, words }), callIn({ lot, words })]

			return {
				observed: {
					recorded: answers.map((answer) => answer.recorded),
					ends: endKeysOf(lot).length,
				},
				expected: { recorded: ['new', 'already'], ends: 1 },
			}
		},
	},
	{
		name: 'E5b: a first end written before this lot (no key), the retry without the key -> already, one end',
		run: function legacyEndRetryWithoutKey(kind) {
			const lot = endKeyLot()
			const run = startRun({ lot, kind })
			writeLegacyEnd({ lot, kind, run })

			const retried = callIn({ lot, words: endWords({ kind, tail: ['--run', run] }), hand: true })

			return {
				observed: { recorded: retried.recorded, ends: endKeysOf(lot).length },
				expected: { recorded: 'already', ends: 1 },
			}
		},
	},
	{
		name: 'E5d: an --event end of a paired run, the same call again -> already, one event',
		run: function eventRepeat(kind) {
			const lot = endKeyLot()
			const run = startRun({ lot, kind })
			const words = endWords({ kind, tail: ['--run', run, '--event', END_EVENT] })

			const answers = [callIn({ lot, words }), callIn({ lot, words })]

			return {
				observed: {
					recorded: answers.map((answer) => answer.recorded),
					ends: endKeysOf(lot).length,
				},
				expected: { recorded: ['new', 'already'], ends: 1 },
			}
		},
	},
	{
		name: 'E5f: a start with no attempt, its end, a retry -> already, one end, no attempt written (no undefined key)',
		run: function startWithoutAttempt(kind) {
			const lot = endKeyLot()
			const run = startRun({ lot, kind, words: kind.bareStartWords })
			const words = endWords({ kind, tail: ['--run', run] })

			const answers = [callIn({ lot, words }), callIn({ lot, words })]

			return {
				observed: {
					recorded: answers.map((answer) => answer.recorded),
					ends: endKeysOf(lot).length,
					attemptWritten: endEventsOf(lot).some((event) => 'attempt' in event),
				},
				expected: { recorded: ['new', 'already'], ends: 1, attemptWritten: false },
			}
		},
	},
	{
		name: 'E10: --from file (phase end) with a run and no key -> written with its start key, as E1',
		run: function endFromFile(kind) {
			const lot = endKeyLot()
			const run = startRun({ lot, kind })
			const file = writeFromFile({
				lot,
				fields: {
					phase: 'end',
					station: kind.station,
					run,
					verdict: END_VERDICT,
					session: ATTESTED_SESSION,
				},
			})

			const ended = callIn({ lot, words: ['--from', file] })

			return {
				observed: { exitCode: ended.exitCode, keys: endKeysOf(lot) },
				expected: { exitCode: 0, keys: [kind.key] },
			}
		},
	},
]

describe.each(END_KINDS)(
	'lot station end writes its start key: station kind $label',
	{ timeout: STORE_CASE_TIMEOUT },
	(kind) => {
		it.each(ROWS)('$name', ({ run }) => {
			const { observed, expected } = run(kind)

			expect(observed).toEqual(expected)
		})
	},
)

describe('a reviewer end with no --round after a reopen', () => {
	it(`X2: reopen, snapshot, reviewer start --round ${ROUND}, end --run --verdict approve, lot review -> the end holds round ${ROUND}, no noReview`, () => {
		const lot = reopenableLot()
		const { host } = reopenHost({ head: lot.head, draft: false, approvable: true })
		for (const round of [1, 2]) writeRound({ lot, round })
		const reopened = startIn({ lot, words: [...reopenWords(), '--json'], now: VERB_NOW, host })
		const reopenRun = (JSON.parse(reopened.output) as { run: string }).run
		startIn({ lot, words: ['end', 'test-writer', '--run', reopenRun], now: VERB_NOW })
		writeRound({ lot, round: REOPEN_ROUND })
		writeReadyMark({ lot })
		const run = startRunIn({ lot, words: ['start', 'reviewer', '--round', ROUND] })

		const ended = startIn({
			lot,
			words: ['end', 'reviewer', '--run', run, '--verdict', END_VERDICT],
			now: VERB_NOW,
		})
		const review = runLotReview({
			cwd: lot.workspace.repository,
			argv: [LOT_NAME, '--no-open'],
			now: VERB_NOW,
			host,
		})

		expect({
			exitCode: ended.exitCode,
			ends: recordsOf(lot)
				.events.filter((event) => event.kind === 'station.end')
				.map(keyOf),
			noReview: review.output.includes(
				fillMessage({
					template: REOPEN_APPROVE_LINES.noReview,
					values: { lot: LOT_NAME, round: ROUND },
				}),
			),
		}).toEqual({ exitCode: 0, ends: [{ step: 1 }, { round: REOPEN_ROUND }], noReview: false })
	})
})
