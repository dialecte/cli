/**
 * `lot station end` records `stateTree`, the git tree id whose sha256 is the `stateHash` (ST-1 step 1): written on
 * every end of a lot whose worktree can be read, kept by the events reader, left out when the worktree cannot be read,
 * never compared by a retry.
 */
import {
	createStationLot,
	station,
	stationOfGoneWorktree,
} from '../../test/lot-station-workspace.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { createStationTreeLot, rawEndLines, recordAnchorEnd } from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readEvents } from '../lib/events/read-events.ts'
import { computeStateTree, hashStateTree } from '../lib/gate-records/state-hash.ts'

import { describe, expect, it } from 'vitest'

const TREE_PATTERN = /^[0-9a-f]{40}$/

describe('lot station end: the state tree (ST-1)', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('E1: an end in a git worktree holding an untracked src/b.ts → the raw end line carries the stateTree of that worktree and the stateHash of that tree', () => {
		const lot = createStationTreeLot()
		writeFiles({ root: lot.worktree, files: { 'src/b.ts': 'export const b = 2\n' } })

		recordAnchorEnd({ lot })
		const [end] = rawEndLines({ lot })
		const tree = computeStateTree(lot.worktree)

		expect({ stateTree: end?.stateTree, stateHash: end?.stateHash }).toEqual({
			stateTree: tree,
			stateHash: hashStateTree(tree),
		})
	})

	it('E2: the worktree cannot be read (the verb run alone, no folder) → exit 0, the raw end line has neither stateTree nor stateHash', () => {
		const lot = createStationLot()
		stationOfGoneWorktree({ lot, words: ['start', 'implement'] })

		const ended = stationOfGoneWorktree({ lot, words: ['end', 'implement'] })
		const [end] = rawEndLines({ lot })

		expect({
			exitCode: ended.exitCode,
			ends: rawEndLines({ lot }).length,
			hasTree: end !== undefined && 'stateTree' in end,
			hasHash: end !== undefined && 'stateHash' in end,
		}).toEqual({ exitCode: 0, ends: 1, hasTree: false, hasHash: false })
	})

	it('E3: an end, the tree changed, the same end again with its --run → exit 0, answered already, one end in the file', () => {
		const lot = createStationTreeLot()
		const run = recordAnchorEnd({ lot })
		writeFiles({ root: lot.worktree, files: { 'src/b.ts': 'export const b = 2\n' } })

		const again = station(lot, ['end', 'test-reviewer', '--run', run, '--verdict', 'approve'])

		expect({ exitCode: again.exitCode, ends: rawEndLines({ lot }).length }).toEqual({
			exitCode: 0,
			ends: 1,
		})
	})

	it('E4: the reader of the events keeps the stateTree of an end, equal to the raw line, with no unknown field', () => {
		const lot = createStationTreeLot()
		recordAnchorEnd({ lot })
		const [raw] = rawEndLines({ lot })

		const read = readEvents({ file: lot.eventsFile })
		const end = read.events.find((event) => event.kind === 'station.end')

		expect({
			stateTree: end?.stateTree,
			shape: typeof end?.stateTree === 'string' && TREE_PATTERN.test(end.stateTree),
			unknownFields: read.unknownFields,
		}).toEqual({
			stateTree: raw?.stateTree,
			shape: true,
			unknownFields: 0,
		})
	})
})
