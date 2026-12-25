/**
 * `lot station start` and the review rounds: `--round` required for reviewer, fixer (but the
 * independent review's fixer) and adjudicator; a reviewer only on the highest snapshot round and once per completed
 * run; a `failed` or `limit` reviewer starts again; the adjudicator only after the last fixer's disagreement; past the
 * cap without a go-ahead row, refused; `lot station end` is never refused. Every refusal is exit 2 with nothing
 * appended to `events.jsonl`. The verbs run from the lot's worktree (the identity names the scratch repository), at
 * clocks of the test day after the story written by hand.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { appendLotEvents, stationAt } from '../../test/lot-report-workspace.ts'
import { createStationLot, eventsOf, recordWalkUpTo } from '../../test/lot-station-workspace.ts'
import { timeOf } from '../../test/report-events.ts'
import { DECISION_DAY } from '../../test/station-records-workspace.constants.ts'
import {
	playMoves,
	setIdentityEffort,
	stationMove,
	timeAtSecond,
	writeLotBrief,
} from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { appendDecision } from '../lib/review-rounds/decisions-file.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { Move } from '../../test/station-records-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A working lot of effort medium (cap 2) whose story is `moves`, with go-ahead rows for `goAheads`. */
function lotWith(params: { moves: Move[]; goAheads?: number[] }): StationLot {
	const lot = createStationLot({ repositoryIsWorktree: true })
	setIdentityEffort({ lot, level: 'medium' })
	writeLotBrief({ lot, stepCount: 1 })
	playMoves({ lot, moves: params.moves })
	for (const round of params.goAheads ?? []) addGoAhead({ lot, round })
	return lot
}

/** A go-ahead row of `round` in the lot's `decisions.md`, signed by a person. */
function addGoAhead(params: { lot: StationLot; round: number }): void {
	appendDecision({
		path: join(params.lot.lotFolder, 'decisions.md'),
		title: params.lot.name,
		decision: `round ${params.round} beyond the cap of 2: one more round`,
		by: 'person-a',
		when: DECISION_DAY,
	})
}

/** The bytes of the lot's `events.jsonl` ('' when it does not exist). */
function eventBytes(lot: StationLot): string {
	return existsSync(lot.eventsFile) ? readFileSync(lot.eventsFile, 'utf8') : ''
}

/** The ISO time the station run of the move at `index` ended (each move takes two seconds, the first at second 1). */
function endOfMove(index: number): string {
	return timeAtSecond(2 + 2 * index)
}

/** What one call did: its exit, its output, and the station, round and kind of each event it appended. */
type Call = {
	exitCode: number
	output: string
	appended: { kind: string; station: unknown; round: unknown }[]
	eventsUnchanged: boolean
}

/** `lot station <lot> <words>` at `clock` of the test day (after every story), and what it appended; `hand` for an end recorded alone, or a retry matched against a stored end with no session. */
function callAt(params: { lot: StationLot; words: string[]; clock: string; hand?: boolean }): Call {
	const before = eventBytes(params.lot)
	const count = eventsOf(params.lot).length
	const result = stationAt(params)
	return {
		exitCode: result.exitCode,
		output: result.output,
		appended: eventsOf(params.lot)
			.slice(count)
			.map((event) => {
				const fields = event as unknown as Record<string, unknown>
				return { kind: event.kind, station: fields.station, round: fields.round }
			}),
		eventsUnchanged: eventBytes(params.lot) === before,
	}
}

/** A refusal as a case compares it: exit 2, its whole output, nothing appended. */
function refusal(output: string | ReturnType<typeof expect.stringMatching>): Partial<Call> {
	return { exitCode: 2, output, appended: [], eventsUnchanged: true }
}

/** The exit and appended events of an accepted call. */
function acceptedOf(call: Call): Pick<Call, 'exitCode' | 'appended'> {
	return { exitCode: call.exitCode, appended: call.appended }
}

