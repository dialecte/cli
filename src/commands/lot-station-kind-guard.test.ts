/**
 * `lot station start test-writer|implementer|fixer` while uncommitted files of the station's kind changed after the
 * last station end (ST-1): refused with exit 2 and no event, the lines naming the end, each file with its kind and the
 * route; files that were not changed after the end, or are free, are not counted (another kind is refused by the tree
 * books, `lot-station-tree-books.test.ts`). The same in a linked worktree. The silent
 * cases and the other entry points are in `lot-station-kind-guard-silent.test.ts`.
 */
import { rmSync } from 'node:fs'
import { join } from 'node:path'

import { eventsOf, recordWalkUpTo, station } from '../../test/lot-station-workspace.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { STATION_TREE_ANCHOR_STATION } from '../../test/station-tree-lot.constants.ts'
import {
	anchorEndInLinked,
	createLinkedTreeLot,
	createStationTreeLot,
	overwrite,
	recordAnchorEnd,
	refusalLines,
} from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from '../commands/lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { ListedFile } from '../../test/station-tree-lot.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Row = {
	name: string
	/** Changes made before the anchor end (the end covers them). */
	before?: (lot: StationLot) => void
	/** Changes made after the anchor end. */
	after: (lot: StationLot) => void
	station: string
	/** The files the refusal lists; undefined when the start is written. */
	refused?: ListedFile[]
}

/** `lot station <lot> <words>` from the linked worktree, which has a `.git` file: never through `station()`. */
function stationInLinked(params: { lot: StationLot; words: string[] }): CommandResult {
	return runLot({ cwd: params.lot.worktree, argv: ['station', params.lot.name, ...params.words] })
}

/** The refusal the verb prints when `files` are listed: the head of the anchor end, each file, the route. */
function refusalOf(params: { lot: StationLot; station: string; files: ListedFile[] }): string {
	return refusalLines({ lot: params.lot, station: params.station, files: params.files }).join('\n')
}

/** The events the lot holds, as a count. */
function count(lot: StationLot): number {
	return eventsOf(lot).length
}

const rows: Row[] = [
	{
		name: 'K1: a new untracked src/b.test.ts after the end, test-writer start → refused, test src/b.test.ts',
		after: (lot) => writeFiles({ root: lot.worktree, files: { 'src/b.test.ts': 'export {}\n' } }),
		station: 'test-writer',
		refused: [{ kind: 'test', file: 'src/b.test.ts' }],
	},
	{
		name: 'K2: src/a.ts modified after the end, implementer start → refused, production src/a.ts',
		after: (lot) => overwrite({ lot, file: 'src/a.ts', text: 'export const a = 2\n' }),
		station: 'implementer',
		refused: [{ kind: 'production', file: 'src/a.ts' }],
	},
	{
		name: 'K3: src/a.ts dirty at the end and untouched since, implementer start → written',
		before: (lot) => overwrite({ lot, file: 'src/a.ts', text: 'export const a = 2\n' }),
		after: () => undefined,
		station: 'implementer',
	},
	{
		name: 'K4: src/a.ts dirty at the end and edited again, implementer start → refused, production src/a.ts',
		before: (lot) => overwrite({ lot, file: 'src/a.ts', text: 'export const a = 2\n' }),
		after: (lot) => overwrite({ lot, file: 'src/a.ts', text: 'export const a = 3\n' }),
		station: 'implementer',
		refused: [{ kind: 'production', file: 'src/a.ts' }],
	},
	{
		name: 'K7: doc/x.md, README.md and changes/lot.md changed after the end, implementer start → written (markdown is free)',
		after: (lot) =>
			writeFiles({
				root: lot.worktree,
				files: { 'doc/x.md': 'x\n', 'README.md': 'r\n', 'changes/lot.md': 'c\n' },
			}),
		station: 'implementer',
	},
	{
		name: 'K8: a new test/fixtures/page.md after the end, test-writer start → refused, test test/fixtures/page.md',
		after: (lot) =>
			writeFiles({ root: lot.worktree, files: { 'test/fixtures/page.md': 'page\n' } }),
		station: 'test-writer',
		refused: [{ kind: 'test', file: 'test/fixtures/page.md' }],
	},
	{
		name: 'K9: tracked src/a.ts deleted after the end, implementer start → written (deletions are free)',
		after: (lot) => rmSync(join(lot.worktree, 'src/a.ts')),
		station: 'implementer',
	},
	{
		name: 'K10: src/c.ts added and committed after the end (HEAD moved), implementer start → written (not uncommitted)',
		after: (lot) => {
			writeFiles({ root: lot.worktree, files: { 'src/c.ts': 'export const c = 3\n' } })
			git({ root: lot.worktree, args: ['add', 'src/c.ts'] })
			git({ root: lot.worktree, args: ['commit', '-q', '-m', 'add c'] })
		},
		station: 'implementer',
	},
	{
		name: 'K11: src/a.ts dirty at the end, edited, then put back to its end bytes, implementer start → written',
		before: (lot) => overwrite({ lot, file: 'src/a.ts', text: 'export const a = 2\n' }),
		after: (lot) => {
			overwrite({ lot, file: 'src/a.ts', text: 'export const a = 3\n' })
			overwrite({ lot, file: 'src/a.ts', text: 'export const a = 2\n' })
		},
		station: 'implementer',
	},
]

