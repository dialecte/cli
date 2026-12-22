/**
 * `dialecte lot station <lot> end` where the key does not change what is written (RND-1 design 5.0): another key
 * field, an unknown run, a retry that gives another host field, several open starts are refused as before (exit 2,
 * nothing written); an end with no start is recorded alone, keeping exactly what it named. One column each for a step
 * station (S), a round station (R) and another station whose start carries `--attempt 2` (K).
 */
import { END_KINDS, OTHER_END_VERDICT } from '../../test/station-end-key.constants.ts'
import {
	callIn,
	endEventsOf,
	endKeyLot,
	endKeysOf,
	endWords,
	startRun,
} from '../../test/station-end-key.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { EndKind } from '../../test/station-end-key.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Case = { observed: unknown; expected: unknown }

type Row = { name: string; run: (kind: EndKind) => Case }

/** The words that name `kind`'s key field with `value`. */
function fieldWords(params: { kind: EndKind; value: number }): string[] {
	return [`--${params.kind.field}`, String(params.value)]
}

const ROWS: Row[] = [
	{
		name: 'E3: --run with another key field value -> exit 2, the start of another step, round or attempt, nothing written',
		run: function endNamingAnotherKey(kind) {
			const lot = endKeyLot()
			const run = startRun({ lot, kind })

			const ended = callIn({
				lot,
				words: endWords({ kind, tail: ['--run', run, ...fieldWords({ kind, value: kind.other })] }),
			})

			return {
				observed: {
					exitCode: ended.exitCode,
					namesRun: ended.output.includes(`--run ${run} is the start ${run} of another station`),
					ends: endKeysOf(lot).length,
				},
				expected: { exitCode: 2, namesRun: true, ends: 0 },
			}
		},
	},
	{
		name: 'E4: --run of a run that does not exist -> exit 2, names no start of the lot, nothing written',
		run: function endNamingNoRun(kind) {
			const lot = endKeyLot()
			startRun({ lot, kind })

			const ended = callIn({ lot, words: endWords({ kind, tail: ['--run', 'run-nobody'] }) })

			return {
				observed: {
					exitCode: ended.exitCode,
					namesRun: ended.output.includes('--run run-nobody names no start of the lot'),
					ends: endKeysOf(lot).length,
				},
				expected: { exitCode: 2, namesRun: true, ends: 0 },
			}
		},
	},
	{
		name: 'E5c: --run already ended, the retry gives another verdict -> exit 2, the run has the end already, one end kept',
		run: function retryWithAnotherVerdict(kind) {
			const lot = endKeyLot()
			const run = startRun({ lot, kind })
			callIn({ lot, words: endWords({ kind, tail: ['--run', run] }) })

			const retried = callIn({
				lot,
				words: endWords({ kind, verdict: OTHER_END_VERDICT, tail: ['--run', run] }),
			})

			return {
				observed: {
					exitCode: retried.exitCode,
					namesEnd: retried.output.includes(`the run ${run} has the end`),
					ends: endKeysOf(lot).length,
				},
				expected: { exitCode: 2, namesEnd: true, ends: 1 },
			}
		},
	},
	{
		name: 'E7: no --run, two open starts of the station -> exit 2, several starts open, nothing written',
		run: function endWithSeveralOpenStarts(kind) {
			const lot = endKeyLot()
			startRun({ lot, kind })
			startRun({ lot, kind })

			const ended = callIn({ lot, words: endWords({ kind }) })

			return {
				observed: {
					exitCode: ended.exitCode,
					namesCount: ended.output.includes('2 starts of'),
					ends: endKeysOf(lot).length,
				},
				expected: { exitCode: 2, namesCount: true, ends: 0 },
			}
		},
	},
	{
		name: 'E8: no --run, no open start -> recorded alone (started null, its own run), keeping exactly the key it named',
		run: function endRecordedAlone(kind) {
			const lot = endKeyLot()

			const ended = callIn({
				lot,
				words: endWords({ kind, tail: fieldWords({ kind, value: kind.value }) }),
			})
			const [end] = endEventsOf(lot)

			return {
				observed: {
					exitCode: ended.exitCode,
					ends: endKeysOf(lot),
					started: end?.started,
					ownRun: end?.run === end?.id,
				},
				expected: { exitCode: 0, ends: [kind.key], started: null, ownRun: true },
			}
		},
	},
]

describe.each(END_KINDS)(
	'lot station end refusals and the end recorded alone: station kind $label',
	{ timeout: STORE_CASE_TIMEOUT },
	(kind) => {
		it.each(ROWS)('$name', ({ run }) => {
			const { observed, expected } = run(kind)

			expect(observed).toEqual(expected)
		})
	},
)