/** The refusal of a call, the fields a refusal compares. */
function refusalOf(call: Call): Partial<Call> {
	return {
		exitCode: call.exitCode,
		output: call.output,
		appended: call.appended,
		eventsUnchanged: call.eventsUnchanged,
	}
}

/** The beyond-cap line of `lot station` for round 3 at the cap of 2; `<lot>` is the lot's name or its folder. */
function beyondCapLines(lot: StationLot): string[] {
	return [lot.name, lot.lotFolder].map(
		(named) =>
			`lot station: round 3 is beyond the cap of 2 (effort medium): a further round needs lot snapshot ${named} --round 3 --beyond-cap --by <person> --reason <text>, from the main checkout`,
	)
}

const REVIEW_1_FIX: Move = { station: 'reviewer', round: 1, verdict: 'fix-then-repass' }
const FIXER_1_DISAGREED: Move = { station: 'fixer', round: 1, verdict: 'disagreed' }
const SNAPSHOTS_1_3: Move[] = [{ snapshot: 1 }, { snapshot: 2 }, { snapshot: 3 }]

describe('lot station start: --round is required', { timeout: STORE_CASE_TIMEOUT }, () => {
	for (const name of ['reviewer', 'fixer', 'adjudicator'])
		it(`start ${name} without --round -> exit 2, the required line, nothing appended`, () => {
			const lot = lotWith({ moves: [{ snapshot: 1 }, REVIEW_1_FIX, FIXER_1_DISAGREED] })

			expect(refusalOf(callAt({ lot, words: ['start', name], clock: '10:30' }))).toEqual(
				refusal(`lot station: --round <n> is required for ${name}`),
			)
		})

	it('start fixer without --round: refused before the independent review, accepted once the independent review asks a fix', () => {
		const lot = lotWith({ moves: [{ snapshot: 1 }, { snapshot: 2 }] })
		recordWalkUpTo({ lot, station: 'independent-reviewer' })

		const before = callAt({ lot, words: ['start', 'fixer'], clock: '10:30' })
		appendLotEvents({
			lot,
			events: stationMove({
				lot,
				station: 'independent-reviewer',
				verdict: 'fix-then-repass',
				start: 1_900,
				end: 1_901,
			}),
		})
		const after = callAt({ lot, words: ['start', 'fixer'], clock: '10:40' })

		expect({ before: refusalOf(before), after: acceptedOf(after) }).toEqual({
			before: refusal('lot station: --round <n> is required for fixer'),
			after: {
				exitCode: 0,
				appended: [{ kind: 'station.start', station: 'fixer', round: undefined }],
			},
		})
	})
})