const refusedRows = rows.filter(isRefused)
const writtenRows = rows.filter(isWritten)

function isRefused(row: Row): row is Row & { refused: ListedFile[] } {
	return row.refused !== undefined
}

function isWritten(row: Row): boolean {
	return row.refused === undefined
}

/**
 * The Given of a row: the lot, the walk's records before the anchor (a station starts only as the walk's next), the
 * anchor end, the changes; the start's answer and what it wrote.
 */
function startAfter(row: Row): { lot: StationLot; answered: CommandResult; written: number } {
	const lot = createStationTreeLot()
	recordWalkUpTo({ lot, station: STATION_TREE_ANCHOR_STATION, step: 1 })
	row.before?.(lot)
	recordAnchorEnd({ lot })
	row.after(lot)
	const before = count(lot)
	const answered = station(lot, ['start', row.station, '--step', '1'])
	return { lot, answered, written: count(lot) - before }
}

describe(
	'lot station start: files of its kind changed after the last end (ST-1)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(refusedRows)('$name', (row) => {
			const { lot, answered, written } = startAfter(row)

			expect({ exitCode: answered.exitCode, output: answered.output, written }).toEqual({
				exitCode: 2,
				output: refusalOf({ lot, station: row.station, files: row.refused }),
				written: 0,
			})
		})

		it.each(writtenRows)('$name', (row) => {
			const { answered, written } = startAfter(row)

			expect({ exitCode: answered.exitCode, written }).toEqual({ exitCode: 0, written: 1 })
		})
	},
)

describe('lot station start in a linked worktree (ST-1)', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('W1: linked worktree, a new untracked src/b.test.ts after the end, test-writer start → refused, test src/b.test.ts', () => {
		const lot = createLinkedTreeLot()
		anchorEndInLinked({ lot })
		writeFiles({ root: lot.worktree, files: { 'src/b.test.ts': 'export {}\n' } })
		const before = count(lot)

		const answered = stationInLinked({ lot, words: ['start', 'test-writer', '--step', '1'] })

		expect({
			exitCode: answered.exitCode,
			output: answered.output,
			written: count(lot) - before,
		}).toEqual({
			exitCode: 2,
			output: refusalOf({
				lot,
				station: 'test-writer',
				files: [{ kind: 'test', file: 'src/b.test.ts' }],
			}),
			written: 0,
		})
	})

	it('W2: linked worktree, src/a.ts dirty at the end and untouched since, implementer start → written', () => {
		const lot = createLinkedTreeLot()
		overwrite({ lot, file: 'src/a.ts', text: 'export const a = 2\n' })
		anchorEndInLinked({ lot })
		const before = count(lot)

		const answered = stationInLinked({ lot, words: ['start', 'implementer', '--step', '1'] })

		expect({ exitCode: answered.exitCode, written: count(lot) - before }).toEqual({
			exitCode: 0,
			written: 1,
		})
	})
})
