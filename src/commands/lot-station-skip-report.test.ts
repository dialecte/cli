/**
 * `lot report` of a lot holding a signed skip (NXT-1 D3, R11): its text prints each skip with its signer and reason,
 * `skipped <station> step <n> (by <who>: <reason>)` (`round <n>` for a reviewer), one line per skip in the order
 * signed; a lot with no skip prints no such line. The skips are written whole, as `lot station skip` writes them.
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

const REPORT_NOW = new Date('2026-11-09T12:00:00.000Z')
const TEST_REVIEW_REASON = 'reviewed by hand with the lead'
const REVIEW_REASON = 'the lead read the round'

const TEST_REVIEW_SKIP = {
	schema: 1,
	at: '2026-11-09T10:00:00.000Z',
	station: 'test-reviewer',
	step: 1,
	by: 'person-a',
	reason: TEST_REVIEW_REASON,
}
const REVIEW_SKIP = {
	schema: 1,
	at: '2026-11-09T11:00:00.000Z',
	station: 'reviewer',
	round: 1,
	by: 'person-b',
	reason: REVIEW_REASON,
}

type Row = { name: string; skips: Record<string, unknown>[]; lines: string[] }

/** A working lot of effort medium walked up to the reviewer of round 1, its `station-skips.jsonl` holding `skips`. */
function lotWithSkips(skips: Row['skips']): StationLot {
	const lot = createStationLot()
	setIdentityEffort({ lot, level: 'medium' })
	recordWalkUpTo({ lot, station: 'reviewer', round: 1 })
	if (skips.length > 0)
		writeFileSync(
			join(lot.lotFolder, 'station-skips.jsonl'),
			skips.map((skip) => `${JSON.stringify(skip)}\n`).join(''),
		)
	return lot
}

const ROWS: Row[] = [
	{
		name: 'a test-reviewer skip and a reviewer skip -> two lines, in the order signed',
		skips: [TEST_REVIEW_SKIP, REVIEW_SKIP],
		lines: [
			`skipped test-reviewer step 1 (by person-a: ${TEST_REVIEW_REASON})`,
			`skipped reviewer round 1 (by person-b: ${REVIEW_REASON})`,
		],
	},
	{ name: 'no skip -> no skip line', skips: [], lines: [] },
]

describe('lot report: the skips a person signed (R11)', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$name', ({ skips, lines }) => {
		const lot = lotWithSkips(skips)

		const report = runLot({ cwd: lot.cwd, argv: ['report', lot.name], now: REPORT_NOW })

		expect(report.output.split('\n').filter((line) => line.includes('skipped '))).toEqual(
			lines.map((line) => expect.stringContaining(line)),
		)
	})
})