describe('lot station start reviewer --round <n>', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a round below the highest snapshot round -> exit 2, not the current round, nothing appended', () => {
		const lot = lotWith({ moves: [{ snapshot: 1 }, { snapshot: 2 }] })

		expect(
			refusalOf(callAt({ lot, words: ['start', 'reviewer', '--round', '1'], clock: '10:30' })),
		).toEqual(refusal('lot station: round 1 is not the current round (highest snapshot round 2)'))
	})

	it('the current round after a completed reviewer run of it -> exit 2, run already with its end time, nothing appended', () => {
		const lot = lotWith({ moves: [{ snapshot: 1 }, REVIEW_1_FIX] })

		expect(
			refusalOf(callAt({ lot, words: ['start', 'reviewer', '--round', '1'], clock: '10:30' })),
		).toEqual(
			refusal(`lot station: round 1 was run already (reviewer completed at ${endOfMove(1)})`),
		)
	})

	it('the current round accepted on the highest snapshot, ended fix-then-repass, then started again -> the second start refused as run already', () => {
		const lot = lotWith({ moves: [{ snapshot: 1 }] })
		recordWalkUpTo({ lot, station: 'reviewer', round: 1 })

		const first = callAt({ lot, words: ['start', 'reviewer', '--round', '1'], clock: '10:30' })
		callAt({
			lot,
			words: ['end', 'reviewer', '--round', '1', '--verdict', 'fix-then-repass'],
			clock: '10:31',
		})
		const again = callAt({ lot, words: ['start', 'reviewer', '--round', '1'], clock: '10:32' })

		expect({ first: acceptedOf(first), again: refusalOf(again) }).toEqual({
			first: { exitCode: 0, appended: [{ kind: 'station.start', station: 'reviewer', round: 1 }] },
			again: refusal(
				`lot station: round 1 was run already (reviewer completed at ${timeOf('10:31')})`,
			),
		})
	})

	for (const verdict of ['failed', 'limit'])
		it(`a reviewer of the current round ended ${verdict} -> started again (accepted); once it completes, a third start is refused`, () => {
			const lot = lotWith({ moves: [{ snapshot: 1 }, { station: 'reviewer', round: 1, verdict }] })
			recordWalkUpTo({ lot, station: 'reviewer', round: 1 })

			const restart = callAt({ lot, words: ['start', 'reviewer', '--round', '1'], clock: '10:30' })
			callAt({
				lot,
				words: ['end', 'reviewer', '--round', '1', '--verdict', 'approve'],
				clock: '10:31',
			})
			const third = callAt({ lot, words: ['start', 'reviewer', '--round', '1'], clock: '10:32' })

			expect({ restart: acceptedOf(restart), third: refusalOf(third) }).toEqual({
				restart: {
					exitCode: 0,
					appended: [{ kind: 'station.start', station: 'reviewer', round: 1 }],
				},
				third: refusal(
					`lot station: round 1 was run already (reviewer completed at ${timeOf('10:31')})`,
				),
			})
		})

	it('a round past the cap: refused without a go-ahead row (nothing appended), accepted once a person wrote it', () => {
		const lot = lotWith({ moves: SNAPSHOTS_1_3 })
		recordWalkUpTo({ lot, station: 'reviewer', round: 3 })

		const refused = callAt({ lot, words: ['start', 'reviewer', '--round', '3'], clock: '10:30' })
		addGoAhead({ lot, round: 3 })
		const accepted = callAt({ lot, words: ['start', 'reviewer', '--round', '3'], clock: '10:31' })

		expect(refused).toEqual({
			exitCode: 2,
			output: expect.any(String),
			appended: [],
			eventsUnchanged: true,
		})
		expect(refused.output).toBeOneOf(beyondCapLines(lot))
		expect(acceptedOf(accepted)).toEqual({
			exitCode: 0,
			appended: [{ kind: 'station.start', station: 'reviewer', round: 3 }],
		})
	})
})

