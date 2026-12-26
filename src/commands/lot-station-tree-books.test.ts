/**
 * `lot station start` of any station while uncommitted test code or production changed after the last station end,
 * outside any station (G1-TE): refused with exit 2 and no event, the lines naming the end, each file with its kind,
 * the route and the station that writes each kind; a merge or a rebase in progress is refused with its own line. An end
 * tree git no longer holds lets the start go on, saying it was not checked. The other starts that are written are in
 * `lot-station-tree-books-silent.test.ts`.
 */
import { mkdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { runCliProcess } from '../../test/forged-cli-run.ts'
import { eventsOf, recordWalkUpTo, station, workplaceOf } from '../../test/lot-station-workspace.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { stampLastEndTree } from '../../test/station-end-tree.ts'
import {
	anchorEndInLinked,
	commitOnBranch,
	createBriefTreeLot,
	createLinkedTreeLot,
	createStationTreeLot,
	midMergeLine,
	overwrite,
	recordAnchorEnd,
	recordTestWriterEnd,
	recordVerbEnd,
	stopRebaseOnConflict,
	treeBookLines,
} from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { KeptWriters, ListedFile } from '../../test/station-tree-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Row = {
	name: string
	/** Makes the Given: the anchor end and the changes after it. */
	given: (lot: StationLot) => void
	/** The words of the start the row is about. */
	start: string[]
	/** Builds the lot the row runs on; the plain station lot when absent. */
	lotOf?: () => StationLot
	/** The refusal names these files and these writers; a merge or a rebase in progress names none. */
	listed?: { files: ListedFile[]; writers: KeptWriters; json?: true }
}

function modifyA(lot: StationLot): void {
	overwrite({ lot, file: 'src/a.ts', text: 'export const a = 2\n' })
}

function modifyATest(lot: StationLot): void {
	overwrite({ lot, file: 'src/a.test.ts', text: 'export {}\n' })
}

/** The anchor end of most rows: a test-writer end of step 1 through the verb, the test review next. */
function anchorThen(change: (lot: StationLot) => void): (lot: StationLot) => void {
	return function givenChange(lot) {
		recordTestWriterEnd({ lot })
		change(lot)
	}
}

/** An end through the verb, then a branch `other` with a commit on `src/a.ts`. */
function anchorAndOtherBranch(lot: StationLot): void {
	recordTestWriterEnd({ lot })
	commitOnBranch({ lot, branch: 'other', file: 'src/a.ts', text: 'export const a = 9\n' })
}

const IMPLEMENTER = { production: ['implementer'] }
const TEST_WRITER = { test: ['test-writer'] }

