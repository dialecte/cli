import { join } from 'node:path'

import { createStationLot } from '../../test/lot-station-workspace.ts'
import { GIVEN_TIME } from '../../test/reopen-lot.constants.ts'
import { reopenTransitionOf } from '../../test/reopen-lot.ts'
import { DECISION_DAY } from '../../test/station-records-workspace.constants.ts'
import {
	playMoves,
	setIdentityEffort,
	writeLotBrief,
} from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { appendDecision } from '../lib/review-rounds/decisions-file.ts'
import { BEYOND_CAP_DECISION, NO_ROUND_YET } from '../lib/review-rounds/review-rounds.constants.ts'
import { isRoundStation, roundRefusal } from '../lib/review-rounds/round-cap.ts'
import { readLotStateInput, registryOfLotFolder } from '../lib/store/lot-records.ts'
import { readStationNext } from '../lib/store/station-records.ts'
import { appendTransition } from '../lib/store/transitions.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { Move } from '../../test/station-records-workspace.types.ts'
/**
 * The walk and the start check agree on the current round (WRD-1 design D4, rows A1, G1, G2, W9): over a store lot,
 * `readStationNext` names its next, and the real `roundRefusal` accepts every round start that next names; the old
 * asks of the superseded rounds are refused. Each row writes a whole lot folder (identity effort high: cap 3, a brief
 * of one step, the station and check events, the snapshots, go-ahead rows and a reopen transition) in a scratch store.
 */
import type { LotStatusStation } from '../factory/json-schema/generated/lot-status.schema.generated.ts'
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
	/** The reopen round of a reopen transition appended after the lot's first. */
	reopenRound?: number
	/** The next's facts. */
	next: Pick<LotStatusStation, 'kind' | 'station' | 'check' | 'round'>
	/** The start check's answer to the round start the next names; `NO_START` when it names none. */
	named: string | undefined
	asks?: Ask[]
	/** The start check's answer to each ask, in order. */
	refusals?: (string | undefined)[]
}

/** What `named` holds when the next names no round start. */
const NO_START = 'no round start named'

/** The cap of effort high. */
const CAP = 3

/** Step 1 done: its test, red, reviewed, its production, green and fast gate. */
const STEP_ONE: Move[] = [
	{ station: 'test-writer', step: 1 },
	{ check: 'tdd-red' },
	{ station: 'test-reviewer', step: 1, verdict: 'approve' },
	{ station: 'implementer', step: 1 },
	{ check: 'tdd-green' },
	{ check: 'gate-fast' },
]

/** A round snapshot and reviewed `fix-then-repass`, its fixer ended and its claim checked by the fast gate. */
function fixedRound(round: number): Move[] {
	return [
		{ snapshot: round },
		{ station: 'reviewer', round, verdict: 'fix-then-repass' },
		{ station: 'fixer', round, verdict: 'fixed' },
		{ check: 'gate-fast' },
	]
}

/** A round snapshot and approved by its reviewer. */
function approvedRound(round: number): Move[] {
	return [{ snapshot: round }, { station: 'reviewer', round, verdict: 'approve' }]
}

/** The superseded rounds: round 1 `back` (passed) and fixed, round 2 asked a fix no fixer ran, rounds 3-5 approved. */
const SUPERSEDED_ROUNDS: Move[] = [
	...STEP_ONE,
	{ snapshot: 1 },
	{ station: 'reviewer', round: 1, verdict: 'back' },
	{ station: 'fixer', round: 1, verdict: 'fixed' },
	{ check: 'gate-fast' },
	{ snapshot: 2 },
	{ station: 'reviewer', round: 2, verdict: 'fix-then-repass' },
	...approvedRound(3),
	...approvedRound(4),
	...approvedRound(5),
]

/** Rounds 1-2 fixed, then snapshots 3 and 4 with no reviewer of round 3 (snapshots out of order, B2). */
const SNAPSHOTS_PAST_ROUND_3: Move[] = [
	...STEP_ONE,
	...fixedRound(1),
	...fixedRound(2),
	{ snapshot: 3 },
	{ snapshot: 4 },
]