describe(
	'lot station start fixer and adjudicator --round <n>',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('a fixer of a round no reviewer ran -> exit 2, nothing appended', () => {
			const lot = lotWith({ moves: [{ snapshot: 1 }] })

			expect(
				refusalOf(callAt({ lot, words: ['start', 'fixer', '--round', '1'], clock: '10:30' })),
			).toEqual(refusal(expect.stringMatching(/^lot station: \S/)))
		})

		it('a fixer accepted after the completed reviewer of its round, ended fixed, then started again -> refused as run already', () => {
			const lot = lotWith({ moves: [{ snapshot: 1 }, REVIEW_1_FIX] })
			recordWalkUpTo({ lot, station: 'fixer', round: 1 })

			const first = callAt({ lot, words: ['start', 'fixer', '--round', '1'], clock: '10:30' })
			callAt({ lot, words: ['end', 'fixer', '--round', '1', '--verdict', 'fixed'], clock: '10:31' })
			const again = callAt({ lot, words: ['start', 'fixer', '--round', '1'], clock: '10:32' })

			expect({ first: acceptedOf(first), again: refusalOf(again) }).toEqual({
				first: { exitCode: 0, appended: [{ kind: 'station.start', station: 'fixer', round: 1 }] },
				again: refusal(
					`lot station: round 1 was run already (fixer completed at ${timeOf('10:31')})`,
				),
			})
		})

		it('an adjudicator after a fixer end fixed (no disagreement) -> exit 2, needs the disagreement, nothing appended', () => {
			const lot = lotWith({
				moves: [{ snapshot: 1 }, REVIEW_1_FIX, { station: 'fixer', round: 1, verdict: 'fixed' }],
			})

			expect(
				refusalOf(callAt({ lot, words: ['start', 'adjudicator', '--round', '1'], clock: '10:30' })),
			).toEqual(
				refusal("lot station: adjudicator for round 1 needs the fixer's disagreement in round 1"),
			)
		})

		it('an adjudicator accepted after the disagreement, ended, then started again -> refused as run already', () => {
			const lot = lotWith({ moves: [{ snapshot: 1 }, REVIEW_1_FIX, FIXER_1_DISAGREED] })
			recordWalkUpTo({ lot, station: 'adjudicator', round: 1 })

			const first = callAt({ lot, words: ['start', 'adjudicator', '--round', '1'], clock: '10:30' })
			callAt({
				lot,
				words: ['end', 'adjudicator', '--round', '1', '--verdict', 'answered'],
				clock: '10:31',
			})
			const again = callAt({ lot, words: ['start', 'adjudicator', '--round', '1'], clock: '10:32' })

			expect({ first: acceptedOf(first), again: refusalOf(again) }).toEqual({
				first: {
					exitCode: 0,
					appended: [{ kind: 'station.start', station: 'adjudicator', round: 1 }],
				},
				again: refusal(
					`lot station: round 1 was run already (adjudicator completed at ${timeOf('10:31')})`,
				),
			})
		})

		it('a fixer past the cap after a completed reviewer run of its round -> exit 2, the beyond-cap line, nothing appended', () => {
			const lot = lotWith({
				moves: [...SNAPSHOTS_1_3, { station: 'reviewer', round: 3, verdict: 'fix-then-repass' }],
			})

			const refused = callAt({ lot, words: ['start', 'fixer', '--round', '3'], clock: '10:30' })

			expect(refused).toEqual({
				exitCode: 2,
				output: expect.any(String),
				appended: [],
				eventsUnchanged: true,
			})
			expect(refused.output).toBeOneOf(beyondCapLines(lot))
		})
	},
)

describe('lot station end is never refused', { timeout: STORE_CASE_TIMEOUT }, () => {
	type EndCase = {
		title: string
		start: string[]
		end: string[]
		station: string
		round: number | undefined
	}

	const ENDS: EndCase[] = [
		{
			title: 'reviewer --round 5 (past the cap, no snapshot of it)',
			start: ['start', 'reviewer', '--round', '5'],
			end: ['end', 'reviewer', '--round', '5', '--verdict', 'approve'],
			station: 'reviewer',
			round: 5,
		},
		{
			title: 'fixer without --round (no independent review asking a fix)',
			start: ['start', 'fixer'],
			end: ['end', 'fixer', '--verdict', 'fixed'],
			station: 'fixer',
			round: undefined,
		},
		{
			title: 'adjudicator --round 1 with no disagreement recorded',
			start: ['start', 'adjudicator', '--round', '1'],
			end: ['end', 'adjudicator', '--round', '1', '--verdict', 'answered'],
			station: 'adjudicator',
			round: 1,
		},
	]

	for (const { title, start, end, station: name, round } of ENDS)
		it(`${title}: its start refused (exit 2, nothing appended), its end accepted (one end appended)`, () => {
			const lot = lotWith({ moves: [{ snapshot: 1 }] })

			const started = callAt({ lot, words: start, clock: '10:30' })
			const ended = callAt({ lot, words: end, clock: '10:31', hand: true })

			expect({
				started: { exitCode: started.exitCode, eventsUnchanged: started.eventsUnchanged },
				ended: acceptedOf(ended),
			}).toEqual({
				started: { exitCode: 2, eventsUnchanged: true },
				ended: { exitCode: 0, appended: [{ kind: 'station.end', station: name, round }] },
			})
		})
})
