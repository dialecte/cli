/**
 * `lot station start test-writer|implementer|fixer` while uncommitted files of the station's kind changed after the
 * last station end (ST-1): refused with exit 2 and no event, the lines naming the end, each file with its kind and the
 * route; files that are not that kind, were not changed after the end, or are free are not counted. The same in a
 * linked worktree. The silent cases and the other entry points are in `lot-station-kind-guard-silent.test.ts`.
 */
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	createStationLot,
	eventsOf,
	recordWalkUpTo,
	station,
} from '../../test/lot-station-workspace.ts'
import { addWorktreeFolder, linkLot } from '../../test/lot-stores.ts'
import { judgingStation } from '../../test/runner-attestation.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import {
	STATION_TREE_ANCHOR_STATION,
	STATION_TREE_COMMIT_MESSAGE,
	STATION_TREE_COMMITTED_FILES,
} from '../../test/station-tree-lot.constants.ts'
import { createStationTreeLot, rawEndLines, recordAnchorEnd } from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from '../commands/lot.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import {
	STATION_FILE_KIND_WORDS,
	STATION_KIND_LINES,
} from '../lib/store/station-kind-refusal.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { StationFileKind } from '../lib/store/station-kind-refusal.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const VERB = 'lot station'

/** What a row listed as refused: the kind and the path of each file, in the order the lines print. */
type ListedFile = { kind: StationFileKind; file: string }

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

/** A lot whose worktree is a linked git worktree of the workspace's repository, holding the committed files. */
function createLinkedTreeLot(): StationLot {
	const lot = createStationLot()
	writeFiles({ root: lot.workspace.repository, files: { ...STATION_TREE_COMMITTED_FILES } })
	git({ root: lot.workspace.repository, args: ['add', '-A'] })
	git({ root: lot.workspace.repository, args: ['commit', '-q', '-m', STATION_TREE_COMMIT_MESSAGE] })
	addWorktreeFolder({ workspace: lot.workspace, folderName: lot.name })
	linkLot({ worktree: lot.worktree, lotFolder: lot.lotFolder })
	return lot
}

/** A test-reviewer start and end from the linked worktree, as the runner, after the walk's records before it: the anchor end. */
function anchorEndInLinked(params: { lot: StationLot }): void {
	recordWalkUpTo({ lot: params.lot, station: STATION_TREE_ANCHOR_STATION, step: 1 })
	const started = judgingStation({
		lot: params.lot,
		words: ['start', STATION_TREE_ANCHOR_STATION, '--step', '1'],
		cwd: params.lot.worktree,
	})
	const run = /--run (\S+)/.exec(started.output)?.[1]
	if (run === undefined) throw new Error(`no run in the start answer: ${started.output}`)
	const ended = judgingStation({
		lot: params.lot,
		words: ['end', STATION_TREE_ANCHOR_STATION, '--run', run, '--verdict', 'approve'],
		cwd: params.lot.worktree,
	})
	if (ended.exitCode !== 0) throw new Error(`the anchor end failed: ${ended.output}`)
}

/** The refusal the verb prints when `files` are listed: the head of the anchor end, each file, the route. */
function refusalOf(params: { lot: StationLot; station: string; files: ListedFile[] }): string {
	const { lot, files } = params
	const [end] = rawEndLines({ lot }).slice(-1)
	const values = { verb: VERB, station: params.station, lot: lot.name }
	return [
		fillMessage({
			template: STATION_KIND_LINES.head,
			values: { ...values, run: String(end?.run), at: String(end?.at) },
		}),
		...files.map((each) =>
			fillMessage({
				template: STATION_KIND_LINES.file,
				values: { kind: STATION_FILE_KIND_WORDS[each.kind], file: each.file },
			}),
		),
		fillMessage({
			template: STATION_KIND_LINES.route,
			values: { station: params.station, tree: String(end?.stateTree) },
		}),
	].join('\n')
}

/** The events the lot holds, as a count. */
function count(lot: StationLot): number {
	return eventsOf(lot).length
}

function overwrite(params: { lot: StationLot; file: string; text: string }): void {
	writeFileSync(join(params.lot.worktree, params.file), params.text)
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
		name: 'K5: src/a.ts modified after the end, test-writer start → written (the other kind)',
		after: (lot) => overwrite({ lot, file: 'src/a.ts', text: 'export const a = 2\n' }),
		station: 'test-writer',
	},
	{
		name: 'K6: src/a.test.ts modified after the end, implementer start → written (the other kind)',
		after: (lot) => overwrite({ lot, file: 'src/a.test.ts', text: 'export {}\n' }),
		station: 'implementer',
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
	{
		name: 'K12: new src/b.test.ts, src/c.test.ts and a modified src/a.ts, test-writer start → refused, the two test files sorted, production left out',
		after: (lot) => {
			writeFiles({
				root: lot.worktree,
				files: { 'src/c.test.ts': 'export {}\n', 'src/b.test.ts': 'export {}\n' },
			})
			overwrite({ lot, file: 'src/a.ts', text: 'export const a = 2\n' })
		},
		station: 'test-writer',
		refused: [
			{ kind: 'test', file: 'src/b.test.ts' },
			{ kind: 'test', file: 'src/c.test.ts' },
		],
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
