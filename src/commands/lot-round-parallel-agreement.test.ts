/**
 * The walk and the start check agree on a round station with two ends in a round (RRV-1 design D4, rows A2, K1): over
 * a store lot, `readStationNext` names its next, the real `roundRefusal` accepts the round start that next names, and
 * the old ask (the station whose completed end a later failed end hid from the walk) is refused. The records are the
 * ones the command writes: parallel starts (both starts, then the completed end, then the failed end), and an end
 * recorded alone after a completed fixer run. Each row writes a whole lot folder (identity effort high: cap 3, a brief
 * of one step, the station and check events, the snapshots, go-ahead rows and signed skips) in a scratch store.
 */
import { STEP_ONE } from '../../test/round-shapes.constants.ts'
import { createRoundLot, fixedRound } from '../../test/round-shapes.ts'
import { timeAtSecond } from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { ROUND_REFUSALS, STATION_VERB } from '../lib/review-rounds/review-rounds.constants.ts'
import { isRoundStation, roundRefusal } from '../lib/review-rounds/round-cap.ts'
import { readLotStateInput, registryOfLotFolder } from '../lib/store/lot-records.ts'
import { ENDED_FRAGMENTS } from '../lib/store/next-station.constants.ts'
import { readStationNext } from '../lib/store/station-records.ts'
import { appendStationSkip } from '../lib/store/station-skips.ts'
import { STATION_NEXT_COMMANDS } from '../lib/store/store.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { EndMove, Move } from '../../test/station-records-workspace.types.ts'
import type { LotStatusStation } from '../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { StationSkip } from '../factory/json-schema/generated/station-skip.schema.generated.ts'
import type { RoundAsker } from '../lib/review-rounds/round-cap.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A round start a row asks besides the one the next names. */
type Ask = { station: RoundAsker; round: number }

type Row = {
	title: string
	moves: Move[]
	/** Rounds above the cap a go-ahead row of `decisions.md` allows. */
	goAheads?: number[]
	/** A person's signed skips, appended after the moves. */
	skips?: StationSkip[]
	/** The next's facts. */
	next: Pick<LotStatusStation, 'kind' | 'station' | 'check' | 'round'>
	/** The start check's answer to the round start the next names; `NO_START` when it names none. */
	named: string | undefined
	asks?: Ask[]
	/** The start check's answer to each ask, in order, from the row's lot (a route names its folder). */
	refusalsOf?: (lot: StationLot) => (string | undefined)[]
}

/** What `named` holds when the next names no round start. */
const NO_START = 'no round start named'

/** Round k: the first round, below the cap, so no go-ahead row is needed. */
const ROUND = 1

/** Step 1 done and round 1 snapshot: round 1 is the top round. */
const TOP_ROUND: Move[] = [...STEP_ONE, { snapshot: ROUND }]

/** The first of two parallel runs of a station in a round: its `open` move names its run. */
function firstRunOf(station: string): string {
	return `${station}-a`
}

/** The second of two parallel runs of a station in a round. */
function secondRunOf(station: string): string {
	return `${station}-b`
}

/** Parallel starts of a round station: both starts, then the first run's end, then the second's (failed). */
function parallelMoves(params: { station: string; round: number; first: EndMove }): Move[] {
	const { station, round } = params
	return [
		{ open: station, round, run: firstRunOf(station) },
		{ open: station, round, run: secondRunOf(station) },
		params.first,
		{ end: station, run: secondRunOf(station), verdict: 'failed' },
	]
}

/** The `run already` refusal of `move`, the completed end of `station` at its place in `moves`. */
function runAlreadyLine(params: { moves: Move[]; move: Move; station: string }): string {
	const index = params.moves.indexOf(params.move)
	if (index < 0) throw new Error('the completed move is not in the moves')
	return fillMessage({
		template: ROUND_REFUSALS.runAlready,
		values: {
			verb: STATION_VERB,
			round: String(ROUND),
			station: params.station,
			at: timeAtSecond(2 + 2 * index),
		},
	})
}

/** The completed reviewer end of R1, the `back` end of R9, the fixer runs of R2 and R3, the adjudicator end of R4. */
const REVIEWER_FIX: EndMove = {
	end: 'reviewer',
	run: firstRunOf('reviewer'),
	verdict: 'fix-then-repass',
}
const REVIEWER_BACK: EndMove = { end: 'reviewer', run: firstRunOf('reviewer'), verdict: 'back' }
const FIXER_FIXED: Move = { station: 'fixer', round: ROUND, verdict: 'fixed' }
const FIXER_DISAGREED: Move = { station: 'fixer', round: ROUND, verdict: 'disagreed' }
const ADJUDICATOR_ANSWERED: EndMove = {
	end: 'adjudicator',
	run: firstRunOf('adjudicator'),
	verdict: 'answered',
}

