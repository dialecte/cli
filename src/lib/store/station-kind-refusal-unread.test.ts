/**
 * The anchor read of the station kind guard (FC-4a D6): a last end whose tree git does not hold (`cat-file -e` exits 1)
 * is git's no and lets the start go on; a worktree git cannot read (exit 128) throws the cli's own line.
 */
import {
	createStationLot,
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

type Outcome = { refusal: string[] | undefined } | { thrown: string }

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
		expected: () => ({ refusal: undefined }),
	},
	{
		name: 'G9b: the worktree cannot be read',
		given: () => {
			const lot = createStationLot()
			workplaceOf({ lot })
			recordWalkUpTo({ lot, station: 'implementer', step: 1 })
			stampLastEndTree({ lot, tree: UNHELD_TREE })
			return lot
		},
		expected: (lot) => ({
			thrown: `lot station: the files changed after the last end of ${lot.name} cannot be read: git cat-file -e ${UNHELD_TREE} in ${lot.worktree}`,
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
