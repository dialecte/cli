/**
 * The anchor read of the station kind guard (FC-4a D6): a last end whose tree git does not hold lets the start go on
 * and answers that it was not checked; a worktree git cannot read throws the read it made, in git's words.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	createStationLot,
	eventsOf,
	recordWalkUpTo,
	workplaceOf,
} from '../../../test/lot-station-workspace.ts'
import { stampLastEndTree } from '../../../test/station-end-tree.ts'
import { createStationTreeLot } from '../../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readIdentity } from './identity.ts'
import { stationKindRefusal } from './station-kind-refusal.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A well-formed tree id that no repository holds. */
const UNHELD_TREE = '0123456789abcdef0123456789abcdef01234567'

type Outcome = { refusal: unknown } | { thrown: string }

type Row = {
	name: string
	/** The lot whose last end holds `UNHELD_TREE`, in the worktree the row is about. */
	given: () => StationLot
	expected: (lot: StationLot) => Outcome
}

const rows: Row[] = [
	{
		name: 'G9a: the end tree is pruned',
		given: () => {
			const lot = createStationTreeLot()
			recordWalkUpTo({ lot, station: 'implementer', step: 1 })
			stampLastEndTree({ lot, tree: UNHELD_TREE })
			return lot
		},
		expected: (lot) => {
			const end = eventsOf(lot)
				.filter((event) => event.kind === 'station.end')
				.at(-1)
			return {
				refusal: {
					kind: 'unchecked',
					reason: `git no longer holds the tree of the end of run ${end?.run} (${end?.at})`,
				},
			}
		},
	},
	{
		name: 'G9b: the worktree cannot be read',
		given: () => {
			const lot = createStationLot()
			workplaceOf({ lot })
			recordWalkUpTo({ lot, station: 'implementer', step: 1 })
			stampLastEndTree({ lot, tree: UNHELD_TREE })
			// a HEAD that is no ref: git refuses the folder
			writeFileSync(join(lot.worktree, '.git', 'HEAD'), 'no ref\n')
			return lot
		},
		expected: (lot) => ({
			thrown: expect.stringMatching(
				new RegExp(`git cat-file --batch-check in ${lot.worktree}[\\s\\S]*not a git repository`),
			),
		}),
	},
]

/** What `stationKindRefusal` answers for the lot's implementer start: its refusal, or the message it throws. */
function outcomeOf(lot: StationLot): Outcome {
	const identity = readIdentity({ lotFolder: lot.lotFolder })
	if (identity === undefined) throw new Error(`no identity in ${lot.lotFolder}`)
	try {
		return {
			refusal: stationKindRefusal({
				identity,
				station: 'implementer',
				lotFolder: lot.lotFolder,
				verb: 'lot station',
			}),
		}
	} catch (error) {
		return { thrown: error instanceof Error ? error.message : String(error) }
	}
}

describe('stationKindRefusal: the anchor read (FC-4a)', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(rows)('$name', (row) => {
		const lot = row.given()
		expect(outcomeOf(lot)).toEqual(row.expected(lot))
	})
})
