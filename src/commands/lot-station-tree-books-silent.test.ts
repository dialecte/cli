/**
 * The starts of `lot station` that stay written where files changed (G1-TE): markdown outside test code, a file dirty
 * at the end and untouched since, a lot with no end yet, the engine's own files, a deleted tracked file, and a merge
 * committed after the end. The refused starts are in `lot-station-tree-books.test.ts`.
 */
import { rmSync } from 'node:fs'
import { join } from 'node:path'

import { eventsOf, recordWalkUpTo, station } from '../../test/lot-station-workspace.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import {
	commitOnBranch,
	createStationTreeLot,
	overwrite,
	recordTestWriterEnd,
} from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Row = {
	name: string
	/** Makes the Given: the anchor end and the changes around it. */
	given: (lot: StationLot) => void
}

function modifyA(lot: StationLot): void {
	overwrite({ lot, file: 'src/a.ts', text: 'export const a = 2\n' })
}

const rows: Row[] = [
	{
		name: 'T8: doc/x.md and README.md changed after the end, test-reviewer start → written (markdown is free)',
		given: (lot) => {
			recordTestWriterEnd({ lot })
			writeFiles({ root: lot.worktree, files: { 'doc/x.md': 'x\n', 'README.md': 'r\n' } })
		},
	},
	{
		name: 'T9: src/a.ts dirty at the end and untouched since, test-reviewer start → written',
		given: (lot) => {
			modifyA(lot)
			recordTestWriterEnd({ lot })
		},
	},
	{
		name: 'T10: no end through the verb in the lot, src/a.ts modified, test-reviewer start → written (a first station is not checked)',
		given: (lot) => {
			recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
			modifyA(lot)
		},
	},
	{
		name: 'T19: no end through the verb in the lot, a merge in progress changing src/a.ts, test-reviewer start → written (no anchor, no check)',
		given: (lot) => {
			recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
			commitOnBranch({ lot, branch: 'other', file: 'src/a.ts', text: 'export const a = 9\n' })
			git({ root: lot.worktree, args: ['merge', '-q', '--no-commit', '--no-ff', 'other'] })
		},
	},
	{
		name: 'T11: .dialecte/lot.json written after the end, test-reviewer start → written (engine files are not in the tree)',
		given: (lot) => {
			recordTestWriterEnd({ lot })
			writeFiles({ root: lot.worktree, files: { '.dialecte/lot.json': '{}\n' } })
		},
	},
	{
		name: 'T12: tracked src/a.ts deleted after the end, test-reviewer start → written (deletions are free)',
		given: (lot) => {
			recordTestWriterEnd({ lot })
			rmSync(join(lot.worktree, 'src/a.ts'))
		},
	},
	{
		name: 'T17: a branch merged and committed after the end, test-reviewer start → written (a committed merge is no drift)',
		given: (lot) => {
			recordTestWriterEnd({ lot })
			commitOnBranch({ lot, branch: 'other', file: 'src/a.ts', text: 'export const a = 9\n' })
			git({ root: lot.worktree, args: ['merge', '-q', '--no-ff', '-m', 'merge other', 'other'] })
		},
	},
]

describe(
	'lot station start: where files changed and the start stays written (G1-TE)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(rows)('$name', (row) => {
			const lot = createStationTreeLot()
			row.given(lot)
			const before = eventsOf(lot).length

			const answered = station(lot, ['start', 'test-reviewer', '--step', '1'])

			expect({ exitCode: answered.exitCode, written: eventsOf(lot).length - before }).toEqual({
				exitCode: 0,
				written: 1,
			})
		})
	},
)
