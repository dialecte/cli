/**
 * `lot status` of a lot holding a signed skip (NXT-1 D3, R11): its text prints each skip with its signer and reason,
 * `skipped <station> step <n> (by <who>: <reason>)` (`round <n>` for a reviewer), and its next moves past the skipped
 * review; a lot with no skip prints no such line. The skip is written whole, as `lot station skip` writes it.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createStationLot, recordWalkUpTo } from '../../test/lot-station-workspace.ts'
import { setIdentityEffort } from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const SKIP_AT = '2026-11-09T10:00:00.000Z'
const REASON = 'reviewed by hand with the lead'

type Row = {
	name: string
	walkTo: { station: string; step?: number; round?: number }
	skip: Record<string, unknown> | null
	/** The skip lines the status prints. */
	lines: string[]
}

/** A working lot of effort medium, walked up to `walkTo`, its `station-skips.jsonl` holding `skip` when given. */
function lotWithSkip(params: { walkTo: Row['walkTo']; skip: Row['skip'] }): StationLot {
	const lot = createStationLot()
	setIdentityEffort({ lot, level: 'medium' })
	recordWalkUpTo({ lot, ...params.walkTo })
	if (params.skip !== null)
		writeFileSync(join(lot.lotFolder, 'station-skips.jsonl'), `${JSON.stringify(params.skip)}\n`)
	return lot
}

/** The lines of `lot status <lot>` (text) from the main checkout. */
function statusLinesOf(lot: StationLot): string[] {
	return runLot({ cwd: lot.cwd, argv: ['status', lot.name] }).output.split('\n')
}

const ROWS: Row[] = [
	{
		name: 'a test-reviewer step 1 skip',
		walkTo: { station: 'test-reviewer', step: 1 },
		skip: {
			schema: 1,
			at: SKIP_AT,
			station: 'test-reviewer',
			step: 1,
			by: 'person-a',
			reason: REASON,
		},
		lines: [`skipped test-reviewer step 1 (by person-a: ${REASON})`],
	},
	{
		name: 'a reviewer round 1 skip',
		walkTo: { station: 'reviewer', round: 1 },
		skip: { schema: 1, at: SKIP_AT, station: 'reviewer', round: 1, by: 'person-a', reason: REASON },
		lines: [`skipped reviewer round 1 (by person-a: ${REASON})`],
	},
	{
		name: 'no skip',
		walkTo: { station: 'test-reviewer', step: 1 },
		skip: null,
		lines: [],
	},
]

describe('lot status: the skips a person signed (R11)', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$name -> its skip line, with signer and reason', ({ walkTo, skip, lines }) => {
		const lot = lotWithSkip({ walkTo, skip })

		expect(statusLinesOf(lot).filter((each) => each.includes('skipped '))).toEqual(
			lines.map((line) => expect.stringContaining(line)),
		)
	})

	it("a skip of the first step's test review -> the next line no longer names test-reviewer", () => {
		const lot = lotWithSkip({ walkTo: ROWS[0].walkTo, skip: ROWS[0].skip })

		expect(statusLinesOf(lot).find((each) => each.startsWith('next: '))).not.toContain(
			'test-reviewer',
		)
	})
})
