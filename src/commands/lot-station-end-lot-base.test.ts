/** A station start and a station end record the lot base of their worktree, and neither is refused for want of it. */
import { isWalkRecord } from '../../test/lot-station-workspace.ts'
import * as drift from '../../test/tdd-drift-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readEvents } from '../lib/events/read-events.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The lot base and whether a tree is recorded, of the start and of the end of the lot's station run. */
function recordedOf(lot: StationLot) {
	return readEvents({ file: lot.eventsFile })
		.events.filter((event) => event.kind.startsWith('station.') && !isWalkRecord(event))
		.map((event) => ({
			kind: event.kind,
			lotBase: event.lotBase,
			tree: typeof event.stateTree,
		}))
}

describe(
	'lot station: the lot base of a start and an end',
	{
		timeout: LOT_TDD_SCENARIO_TIMEOUT,
	},
	() => {
		it('a rebase between them → each records its own lot base', async () => {
			const made = drift.createDriftLot()
			const before = drift.mainOf(made.root)

			await drift.runStation({
				...made,
				station: 'test-writer',
				change: () => drift.rebaseOnMovedBase({ root: made.root }),
			})

			expect(recordedOf(made.lot)).toEqual([
				{ kind: 'station.start', lotBase: before, tree: 'string' },
				{ kind: 'station.end', lotBase: drift.mainOf(made.root), tree: 'string' },
			])
		})

		it('a base branch that does not exist → both recorded without it, with their trees', async () => {
			const made = drift.createDriftLot()
			drift.loseBaseBranch(made.root)

			await drift.runStation({ ...made, station: 'test-writer' })

			expect(recordedOf(made.lot)).toStrictEqual([
				{ kind: 'station.start', lotBase: undefined, tree: 'string' },
				{ kind: 'station.end', lotBase: undefined, tree: 'string' },
			])
		})
	},
)