const R1_MOVES: Move[] = [
	...TOP_ROUND,
	...parallelMoves({ station: 'reviewer', round: ROUND, first: REVIEWER_FIX }),
]

const R2_MOVES: Move[] = [
	...TOP_ROUND,
	{ station: 'reviewer', round: ROUND, verdict: 'fix-then-repass' },
	FIXER_FIXED,
	{ end: 'fixer', round: ROUND, verdict: 'failed' },
]

const R3_MOVES: Move[] = [
	...TOP_ROUND,
	{ station: 'reviewer', round: ROUND, verdict: 'fix-then-repass' },
	FIXER_DISAGREED,
	{ end: 'fixer', round: ROUND, verdict: 'failed' },
]

const R4_MOVES: Move[] = [
	...R3_MOVES,
	...parallelMoves({ station: 'adjudicator', round: ROUND, first: ADJUDICATOR_ANSWERED }),
]

const R9_MOVES: Move[] = [
	...TOP_ROUND,
	...parallelMoves({ station: 'reviewer', round: ROUND, first: REVIEWER_BACK }),
]

/** Round 2 asked a fix no fixer ran, snapshot 3 taken. */
const K1_MOVES: Move[] = [
	...STEP_ONE,
	...fixedRound(1),
	{ snapshot: 2 },
	{ station: 'reviewer', round: 2, verdict: 'fix-then-repass' },
	{ snapshot: 3 },
]

const ROWS: Row[] = [
	{
		title:
			'A2 R1: parallel reviewer starts, one fix-then-repass, then the other failed -> fixer round k, accepted; the old ask reviewer round k is refused (run already)',
		moves: R1_MOVES,
		next: { kind: 'station', station: 'fixer', check: null, round: ROUND },
		named: undefined,
		asks: [{ station: 'reviewer', round: ROUND }],
		refusalsOf: function r1Refusals() {
			return [runAlreadyLine({ moves: R1_MOVES, move: REVIEWER_FIX, station: 'reviewer' })]
		},
	},
	{
		title:
			'A2 R2: a fixer run fixed, then a fixer end recorded alone failed -> the snapshot of round k+1, no round start named; the old ask fixer round k is refused (run already)',
		moves: R2_MOVES,
		next: { kind: 'snapshot', station: null, check: null, round: ROUND + 1 },
		named: NO_START,
		asks: [{ station: 'fixer', round: ROUND }],
		refusalsOf: function r2Refusals() {
			return [runAlreadyLine({ moves: R2_MOVES, move: FIXER_FIXED, station: 'fixer' })]
		},
	},
	{
		title:
			'A2 R3: a fixer run disagreed, then a fixer end recorded alone failed -> adjudicator round k, accepted; the old ask fixer round k is refused (run already)',
		moves: R3_MOVES,
		next: { kind: 'station', station: 'adjudicator', check: null, round: ROUND },
		named: undefined,
		asks: [{ station: 'fixer', round: ROUND }],
		refusalsOf: function r3Refusals() {
			return [runAlreadyLine({ moves: R3_MOVES, move: FIXER_DISAGREED, station: 'fixer' })]
		},
	},
	{
		title:
			'A2 R4: R3, then parallel adjudicator starts, one answered, then the other failed -> the claim check of round k (a whole tdd green), no round start named; the old ask adjudicator round k is refused (run already)',
		moves: R4_MOVES,
		next: { kind: 'check', station: null, check: 'tdd-green', round: ROUND },
		named: NO_START,
		asks: [{ station: 'adjudicator', round: ROUND }],
		refusalsOf: function r4Refusals() {
			return [
				runAlreadyLine({ moves: R4_MOVES, move: ADJUDICATOR_ANSWERED, station: 'adjudicator' }),
			]
		},
	},
	{
		title:
			'A2 R5: rounds 1-2 fixed, parallel reviewer 3 starts, one fix-then-repass, then the other failed, snapshot 4 with its go-ahead -> fixer round 3, accepted',
		moves: [
			...STEP_ONE,
			...fixedRound(1),
			...fixedRound(2),
			{ snapshot: 3 },
			...parallelMoves({
				station: 'reviewer',
				round: 3,
				first: { end: 'reviewer', run: firstRunOf('reviewer'), verdict: 'fix-then-repass' },
			}),
			{ snapshot: 4 },
		],
		goAheads: [4],
		next: { kind: 'station', station: 'fixer', check: null, round: 3 },
		named: undefined,
	},
	{
		title: 'A2 R7 guard: a reviewer run failed only -> the reviewer of round k again, accepted',
		moves: [...TOP_ROUND, { station: 'reviewer', round: ROUND, verdict: 'failed' }],
		next: { kind: 'station', station: 'reviewer', check: null, round: ROUND },
		named: undefined,
	},
	{
		title:
			'A2 R9: parallel reviewer starts, one back (a passed round), then the other failed -> the snapshot of round k+1, no round start named; the old ask reviewer round k is refused (passed round)',
		moves: R9_MOVES,
		next: { kind: 'snapshot', station: null, check: null, round: ROUND + 1 },
		named: NO_START,
		asks: [{ station: 'reviewer', round: ROUND }],
		refusalsOf: function r9Refusals(lot) {
			return [
				fillMessage({
					template: ROUND_REFUSALS.passedRound,
					values: {
						verb: STATION_VERB,
						round: String(ROUND),
						ended: fillMessage({
							template: ENDED_FRAGMENTS.withVerdict,
							values: { verdict: 'back' },
						}),
						next: String(ROUND + 1),
						route: fillMessage({
							template: STATION_NEXT_COMMANDS.snapshot,
							values: { name: lot.lotFolder, round: String(ROUND + 1) },
						}),
					},
				}),
			]
		},
	},
]