const rows: Row[] = [
	{
		name: 'T1: src/a.ts modified after the end, test-reviewer start → refused, production src/a.ts',
		given: anchorThen(modifyA),
		start: ['start', 'test-reviewer', '--step', '1'],
		listed: { files: [{ kind: 'production', file: 'src/a.ts' }], writers: IMPLEMENTER },
	},
	{
		name: 'T2: src/a.ts modified after the end, test-writer start → refused, production src/a.ts',
		given: (lot) => {
			recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
			recordAnchorEnd({ lot })
			modifyA(lot)
		},
		start: ['start', 'test-writer', '--step', '1'],
		listed: { files: [{ kind: 'production', file: 'src/a.ts' }], writers: IMPLEMENTER },
	},
	{
		name: 'T3: src/a.test.ts modified after the end, implementer start → refused, test src/a.test.ts',
		given: (lot) => {
			recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
			recordAnchorEnd({ lot })
			modifyATest(lot)
		},
		start: ['start', 'implementer', '--step', '1'],
		listed: { files: [{ kind: 'test', file: 'src/a.test.ts' }], writers: TEST_WRITER },
	},
	{
		name: 'T4: new src/b.test.ts, src/c.test.ts and a modified src/a.ts, test-writer start → refused, the three files sorted',
		given: (lot) => {
			recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
			recordAnchorEnd({ lot })
			writeFiles({
				root: lot.worktree,
				files: { 'src/c.test.ts': 'export {}\n', 'src/b.test.ts': 'export {}\n' },
			})
			modifyA(lot)
		},
		start: ['start', 'test-writer', '--step', '1'],
		listed: {
			files: [
				{ kind: 'production', file: 'src/a.ts' },
				{ kind: 'test', file: 'src/b.test.ts' },
				{ kind: 'test', file: 'src/c.test.ts' },
			],
			writers: { ...TEST_WRITER, ...IMPLEMENTER },
		},
	},
	{
		name: 'T5: snapshot 1, then a new src/b.test.ts, reviewer --round 1 start → refused, test src/b.test.ts, the fixer writes it',
		lotOf: createBriefTreeLot,
		given: (lot) => {
			recordVerbEnd({ lot, station: 'implementer', step: 1 })
			recordWalkUpTo({ lot, station: 'reviewer', round: 1 })
			writeFiles({ root: lot.worktree, files: { 'src/b.test.ts': 'export {}\n' } })
		},
		start: ['start', 'reviewer', '--round', '1'],
		listed: { files: [{ kind: 'test', file: 'src/b.test.ts' }], writers: { test: ['fixer'] } },
	},
	{
		name: 'T6: src/a.ts modified after the end, independent-reviewer start (no definition) after snapshot 1 → refused, production src/a.ts, the fixer writes it',
		lotOf: createBriefTreeLot,
		given: (lot) => {
			recordVerbEnd({ lot, station: 'reviewer', round: 1, verdict: 'approve' })
			recordWalkUpTo({ lot, station: 'independent-reviewer' })
			modifyA(lot)
		},
		start: ['start', 'independent-reviewer'],
		listed: {
			files: [{ kind: 'production', file: 'src/a.ts' }],
			writers: { production: ['fixer'] },
		},
	},
	{
		name: 'T7: src/a.ts modified after the end, test-reviewer start with --json → exit 2, error = the lines joined, next null',
		given: anchorThen(modifyA),
		start: ['start', 'test-reviewer', '--step', '1', '--json'],
		listed: {
			files: [{ kind: 'production', file: 'src/a.ts' }],
			writers: IMPLEMENTER,
			json: true,
		},
	},
	{
		name: 'T13: src/a.test.ts modified after the end, implementer-strong start → refused, test src/a.test.ts',
		given: (lot) => {
			recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
			recordAnchorEnd({ lot })
			modifyATest(lot)
		},
		start: ['start', 'implementer-strong', '--step', '1'],
		listed: { files: [{ kind: 'test', file: 'src/a.test.ts' }], writers: TEST_WRITER },
	},
	{
		name: 'T15: a merge of a branch changing src/a.ts in progress (no conflict), test-reviewer start → refused, the merge line',
		given: (lot) => {
			anchorAndOtherBranch(lot)
			git({ root: lot.worktree, args: ['merge', '-q', '--no-commit', '--no-ff', 'other'] })
		},
		start: ['start', 'test-reviewer', '--step', '1'],
	},
	{
		name: 'T18: a merge in progress of a branch changing only doc/x.md (no conflict), test-reviewer start → refused, the merge line',
		given: (lot) => {
			recordTestWriterEnd({ lot })
			// `overwrite` does not create folders and `doc/` is not in the scratch repository.
			mkdirSync(join(lot.worktree, 'doc'), { recursive: true })
			commitOnBranch({ lot, branch: 'other', file: 'doc/x.md', text: 'x\n' })
			git({ root: lot.worktree, args: ['merge', '-q', '--no-commit', '--no-ff', 'other'] })
		},
		start: ['start', 'test-reviewer', '--step', '1'],
	},
	{
		name: 'T16: a rebase stopped on a conflict in src/a.ts, implementer start → refused, the merge line',
		given: (lot) => {
			anchorAndOtherBranch(lot)
			overwrite({ lot, file: 'src/a.ts', text: 'export const a = 5\n' })
			git({ root: lot.worktree, args: ['commit', '-q', '-am', 'lot: a'] })
			stopRebaseOnConflict({ lot, branch: 'other' })
		},
		start: ['start', 'implementer', '--step', '1'],
	},
]

