/**
 * `dialecte lot station <lot> end` refused for the run it names (RND-1 design 5.0; ERO-1): a run of another station,
 * an unknown run, and a run already ended with another verdict (exit 2, nothing more written). One column
 * each for a step station (S), a round station (R) and another station whose start carries `--attempt 2` (K).
 */
import { END_KINDS } from '../../test/station-end-key.constants.ts'
import { callIn, endKeyLot, endKeysOf, endWords, startRun } from '../../test/station-end-key.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { EndKind } from '../../test/station-end-key.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Case = { observed: unknown; expected: unknown }

type Row = { name: string; run: (kind: EndKind) => Case }

const ROWS: Row[] = [
	{
		name: 'E3: --run of a run of another station -> exit 2, names the start and its station, nothing written',
		run: function endNamingAnotherStationsRun(kind) {
			const lot = endKeyLot()
			const run = startRun({ lot, kind })

			const ended = callIn({
				lot,
				words: ['end', 'adjudicator', '--run', run, '--verdict', 'answered'],
			})

			return {
				observed: {
					exitCode: ended.exitCode,
					namesStation: ended.output.includes(
						`--run ${run} is the start ${run} of station ${kind.station}`,
					),
					ends: endKeysOf(lot).length,
				},
				expected: { exitCode: 2, namesStation: true, ends: 0 },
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
				words: endWords({ kind, verdict: kind.otherVerdict, tail: ['--run', run] }),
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