const SKIP_ROWS: Row[] = [
	{
		title:
			'K1 guard: round 2 asked a fix, no fixer, snapshot 3, reviewer round 3 skipped by a person -> the closing rows, no round start named; fixer round 2 is accepted (the check reads no skip)',
		moves: K1_MOVES,
		skips: [
			{
				schema: 1,
				at: timeAtSecond(2 * K1_MOVES.length + 1),
				station: 'reviewer',
				round: 3,
				by: 'person-a',
				reason: 'the round re-reads a tree already reviewed',
			},
		],
		next: { kind: 'check', station: null, check: 'gate-full', round: null },
		named: NO_START,
		asks: [{ station: 'fixer', round: 2 }],
		refusalsOf: function k1Refusals() {
			return [undefined]
		},
	},
]

/** The row's lot: its moves and go-ahead rows played, then its skips appended. */
function lotOf(row: Row): StationLot {
	const lot = createRoundLot({ moves: row.moves, goAheads: row.goAheads })
	for (const skip of row.skips ?? []) appendStationSkip({ lotFolder: lot.lotFolder, skip })
	return lot
}

/** The walk's next of the lot, the start check on the round start it names, and on each ask. */
function agreementOf(params: { lot: StationLot; asks: Ask[] }): {
	next: Row['next']
	named: string | undefined
	refusals: (string | undefined)[]
} {
	const { lotFolder } = params.lot
	const input = readLotStateInput({ lotFolder, registry: registryOfLotFolder(lotFolder) })
	if (input === undefined) throw new Error(`no lot at ${lotFolder}`)
	const next = readStationNext({ lotFolder, input })?.next
	if (next === undefined) throw new Error(`no next of the lot at ${lotFolder}`)
	const named =
		next.kind === 'station' &&
		next.station !== null &&
		isRoundStation(next.station) &&
		next.round !== null
			? roundRefusal({ folder: lotFolder, station: next.station, round: next.round })
			: NO_START
	return {
		next: { kind: next.kind, station: next.station, check: next.check, round: next.round },
		named,
		refusals: params.asks.map((ask) => roundRefusal({ folder: lotFolder, ...ask })),
	}
}

/** The row's lot read by the walk and the start check, against the row's facts. */
function expectAgreement(row: Row): void {
	const lot = lotOf(row)

	expect(agreementOf({ lot, asks: row.asks ?? [] })).toEqual({
		next: row.next,
		named: row.named,
		refusals: row.refusalsOf?.(lot) ?? [],
	})
}

describe(
	'the walk and the start check agree on a round station with two ends in a round',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(ROWS)('$title', expectAgreement)
	},
)

describe(
	'the walk reads a signed reviewer skip, the start check does not',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(SKIP_ROWS)('$title', expectAgreement)
	},
)
