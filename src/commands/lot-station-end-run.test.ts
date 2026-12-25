/**
 * `dialecte lot station <lot> end` names its run (ERO-1 design 4, step 1): an end with no `--run`, or one that names a
 * step, round or attempt, is refused with nothing written; a run of another station or one that is no start of the lot
 * is refused; an end of a run is written with its start's key and no `started`; a repeat is `already`, another verdict
 * refused. Rows R1, R2, R5-R9 run over the station kinds of the shape matrix (a step station, a round station, an
 * attempt station); R3, R4, R10-R13 are one lot each.
 */
import { appendFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

import { recordWalkUpTo, workplaceOf } from '../../test/lot-station-workspace.ts'
import { eventOf } from '../../test/report-events.ts'
import { END_KINDS } from '../../test/station-end-key.constants.ts'
import {
	callIn,
	endEventsOf,
	endKeyLot,
	endKeysOf,
	endWords,
	keyOf,
	startRun,
	writeFromFile,
} from '../../test/station-end-key.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { EndKind } from '../../test/station-end-key.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Case = { observed: unknown; expected: unknown }

type Row = { name: string; run: (kind: EndKind) => Case }

/** The line an end with no `--run` is refused with. */
const END_RUN_LINE = 'run: an end names its run: --run <run>'

/** The words that name `kind`'s key field with its own value. */
function keyFieldWords(params: { kind: EndKind }): string[] {
	return [`--${params.kind.field}`, String(params.kind.value)]
}

/** The ends the lot's events file holds, none when no event was ever written to it. */
function endsWritten(lot: StationLot): number {
	return existsSync(lot.eventsFile) ? endEventsOf(lot).length : 0
}

const ROWS: Row[] = [
	{
		name: 'R1: one start open, an end with no --run -> exit 2, the --run <run> field line, nothing written, the start still open',
		run: function endWithoutRun(kind) {
			const lot = endKeyLot()
			startRun({ lot, kind })

			const ended = callIn({ lot, words: endWords({ kind }) })

			return {
				observed: {
					exitCode: ended.exitCode,
					namesRun: ended.output.includes(END_RUN_LINE),
					ends: endKeysOf(lot).length,
				},
				expected: { exitCode: 2, namesRun: true, ends: 0 },
			}
		},
	},
	{
		name: 'R2: the same end as a --from file with no run -> the same refusal',
		run: function endFromFileWithoutRun(kind) {
			const lot = endKeyLot()
			startRun({ lot, kind })
			const file = writeFromFile({
				lot,
				fields: { phase: 'end', station: kind.station, verdict: 'approve' },
			})

			const ended = callIn({ lot, words: ['--from', file] })

			return {
				observed: {
					exitCode: ended.exitCode,
					namesRun: ended.output.includes(END_RUN_LINE),
					ends: endKeysOf(lot).length,
				},
				expected: { exitCode: 2, namesRun: true, ends: 0 },
			}
		},
	},
	{
		name: 'R5: --run with its own key field named -> exit 2, a start field is not an end field, nothing written',
		run: function endNamingItsKey(kind) {
			const lot = endKeyLot()
			const run = startRun({ lot, kind })

			const ended = callIn({
				lot,
				words: endWords({ kind, tail: ['--run', run, ...keyFieldWords({ kind })] }),
			})

			return {
				observed: {
					exitCode: ended.exitCode,
					namesStartField: ended.output.includes(`${kind.field}: a start field, not an end's`),
					ends: endKeysOf(lot).length,
				},
				expected: { exitCode: 2, namesStartField: true, ends: 0 },
			}
		},
	},
	{
		name: 'R5: --run with its own key field and another start field named -> exit 2, both fields named as start fields, nothing written',
		run: function endNamingTwoStartFields(kind) {
			const lot = endKeyLot()
			const run = startRun({ lot, kind })

			const ended = callIn({
				lot,
				words: endWords({ kind, tail: ['--run', run, '--step', '1', '--round', '1'] }),
			})

			return {
				observed: {
					exitCode: ended.exitCode,
					namesStep: ended.output.includes("step: a start field, not an end's"),
					namesRound: ended.output.includes("round: a start field, not an end's"),
					ends: endKeysOf(lot).length,
				},
				expected: { exitCode: 2, namesStep: true, namesRound: true, ends: 0 },
			}
		},
	},
	{
		name: 'R6: --run of the start -> written with its start key, its station and no started field',
		run: function endNamingRun(kind) {
			const lot = endKeyLot()
			const run = startRun({ lot, kind })

			const ended = callIn({ lot, words: endWords({ kind, tail: ['--run', run] }) })
			const [end] = endEventsOf(lot)

			return {
				observed: {
					exitCode: ended.exitCode,
					key: end === undefined ? undefined : keyOf(end),
					station: end?.station,
					run: end?.run,
					hasStarted: end !== undefined && 'started' in end,
				},
				expected: {
					exitCode: 0,
					key: kind.key,
					station: kind.station,
					run,
					hasStarted: false,
				},
			}
		},
	},
	{
		name: 'R7: --run of an id that is no start of the lot -> exit 2, names no start of the lot, nothing written',
		run: function endNamingNoStart(kind) {
			const lot = endKeyLot()
			startRun({ lot, kind })

			const ended = callIn({ lot, words: endWords({ kind, tail: ['--run', 'nope'] }) })

			return {
				observed: {
					exitCode: ended.exitCode,
					namesRun: ended.output.includes(`--run nope names no start of the lot ${lot.name}`),
					ends: endKeysOf(lot).length,
				},
				expected: { exitCode: 2, namesRun: true, ends: 0 },
			}
		},
	},
	{
		name: 'R8: R6 recorded, the same end again -> already, one end kept',
		run: function endRepeated(kind) {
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
		name: 'R9: R6 recorded, the same run ended with another verdict -> refused with the end it has already, one end kept',
		run: function endRepeatedWithAnotherVerdict(kind) {
			const lot = endKeyLot()
			const run = startRun({ lot, kind })
			callIn({ lot, words: endWords({ kind, tail: ['--run', run] }) })

			const again = callIn({
				lot,
				words: endWords({ kind, tail: ['--run', run], verdict: kind.otherVerdict }),
			})

			return {
				observed: {
					exitCode: again.exitCode,
					namesEnd: again.output.includes(`the run ${run} has the end`),
					ends: endKeysOf(lot).length,
				},
				expected: { exitCode: 2, namesEnd: true, ends: 1 },
			}
		},
	},
]

describe.each(END_KINDS)(
	'lot station end names its run: station kind $label',
	{ timeout: STORE_CASE_TIMEOUT },
	(kind) => {
		it.each(ROWS)('$name', ({ run }) => {
			const { observed, expected } = run(kind)

			expect(observed).toEqual(expected)
		})
	},
)

describe(
	'lot station end: stations with no start of their own',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('R3: no adjudicator start in the lot, end adjudicator --verdict answered -> exit 2, the --run field line, nothing written', () => {
			const lot = endKeyLot()

			const ended = callIn({ lot, words: ['end', 'adjudicator', '--verdict', 'answered'] })

			expect({
				exitCode: ended.exitCode,
				namesRun: ended.output.includes(END_RUN_LINE),
				ends: endsWritten(lot),
			}).toEqual({ exitCode: 2, namesRun: true, ends: 0 })
		})

		it.each([
			{ words: ['end', 'independent-reviewer', '--verdict', 'approve'] },
			{ words: ['end', 'other'] },
		])(
			'R4: no start of the station, $words -> exit 2, the --run field line, nothing written',
			({ words }) => {
				const lot = endKeyLot()

				const ended = callIn({ lot, words })

				expect({
					exitCode: ended.exitCode,
					namesRun: ended.output.includes(END_RUN_LINE),
					ends: endsWritten(lot),
				}).toEqual({ exitCode: 2, namesRun: true, ends: 0 })
			},
		)

		it("R10: a reviewer run open, end adjudicator --run <the reviewer's run> --verdict answered -> exit 2 naming the station, nothing written, the reviewer run stays open", () => {
			const lot = endKeyLot()
			const reviewer = END_KINDS.find((kind) => kind.station === 'reviewer')
			if (reviewer === undefined) throw new Error('the matrix has a reviewer column')
			const run = startRun({ lot, kind: reviewer })

			const ended = callIn({
				lot,
				words: ['end', 'adjudicator', '--run', run, '--verdict', 'answered'],
			})

			expect({
				exitCode: ended.exitCode,
				namesStation: ended.output.includes(`--run ${run} is the start ${run} of station reviewer`),
				ends: endsWritten(lot),
			}).toEqual({ exitCode: 2, namesStation: true, ends: 0 })
		})

		it("R11: a test-writer run open, end implementer --run <the writer's run> -> exit 2 naming the station, nothing written", () => {
			const lot = endKeyLot()
			recordWalkUpTo({ lot, station: 'test-writer', step: 1 })
			const started = callIn({ lot, words: ['start', 'test-writer', '--step', '1'] })
			if (started.run === undefined) throw new Error(`the start was refused: ${started.output}`)

			const ended = callIn({
				lot,
				words: ['end', 'implementer', '--run', started.run],
				hand: true,
			})

			expect({
				exitCode: ended.exitCode,
				namesStation: ended.output.includes(
					`--run ${started.run} is the start ${started.run} of station test-writer`,
				),
				ends: endsWritten(lot),
			}).toEqual({ exitCode: 2, namesStation: true, ends: 0 })
		})
	},
)

describe('lot status over a legacy end recorded alone', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a legacy reviewer end recorded with no start (an events file as before this lot) -> lot status reads it, no refusal', () => {
		const lot = endKeyLot()
		const reviewer = END_KINDS.find((kind) => kind.station === 'reviewer')
		if (reviewer === undefined) throw new Error('the matrix has a reviewer column')
		recordWalkUpTo({ lot, station: 'reviewer', round: 1 })
		appendFileSync(
			join(lot.lotFolder, STORE_FILES.events),
			`${JSON.stringify(
				eventOf({
					id: 'ev-legacy-alone',
					at: new Date().toISOString(),
					kind: 'station.end',
					lot: lot.name,
					run: 'ev-legacy-alone',
					station: 'reviewer',
					round: 1,
					verdict: 'approve',
					started: null,
				}),
			)}\n`,
		)

		const status = runLot({ cwd: workplaceOf({ lot }), argv: ['status', lot.name, '--json'] })

		const { position, next } = JSON.parse(status.output) as {
			position: { station: string | null; round: number | null }
			next: string
		}
		expect({ exitCode: status.exitCode, station: position.station, next }).toEqual({
			exitCode: 0,
			station: null,
			next: 'dialecte gate --full',
		})
	})
})
