/**
 * The word rules on the other routes of an end: the `--json` form of a refused end, a repeated `--event` of a stored
 * end whose word is outside its row, a retried reviewer end whose word is outside the row, and the end line a status
 * prints for each judging station.
 */
import {
	caseEventsOf,
	createStationLot,
	eventsOf,
	recordWalkUpTo,
	station,
} from '../../test/lot-station-workspace.ts'
import { judgingStation } from '../../test/runner-attestation.ts'
import { END_EVENT, END_KINDS } from '../../test/station-end-key.constants.ts'
import { appendEvents, endKeyLot, keyedRun, startRun } from '../../test/station-end-key.ts'
import {
	playMoves,
	setIdentityEffort,
	writeLotBrief,
} from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const REVIEWER_KIND = END_KINDS.find((kind) => kind.label === 'R')!

describe(
	'a word outside its row on the other routes of an end',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('end reviewer with back, in the --json form -> exit 2, the JSON error names the row, nothing written', () => {
			const lot = endKeyLot()
			const run = startRun({ lot, kind: REVIEWER_KIND })
			const count = eventsOf(lot).length

			const refused = station(lot, ['end', 'reviewer', '--run', run, '--verdict', 'back', '--json'])

			expect({
				exitCode: refused.exitCode,
				error: String((JSON.parse(refused.output) as { error?: unknown }).error).includes(
					'approve|fix-then-repass',
				),
				appended: eventsOf(lot).length - count,
			}).toEqual({ exitCode: 2, error: true, appended: 0 })
		})

		it('end reviewer --event again for a stored end with back -> exit 2 naming the row, not already, nothing written', () => {
			const lot = endKeyLot()
			appendEvents({
				lotFolder: lot.lotFolder,
				events: keyedRun({
					lot: lot.name,
					run: 'run-stored-1',
					station: 'reviewer',
					start: { round: 1 },
					end: { round: 1, verdict: 'back', hostEvent: END_EVENT },
				}),
			})
			const count = eventsOf(lot).length

			const refused = station(lot, [
				'end',
				'reviewer',
				'--run',
				'run-stored-1',
				'--verdict',
				'back',
				'--event',
				END_EVENT,
			])

			expect({
				exitCode: refused.exitCode,
				namesRow: refused.output.includes('approve|fix-then-repass'),
				appended: eventsOf(lot).length - count,
			}).toEqual({ exitCode: 2, namesRow: true, appended: 0 })
		})

		it('a reviewer run ended with approve, its --run retried with back -> exit 2 by the word rule, not the pairing, one end kept', () => {
			const lot = endKeyLot()
			const run = startRun({ lot, kind: REVIEWER_KIND })
			judgingStation({ lot, words: ['end', 'reviewer', '--verdict', 'approve', '--run', run] })

			const retried = judgingStation({
				lot,
				words: ['end', 'reviewer', '--verdict', 'back', '--run', run],
			})

			expect({
				exitCode: retried.exitCode,
				namesRow: retried.output.includes('approve|fix-then-repass'),
				namesPairing: retried.output.includes(`the run ${run} has the end`),
				ends: caseEventsOf(lot).filter((event) => event.kind === 'station.end').length,
			}).toEqual({ exitCode: 2, namesRow: true, namesPairing: false, ends: 1 })
		})
	},
)

describe(
	'the end line of lot status --json for a judging station',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		type StatusRow = { station: string; step?: number; words: string[]; ends: RegExp }

		const STATUS_ROWS: StatusRow[] = [
			{
				station: 'test-reviewer',
				step: 1,
				words: ['start', 'test-reviewer', '--step', '1'],
				ends: / --verdict <approve\|back>$/,
			},
			{
				station: 'independent-reviewer',
				words: ['start', 'independent-reviewer'],
				ends: / --verdict <approve\|fix-then-repass>$/,
			},
		]

		for (const row of STATUS_ROWS)
			it(`a ${row.station} start open -> next ends with its own words in a placeholder`, () => {
				const lot: StationLot = createStationLot({ repositoryIsWorktree: true })
				setIdentityEffort({ lot, level: 'medium' })
				writeLotBrief({ lot, stepCount: 1 })
				playMoves({ lot, moves: [{ snapshot: 1 }] })
				recordWalkUpTo({ lot, station: row.station, step: row.step })
				judgingStation({ lot, words: row.words })

				const status = runLot({ cwd: lot.cwd, argv: ['status', lot.name, '--json'] })

				expect((JSON.parse(status.output) as { next: string }).next).toMatch(row.ends)
			})
	},
)
