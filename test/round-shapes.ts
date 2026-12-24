/**
 * The shared shapes of the review-round store lots (RRV-1 design D4): a fixed round, an approved round, the go-ahead
 * rows above the cap, and the lot they play into (effort high: cap 3, a brief of one step) in a scratch store.
 */
import { join } from 'node:path'

import { fillMessage } from '../src/lib/knowledge/standard/fill-message.ts'
import { appendDecision } from '../src/lib/review-rounds/decisions-file.ts'
import { BEYOND_CAP_DECISION } from '../src/lib/review-rounds/review-rounds.constants.ts'
import { createStationLot } from './lot-station-workspace.ts'
import { CAP } from './round-shapes.constants.ts'
import { DECISION_DAY } from './station-records-workspace.constants.ts'
import { playMoves, setIdentityEffort, writeLotBrief } from './station-records-workspace.ts'

import type { StationLot } from './lot-station-workspace.types.ts'
import type { Move } from './station-records-workspace.types.ts'

/** A round snapshot and reviewed `fix-then-repass`, its fixer ended and its claim checked by a whole `tdd green`. */
export function fixedRound(round: number): Move[] {
	return [
		{ snapshot: round },
		{ station: 'reviewer', round, verdict: 'fix-then-repass' },
		{ station: 'fixer', round, verdict: 'fixed' },
		{ check: 'tdd-green' },
	]
}

/** A round snapshot and approved by its reviewer. */
export function approvedRound(round: number): Move[] {
	return [{ snapshot: round }, { station: 'reviewer', round, verdict: 'approve' }]
}

/** A go-ahead row of the lot's `decisions.md` for each round above the cap. */
export function appendGoAheads(params: { lot: StationLot; rounds: readonly number[] }): void {
	for (const round of params.rounds)
		appendDecision({
			path: join(params.lot.lotFolder, 'decisions.md'),
			title: params.lot.name,
			decision: fillMessage({
				template: BEYOND_CAP_DECISION,
				values: { round: String(round), cap: String(CAP), reason: 'one more round' },
			}),
			by: 'person-a',
			when: DECISION_DAY,
		})
}

/** A store lot of effort high with a brief of one step, its moves played and its go-ahead rows written. */
export function createRoundLot(params: {
	moves: Move[]
	goAheads?: readonly number[]
}): StationLot {
	const lot = createStationLot()
	setIdentityEffort({ lot, level: 'high' })
	writeLotBrief({ lot, stepCount: 1 })
	playMoves({ lot, moves: params.moves })
	appendGoAheads({ lot, rounds: params.goAheads ?? [] })
	return lot
}