/** The closing rows of a hand-over lot (its worktree holds no landing flow): the full gate after the last edit. */
const FULL_GATE_NEXT: Row['next'] = {
	kind: 'check',
	station: null,
	check: 'gate-full',
	round: null,
}

/** The refusal of a fixer or adjudicator round below the highest reviewed one. */
function notReviewedLine(params: { round: number; highest: number }): string {
	return `lot station: round ${params.round} is not the current round (highest reviewed round ${params.highest})`
}

/** The refusal of a reviewer round other than the highest snapshot one. */
function notCurrentLine(params: { round: number; highest: number | string }): string {
	return `lot station: round ${params.round} is not the current round (highest snapshot round ${params.highest})`
}

const ROWS: Row[] = [
	{
		title:
			'A1 W1: round 2 asked a fix no fixer ran, rounds 3-5 approved -> the closing rows, no round start named; the old ask fixer round 2 is refused',
		moves: SUPERSEDED_ROUNDS,
		goAheads: [4, 5],
		next: FULL_GATE_NEXT,
		named: NO_START,
		asks: [{ station: 'fixer', round: 2 }],
		refusals: [notReviewedLine({ round: 2, highest: 5 })],
	},
	{
		title:
			'A1 W2: the same rounds reopened at round 6 -> the snapshot of round 6, no round start named; fixer round 2 refused',
		moves: SUPERSEDED_ROUNDS,
		goAheads: [4, 5],
		reopenRound: 6,
		next: { kind: 'snapshot', station: null, check: null, round: 6 },
		named: NO_START,
		asks: [{ station: 'fixer', round: 2 }],
		refusals: [notReviewedLine({ round: 2, highest: 5 })],
	},
	{
		title: 'A1 W3: round 2 asked a fix, snapshot 3 not reviewed -> fixer round 2, accepted',
		moves: [
			...STEP_ONE,
			...fixedRound(1),
			{ snapshot: 2 },
			{ station: 'reviewer', round: 2, verdict: 'fix-then-repass' },
			{ snapshot: 3 },
		],
		next: { kind: 'station', station: 'fixer', check: null, round: 2 },
		named: undefined,
	},
	{
		title: 'A1 W4: round 1 asked a fix, no later round -> fixer round 1, accepted',
		moves: [
			...STEP_ONE,
			{ snapshot: 1 },
			{ station: 'reviewer', round: 1, verdict: 'fix-then-repass' },
		],
		next: { kind: 'station', station: 'fixer', check: null, round: 1 },
		named: undefined,
	},
	{
		title:
			'A1 W5: rounds 1-2 fixed, the reviewer of round 3 failed -> the reviewer of round 3 again, accepted',
		moves: [
			...STEP_ONE,
			...fixedRound(1),
			...fixedRound(2),
			{ snapshot: 3 },
			{ station: 'reviewer', round: 3, verdict: 'failed' },
		],
		next: { kind: 'station', station: 'reviewer', check: null, round: 3 },
		named: undefined,
	},
	{
		title: 'A1 W6: round 1 fixed, round 2 approved -> the closing rows, no round start named',
		moves: [...STEP_ONE, ...fixedRound(1), ...approvedRound(2)],
		next: FULL_GATE_NEXT,
		named: NO_START,
	},
	{
		title:
			'A1 W7 / G1: snapshots 3 and 4, no reviewer of round 3 -> the reviewer of round 4, accepted; the old ask reviewer round 3 is refused',
		moves: SNAPSHOTS_PAST_ROUND_3,
		goAheads: [4],
		next: { kind: 'station', station: 'reviewer', check: null, round: 4 },
		named: undefined,
		asks: [{ station: 'reviewer', round: 3 }],
		refusals: [notCurrentLine({ round: 3, highest: 4 })],
	},
	{
		title:
			'A1 W7b: rounds 1-2 fixed, the reviewer of round 3 failed, snapshot 4 -> the reviewer of round 4, accepted; the old ask reviewer round 3 is refused',
		moves: [
			...STEP_ONE,
			...fixedRound(1),
			...fixedRound(2),
			{ snapshot: 3 },
			{ station: 'reviewer', round: 3, verdict: 'failed' },
			{ snapshot: 4 },
		],
		goAheads: [4],
		next: { kind: 'station', station: 'reviewer', check: null, round: 4 },
		named: undefined,
		asks: [{ station: 'reviewer', round: 3 }],
		refusals: [notCurrentLine({ round: 3, highest: 4 })],
	},
	{
		title: 'A1 W8: round 1 approved, round 2 asked a fix, no fixer -> fixer round 2, accepted',
		moves: [
			...STEP_ONE,
			...approvedRound(1),
			{ snapshot: 2 },
			{ station: 'reviewer', round: 2, verdict: 'fix-then-repass' },
		],
		next: { kind: 'station', station: 'fixer', check: null, round: 2 },
		named: undefined,
	},
	{
		title:
			'G2: rounds 1-3 fixed, snapshot 4 -> the reviewer of round 4, accepted; reviewer round 5 above it (go-ahead rows for 4 and 5) refused, the equality kept',
		moves: [...STEP_ONE, ...fixedRound(1), ...fixedRound(2), ...fixedRound(3), { snapshot: 4 }],
		goAheads: [4, 5],
		next: { kind: 'station', station: 'reviewer', check: null, round: 4 },
		named: undefined,
		asks: [{ station: 'reviewer', round: 5 }],
		refusals: [notCurrentLine({ round: 5, highest: 4 })],
	},
	{
		title:
			'G2: reviewer round 1 with no snapshot -> the snapshot of round 1 named; the reviewer start refused',
		moves: STEP_ONE,
		next: { kind: 'snapshot', station: null, check: null, round: 1 },
		named: NO_START,
		asks: [{ station: 'reviewer', round: 1 }],
		refusals: [notCurrentLine({ round: 1, highest: NO_ROUND_YET })],
	},
	{
		title:
			'W9 pin: a reopen round 4 above the cap of 3, no go-ahead row -> its snapshot, no cap question, no round start named',
		moves: [...STEP_ONE, ...fixedRound(1), ...fixedRound(2), ...approvedRound(3)],
		reopenRound: CAP + 1,
		next: { kind: 'snapshot', station: null, check: null, round: CAP + 1 },
		named: NO_START,
	},
]

