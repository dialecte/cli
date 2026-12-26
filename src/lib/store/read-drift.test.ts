/**
 * The drift reader and the generator runs a gate recorded: the accepted contents of a file are its content at the last
 * station end, then what each later run made of an accepted content. A file holding one of them is no drift.
 */
import { chmodSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { UNHELD_TREE } from '../../../test/gate-generator-lot.constants.ts'
import { looseObjectOf } from '../../../test/lot-station-workspace.ts'
import {
	createScratchRepository,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { treeOfWorkingFiles } from '../../../test/scratch-tree.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readDrift } from './read-drift.ts'
import { STORE_FILES } from './store.constants.ts'

import { describe, expect, it } from 'vitest'

const FILE = 'src/a.ts'
const END_RUN = 'run-end'
const END_AT = '2026-11-12T10:00:00.000Z'

/** A content of the file: a letter, or absent (no file). `A` is the content the repository's commit holds. */
type Content = 'A' | 'B' | 'C' | 'H' | 'absent'

type Run = {
	before: Content | 'unheld'
	after: Content | 'unheld'
	/** Recorded before the last station end, not after it. */
	beforeTheEnd?: true
	/** Recorded by a review throwaway into the lot's events. */
	throwaway?: true
	/**
	 * The tree after the run also held `src/z.ts`, gone from the worktree since, and git no longer holds that tree's
	 * `src` subtree.
	 */
	afterLostSubtree?: true
}

type Row = {
	name: string
	/** The content the end tree holds; `absent`: the file is committed by nothing and made later. */
	atEnd: Content
	runs: Run[]
	now: Content
	/** What else happens to the file after its content is written. */
	alter?: (file: string) => void
}

function textOf(content: Content): string {
	return `export const a = '${content}'\n`
}

/** Writes or removes the file, so the worktree holds `content`. */
function hold(params: { root: string; content: Content }): void {
	const { root, content } = params
	if (content === 'absent') rmSync(join(root, FILE), { force: true })
	else writeFiles({ root, files: { [FILE]: textOf(content) } })
}

/** The tree of the worktree holding `content`. */
function treeHolding(params: { root: string; content: Content | 'unheld' }): string {
	if (params.content === 'unheld') return UNHELD_TREE
	hold({ root: params.root, content: params.content })
	return treeOfWorkingFiles(params.root)
}

/** The tree after a run, holding one more file of `src/` the worktree no longer holds once it is made. */
function treeAlsoHolding(params: { root: string; content: Content | 'unheld' }): string {
	writeFiles({ root: params.root, files: { 'src/z.ts': 'export const z = 1\n' } })
	const tree = treeHolding(params)
	rmSync(join(params.root, 'src/z.ts'))
	return tree
}

/** The worktree and lot folder of a row, the events holding its end and its runs in time order; the end's tree. */
function given(row: Row): { worktree: string; lotFolder: string; tree: string } {
	const worktree = createScratchRepository({
		'package.json': '{ "name": "scratch", "type": "module" }\n',
		...(row.atEnd !== 'absent' && { [FILE]: textOf(row.atEnd) }),
	})
	const tree = treeHolding({ root: worktree, content: row.atEnd })
	const end = { kind: 'station.end', run: END_RUN, at: END_AT, stateTree: tree }
	const lost: string[] = []
	const events = [
		end,
		...row.runs.map((run, index) => {
			const before = treeHolding({ root: worktree, content: run.before })
			const treeAfter = run.afterLostSubtree ? treeAlsoHolding : treeHolding
			const after = treeAfter({ root: worktree, content: run.after })
			if (run.afterLostSubtree) lost.push(`${after}:src`)
			return {
				kind: 'step.end',
				run: `run-${index}`,
				at: `2026-11-12T${run.beforeTheEnd ? '09' : '11'}:0${index}:00.000Z`,
				...(run.throwaway && { throwaway: true }),
				generated: { before, after },
			}
		}),
	]
	const lotFolder = temporaryFolder('dialecte-drift-lot-')
	writeFileSync(
		join(lotFolder, STORE_FILES.events),
		events.map((event) => `${JSON.stringify(event)}\n`).join(''),
	)
	hold({ root: worktree, content: row.now })
	row.alter?.(join(worktree, FILE))
	// removed last: every tree made after it would write it back
	for (const revision of lost) rmSync(looseObjectOf({ root: worktree, revision }))
	return { worktree, lotFolder, tree }
}

function makeExecutable(file: string): void {
	chmodSync(file, 0o755)
}

/** The file replaced by a link to a file outside the repository holding the same text. */
function replaceByLink(file: string): void {
	const target = join(temporaryFolder('dialecte-drift-target-'), 'target.ts')
	writeFileSync(target, textOf('B'))
	rmSync(file)
	symlinkSync(target, file)
}

const accepted: Row[] = [
	{
		name: 'one run made B of the end content, the file holds B',
		atEnd: 'A',
		runs: [{ before: 'A', after: 'B' }],
		now: 'B',
	},
	{
		name: 'a second run made C of the first run’s B, the file holds C',
		atEnd: 'A',
		runs: [
			{ before: 'A', after: 'B' },
			{ before: 'B', after: 'C' },
		],
		now: 'C',
	},
	{
		name: 'the file was undone and a second run made C of the end content, the file holds C',
		atEnd: 'A',
		runs: [
			{ before: 'A', after: 'B' },
			{ before: 'A', after: 'C' },
		],
		now: 'C',
	},
	{
		name: 'two runs from the end content, the file holds what the first made',
		atEnd: 'A',
		runs: [
			{ before: 'A', after: 'B' },
			{ before: 'A', after: 'C' },
		],
		now: 'B',
	},
	{
		name: 'absent at the end, a run made B, the file holds B',
		atEnd: 'absent',
		runs: [{ before: 'absent', after: 'B' }],
		now: 'B',
	},
]

const listed: Row[] = [
	{
		name: 'a run made B of a content edited by hand',
		atEnd: 'A',
		runs: [{ before: 'H', after: 'B' }],
		now: 'B',
	},
	{
		name: 'a second run started from what the unaccepted first run made',
		atEnd: 'A',
		runs: [
			{ before: 'H', after: 'B' },
			{ before: 'B', after: 'C' },
		],
		now: 'C',
	},
	{
		name: 'the runs are in the order that breaks the chain: B to C, then A to B',
		atEnd: 'A',
		runs: [
			{ before: 'B', after: 'C' },
			{ before: 'A', after: 'B' },
		],
		now: 'C',
	},
	{
		name: 'the run is recorded before the last station end',
		atEnd: 'A',
		runs: [{ before: 'A', after: 'B', beforeTheEnd: true }],
		now: 'B',
	},
	{
		name: 'git does not hold the tree before the run',
		atEnd: 'A',
		runs: [{ before: 'unheld', after: 'B' }],
		now: 'B',
	},
	{
		name: 'git does not hold the tree after the run',
		atEnd: 'A',
		runs: [{ before: 'A', after: 'unheld' }],
		now: 'B',
	},
	{
		name: 'absent at the end, git does not hold the tree before the run',
		atEnd: 'absent',
		runs: [{ before: 'unheld', after: 'B' }],
		now: 'B',
	},
	{
		name: 'a run made B of no file, where the end holds A',
		atEnd: 'A',
		runs: [{ before: 'absent', after: 'B' }],
		now: 'B',
	},
	{
		name: 'absent at the end, a run made B of a content written by hand',
		atEnd: 'absent',
		runs: [{ before: 'H', after: 'B' }],
		now: 'B',
	},
	{
		name: 'the end content, no run, the file made executable',
		atEnd: 'A',
		runs: [],
		now: 'A',
		alter: makeExecutable,
	},
	{
		name: 'a review throwaway recorded the run',
		atEnd: 'A',
		runs: [{ before: 'A', after: 'B', throwaway: true }],
		now: 'B',
	},
	{
		name: 'a run made B of the end content, the file holds B and was made executable',
		atEnd: 'A',
		runs: [{ before: 'A', after: 'B' }],
		now: 'B',
		alter: makeExecutable,
	},
	{
		name: 'a run made B of the end content, the file replaced by a link to a file holding B',
		atEnd: 'A',
		runs: [{ before: 'A', after: 'B' }],
		now: 'B',
		alter: replaceByLink,
	},
	{
		name: 'git holds only part of the tree after the run: its src subtree is gone',
		atEnd: 'A',
		runs: [{ before: 'A', after: 'B', afterLostSubtree: true }],
		now: 'B',
	},
]

/** What the drift read answers, or the message it throws. */
function driftOrThrown(params: { worktree: string; lotFolder: string }): unknown {
	try {
		return readDrift(params)
	} catch (error) {
		return { thrown: (error as Error).message }
	}
}

describe(
	'readDrift: the generator runs since the last station end',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(accepted)('$name → no drift', (row) => {
			const { worktree, lotFolder } = given(row)

			const drift = readDrift({ worktree, lotFolder })

			expect(drift).toBeUndefined()
		})

		it.each(listed)('$name → the file is listed', (row) => {
			const { worktree, lotFolder, tree } = given(row)

			const drift = driftOrThrown({ worktree, lotFolder })

			expect(drift).toEqual({
				midMerge: false,
				run: END_RUN,
				at: END_AT,
				tree,
				listed: [{ kind: 'production', file: FILE }],
			})
		})
	},
)