/** What the verb must answer: the lines, or their `--json` shape. */
function expectedOutput(params: {
	lot: StationLot
	row: Row
}): { output: string } | { json: unknown } {
	const { lot, row } = params
	const stationName = row.start[1] ?? ''
	if (row.listed === undefined) return { output: midMergeLine({ lot, station: stationName }) }
	const lines = treeBookLines({ lot, station: stationName, ...row.listed })
	if (row.listed.json !== true) return { output: lines.join('\n') }
	const error = lines
		.map((line) => line.trim())
		.filter((line) => line !== '')
		.join('; ')
	return { json: { schema: 1, error, next: null } }
}

describe(
	'lot station start: files changed after the last end, outside any station (G1-TE)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(rows)('$name', (row) => {
			const lot = (row.lotOf ?? createStationTreeLot)()
			row.given(lot)
			const before = eventsOf(lot).length

			const answered = station(lot, row.start)
			const expected = expectedOutput({ lot, row })

			expect({
				exitCode: answered.exitCode,
				...('json' in expected
					? { json: JSON.parse(answered.output) }
					: { output: answered.output }),
				written: eventsOf(lot).length - before,
			}).toEqual({ exitCode: 2, ...expected, written: 0 })
		})
	},
)

describe(
	'lot station start: a rebase stopped in a linked worktree (G1-TE)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('T16 linked: a rebase stopped on a conflict in a linked worktree (.git a file), implementer start → refused, the merge line', () => {
			const lot = createLinkedTreeLot()
			anchorEndInLinked({ lot })
			commitOnBranch({ lot, branch: 'other', file: 'src/a.ts', text: 'export const a = 9\n' })
			overwrite({ lot, file: 'src/a.ts', text: 'export const a = 5\n' })
			git({ root: lot.worktree, args: ['commit', '-q', '-am', 'lot: a'] })
			stopRebaseOnConflict({ lot, branch: 'other' })
			const before = eventsOf(lot).length

			// from the linked worktree through the verb: `station()` would make `.git` a folder
			const answered = runLot({
				cwd: lot.worktree,
				argv: ['station', lot.name, 'start', 'implementer', '--step', '1'],
			})

			expect({
				gitIsFile: statSync(join(lot.worktree, '.git')).isFile(),
				exitCode: answered.exitCode,
				output: answered.output,
				written: eventsOf(lot).length - before,
			}).toEqual({
				gitIsFile: true,
				exitCode: 2,
				output: midMergeLine({ lot, station: 'implementer' }),
				written: 0,
			})
		})
	},
)

describe('lot station start: the end tree is lost', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('T20: the end tree no object id, test-reviewer start → exit 0, the start written, the lost tree printed and recorded', async () => {
		const lot = createStationTreeLot()
		recordTestWriterEnd({ lot })
		// not an object name: git holds no such tree
		stampLastEndTree({ lot, tree: 'not-a-tree' })
		const before = eventsOf(lot).length
		const end = eventsOf(lot)
			.filter((event) => event.kind === 'station.end')
			.at(-1)
		const reason = `git no longer holds the tree of the end of run ${end?.run} (${end?.at})`

		const run = await runCliProcess({
			argv: ['lot', 'station', lot.name, 'start', 'test-reviewer', '--step', '1'],
			cwd: workplaceOf({ lot }),
			timeout: STORE_CASE_TIMEOUT,
		})

		const started = eventsOf(lot).at(-1) as unknown as { unchecked?: string }
		expect({
			exit: run.exitCode,
			last: run.stdout.trimEnd().split('\n').at(-1),
			stderr: run.stderr,
			written: eventsOf(lot).length - before,
			unchecked: started.unchecked,
		}).toEqual({
			exit: 0,
			last: `! lot station: not checked: whether test code or production changed after the last end, outside any station: ${reason}`,
			stderr: '',
			written: 1,
			unchecked: reason,
		})
	})
})
