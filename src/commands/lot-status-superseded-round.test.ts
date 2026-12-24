/**
 * `lot status` over a superseded round (WRD-1 design, row S1): round 2 asked a fix no fixer ran, rounds 3 to 5 were
 * reviewed and approved since, so round 2 is superseded. Neither the station line nor `next:` names fixer round 2 (the
 * start check refuses it); both name the closing rows. A whole lot folder in a scratch store (effort high: cap 3,
 * go-ahead rows for rounds 4 and 5); its worktree holds no landing flow, so the lot closes as a hand-over.
 */
import { join } from 'node:path'

import { createStationLot } from '../../test/lot-station-workspace.ts'
import { DECISION_DAY } from '../../test/station-records-workspace.constants.ts'
import {
	playMoves,
	setIdentityEffort,
	writeLotBrief,
} from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { appendDecision } from '../lib/review-rounds/decisions-file.ts'
import { BEYOND_CAP_DECISION } from '../lib/review-rounds/review-rounds.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { Move } from '../../test/station-records-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Row = {
	title: string
	moves: Move[]
	goAheads: number[]
	/** The text form's station line and `next:` line. */
	expected: { station: string; next: string }
}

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

/** A round snapshot and approved by its reviewer. */
function approvedRound(round: number): Move[] {
	return [{ snapshot: round }, { station: 'reviewer', round, verdict: 'approve' }]
}

const ROWS: Row[] = [
	{
		title:
			'S1: round 2 asked a fix no fixer ran, rounds 3-5 approved -> the station line and next name the full gate, not fixer round 2',
		moves: [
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
		],
		goAheads: [4, 5],
		expected: {
			station: `station gate --full (review approved, no full gate after the last edit) · round -/${CAP} · effort high`,
			next: 'next: dialecte gate --full',
		},
	},
]

/** The row's lot: effort high, one step, its moves and go-ahead rows. */
function lotOf(row: Row): StationLot {
	const lot = createStationLot()
	setIdentityEffort({ lot, level: 'high' })
	writeLotBrief({ lot, stepCount: 1 })
	playMoves({ lot, moves: row.moves })
	for (const round of row.goAheads)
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
	return lot
}

/** The station line and the `next:` line of the lot's text status. */
function statusLinesOf(lot: StationLot): { station: string | undefined; next: string | undefined } {
	const lines = runLot({ cwd: lot.cwd, argv: ['status', lot.name] }).output.split('\n')
	return {
		station: lines.find((line) => line.startsWith('station ')),
		next: lines.find((line) => line.startsWith('next: ')),
	}
}

describe('lot status over a superseded round', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$title', (row) => {
		const lot = lotOf(row)

		expect(statusLinesOf(lot)).toEqual(row.expected)
	})
})
