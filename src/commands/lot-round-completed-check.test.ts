/**
 * The start check reads a station's last completed end (RRV-1 design D3, row C1): over a store lot, the real
 * `roundRefusal` reads the last completed fixer end after the reviewer, so a fixer end recorded alone `failed` after a
 * completed `disagreed` run does not hide the disagreement. Each row writes a whole lot folder (identity effort high:
 * cap 3, a brief of one step, the station and check events, the snapshots) in a scratch store.
 */
import { STEP_ONE } from '../../test/round-shapes.constants.ts'
import { createRoundLot } from '../../test/round-shapes.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { roundRefusal } from '../lib/review-rounds/round-cap.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Move } from '../../test/station-records-workspace.types.ts'
import type { RoundAsker } from '../lib/review-rounds/round-cap.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Row = {
	title: string
	moves: Move[]
	/** The round start asked. */
	ask: { station: RoundAsker; round: number }
	/** The start check's answer: undefined when accepted. */
	expected: string | undefined
}

/** Round k: the first round, below the cap, so no go-ahead row is needed. */
const ROUND = 1

const ROWS: Row[] = [
	{
		title:
			'C1: round k reviewer fix-then-repass, a fixer run disagreed, then a fixer end recorded alone failed -> adjudicator round k accepted',
		moves: [
			...STEP_ONE,
			{ snapshot: ROUND },
			{ station: 'reviewer', round: ROUND, verdict: 'fix-then-repass' },
			{ station: 'fixer', round: ROUND, verdict: 'disagreed' },
			{ end: 'fixer', round: ROUND, verdict: 'failed' },
		],
		ask: { station: 'adjudicator', round: ROUND },
		expected: undefined,
	},
]

describe(
	"the start check reads a station's last completed end",
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(ROWS)('$title', (row) => {
			const lot = createRoundLot({ moves: row.moves })

			expect(roundRefusal({ folder: lot.lotFolder, ...row.ask })).toBe(row.expected)
		})
	},
)
