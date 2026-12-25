/**
 * `lot station end` records `stateTree`, the git tree id whose sha256 is the `stateHash` (ST-1 step 1): written on
 * every end of a lot whose worktree can be read, kept by the events reader, left out when the worktree cannot be read,
 * never compared by a retry.
 */
import { RUN_TOKEN } from '../../test/lot-station-workspace.constants.ts'
import {
	createStationLot,
	station,
	stationOfGoneWorktree,
} from '../../test/lot-station-workspace.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { createStationTreeLot, rawEndLines } from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readEvents } from '../lib/events/read-events.ts'
import { computeStateTree, hashStateTree } from '../lib/gate-records/state-hash.ts'

import { describe, expect, it } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

const TREE_PATTERN = /^[0-9a-f]{40}$/

/** The walk's first station of the lot, test-writer of step 1, started and ended through the verb: the run they share. */
function recordFirstEnd(params: { lot: StationLot }): string {
	const { lot } = params
	const started = station(lot, ['start', 'test-writer', '--step', '1'])
	const run = /--run (\S+)/.exec(started.output)?.[1]
	if (run === undefined) throw new Error(`no run in the start answer: ${started.output}`)
	const ended = station(lot, ['end', 'test-writer', '--run', run])
	if (ended.exitCode !== 0) throw new Error(`the end failed: ${ended.output}`)
	return run
}

describe('lot station end: the state tree (ST-1)', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('E1: an end in a git worktree holding an untracked src/b.ts → the raw end line carries the stateTree of that worktree and the stateHash of that tree', () => {
		const lot = createStationTreeLot()
		writeFiles({ root: lot.worktree, files: { 'src/b.ts': 'export const b = 2\n' } })

		recordFirstEnd({ lot })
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

		const ended = stationOfGoneWorktree({ lot, words: ['end', 'implement', '--run', RUN_TOKEN] })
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
		const run = recordFirstEnd({ lot })
		writeFiles({ root: lot.worktree, files: { 'src/b.ts': 'export const b = 2\n' } })

		const again = station(lot, ['end', 'test-writer', '--run', run])

		expect({ exitCode: again.exitCode, ends: rawEndLines({ lot }).length }).toEqual({
			exitCode: 0,
			ends: 1,
		})
	})

	it('E4: the reader of the events keeps the stateTree of an end, equal to the raw line, with no unknown field', () => {
		const lot = createStationTreeLot()
		recordFirstEnd({ lot })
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
