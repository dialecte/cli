/**
 * The hand-over card of a lot holding a signed skip (NXT-1 D3, R11): the card prints each skip with its signer and
 * reason, `skipped <station> step <n> (by <who>: <reason>)`, so the reviewer reads it; a lot with no skip prints no
 * such text. The lot is a real started lot; the skip is written whole, as `lot station skip` writes it.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { startRealLot, writeInto } from '../../test/lot-handover-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LotHandoverWorkspace } from '../../test/lot-handover-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A reason short enough for the card's line to hold whole. */
const REASON = 'read by hand'

/** A real started lot whose `station-skips.jsonl` holds `skips` (none when empty). */
function lotWithSkips(skips: Record<string, unknown>[]): LotHandoverWorkspace {
	const lot = startRealLot()
	if (skips.length > 0)
		writeFileSync(
			join(lot.lotFolder, 'station-skips.jsonl'),
			skips.map((skip) => `${JSON.stringify(skip)}\n`).join(''),
		)
	return lot
}

/** The card `handover write` prints for the lot. */
function cardOf(lot: LotHandoverWorkspace): string {
	return writeInto({ lotsPath: lot.lotsPath, out: lot.lotName, cwd: lot.worktree }).stdout
}

describe(
	'the hand-over card - the skips a person signed (R11)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it("a skip of the first step's test review -> the card names it with its signer and reason", () => {
			const lot = lotWithSkips([
				{
					schema: 1,
					at: '2026-11-14T10:00:00.000Z',
					station: 'test-reviewer',
					step: 1,
					by: 'person-a',
					reason: REASON,
				},
			])

			expect(cardOf(lot)).toContain(`skipped test-reviewer step 1 (by person-a: ${REASON})`)
		})

		it('no skip -> no skip text on the card', () => {
			const lot = lotWithSkips([])

			expect(cardOf(lot)).not.toContain('skipped ')
		})
	},
)
