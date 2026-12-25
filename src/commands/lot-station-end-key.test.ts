/**
 * `dialecte lot station <lot> end` writes its start's step, round and attempt (RND-1 design 3.1, 3.2, 5.0): an end that
 * names its run, or finds the one open start of its station, carries the key of that start on the event, whatever it
 * named; a repeat of an end (the run again, `--event` again, the same call with no start left) is `already` with or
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

/** The words that name `kind`'s key field with `value`. */
function fieldWords(params: { kind: EndKind; value?: number }): string[] {
	return [`--${params.kind.field}`, String(params.value ?? params.kind.value)]
}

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
		name: 'E2: --run with the same key field -> the same end as E1',
		run: function endNamingRunAndKey(kind) {
			const lot = endKeyLot()
			const run = startRun({ lot, kind })

			const ended = callIn({
				lot,
				words: endWords({ kind, tail: ['--run', run, ...fieldWords({ kind })] }),
			})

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
		name: "E5d': an --event end of a paired run, the repeat names the key -> already, one event",
		run: function eventRepeatNamingKey(kind) {
			const lot = endKeyLot()
			const run = startRun({ lot, kind })
			const first = endWords({ kind, tail: ['--run', run, '--event', END_EVENT] })
			const again = [...first, ...fieldWords({ kind })]

			const answers = [callIn({ lot, words: first }), callIn({ lot, words: again })]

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
		name: 'E5e: a first end written before this lot, the retry names the key -> already, one end',
		run: function legacyEndRetryNamingKey(kind) {
			const lot = endKeyLot()
			const run = startRun({ lot, kind })
			writeLegacyEnd({ lot, kind, run })

			const retried = callIn({
				lot,
				words: endWords({ kind, tail: ['--run', run, ...fieldWords({ kind })] }),
				hand: true,
			})

			return {
				observed: { recorded: retried.recorded, ends: endKeysOf(lot).length },
				expected: { recorded: 'already', ends: 1 },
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
		name: "E6: no --run, one open start of the station -> written with that start's run and key",
		run: function endOfTheOpenStart(kind) {
			const lot = endKeyLot()
			const run = startRun({ lot, kind })

			const ended = callIn({ lot, words: endWords({ kind }) })

			return {
				observed: {
					exitCode: ended.exitCode,
					runs: endEventsOf(lot).map((event) => event.run),
					keys: endKeysOf(lot),
				},
				expected: { exitCode: 0, runs: [run], keys: [kind.key] },
			}
		},
	},
	{
		name: 'E6b: E6, then the same call again -> already, one end',
		run: function retryWithNoStartLeft(kind) {
			const lot = endKeyLot()
			startRun({ lot, kind })
			const words = endWords({ kind })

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
		name: 'E6c: an end alone, another alone with --step 2, the first again -> already: the last end that agrees strictly',
		run: function aloneRetryStaysStrict(kind) {
			const lot = endKeyLot()
			const endOne = endWords({ kind })
			const endTwo = endWords({ kind, tail: ['--step', '2'] })

			const answers = [
				callIn({ lot, words: endOne, hand: true }),
				callIn({ lot, words: endTwo, hand: true }),
				callIn({ lot, words: endOne, hand: true }),
			]

			return {
				observed: {
					recorded: answers.map((answer) => answer.recorded),
					ends: endKeysOf(lot).length,
				},
				expected: { recorded: ['new', 'new', 'already'], ends: 2 },
			}
		},
	},
	{
		name: 'E6d: a paired end written before this lot (with its verdict), a retry with no --run naming the key -> already',
		run: function legacyEndRetryByKey(kind) {
			const lot = endKeyLot()
			const run = startRun({ lot, kind })
			writeLegacyEnd({ lot, kind, run })

			const retried = callIn({
				lot,
				words: endWords({ kind, tail: fieldWords({ kind }) }),
				hand: true,
			})

			return {
				observed: { recorded: retried.recorded, ends: endKeysOf(lot).length },
				expected: { recorded: 'already', ends: 1 },
			}
		},
	},
	{
		name: "E9: no --run, the open start's key given -> written with its run and the key",
		run: function endGivingTheKey(kind) {
			const lot = endKeyLot()
			const run = startRun({ lot, kind })

			const ended = callIn({ lot, words: endWords({ kind, tail: fieldWords({ kind }) }) })

			return {
				observed: {
					exitCode: ended.exitCode,
					runs: endEventsOf(lot).map((event) => event.run),
					keys: endKeysOf(lot),
				},
				expected: { exitCode: 0, runs: [run], keys: [kind.key] },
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
		startIn({ lot, words: reopenWords(), now: VERB_NOW, host })
		startIn({ lot, words: ['end', 'test-writer', '--step', '1'], now: VERB_NOW })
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