/** The row's lot: effort high, one step, its moves, go-ahead rows and reopen transition. */
function lotOf(row: Row): StationLot {
	const lot = createStationLot()
	setIdentityEffort({ lot, level: 'high' })
	writeLotBrief({ lot, stepCount: 1 })
	playMoves({ lot, moves: row.moves })
	for (const round of row.goAheads ?? [])
		appendDecision({
			path: join(lot.lotFolder, 'decisions.md'),
			title: lot.name,
			decision: fillMessage({
				template: BEYOND_CAP_DECISION,
				values: { round: String(round), cap: String(CAP), reason: 'one more round' },
			}),
			by: 'person-a',
			when: DECISION_DAY,
		})
	if (row.reopenRound !== undefined) appendReopen({ lot, round: row.reopenRound })
	return lot
}

/** A reopen transition at `round` appended to the lot's transitions, under the lot's own name. */
function appendReopen(params: { lot: StationLot; round: number }): void {
	const { seq: _seq, ...draft } = reopenTransitionOf({
		seq: 0,
		at: GIVEN_TIME,
		round: params.round,
	})
	appendTransition({
		lotFolder: params.lot.lotFolder,
		next: function reopenDraft({ last }) {
			return { ...draft, lot: last?.lot ?? draft.lot }
		},
	})
}

/** The walk's next of the lot, the start check on the round start it names, and on each ask. */
function agreementOf(params: { lot: StationLot; asks: Ask[] }) {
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

describe(
	'the walk and the start check agree on the current round',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(ROWS)('$title', (row) => {
			const lot = lotOf(row)

			expect(agreementOf({ lot, asks: row.asks ?? [] })).toEqual({
				next: row.next,
				named: row.named,
				refusals: row.refusals ?? [],
			})
		})
	},
)
