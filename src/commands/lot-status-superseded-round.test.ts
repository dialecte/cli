/**
 * `lot status` over a superseded round (WRD-1 design, row S1): round 2 asked a fix no fixer ran, rounds 3 to 5 were
 * reviewed and approved since, so round 2 is superseded. Neither the station line nor `next:` names fixer round 2 (the
 * start check refuses it); both name the closing rows. A whole lot folder in a scratch store (effort high: cap 3,
 * go-ahead rows for rounds 4 and 5); its worktree holds no landing flow, so the lot closes as a hand-over.
 */
import { CAP, STEP_ONE } from '../../test/round-shapes.constants.ts'
import { approvedRound, createRoundLot } from '../../test/round-shapes.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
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
		const lot = createRoundLot({ moves: row.moves, goAheads: row.goAheads })

		expect(statusLinesOf(lot)).toEqual(row.expected)
	})
})
