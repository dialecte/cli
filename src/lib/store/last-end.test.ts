/**
 * The one reader of a lot's last station end: the end and whether git still holds the tree it recorded. A tree that is
 * not recorded, or that git says it does not hold, whole or in part, is lost; a read git cannot make throws.
 */
import { chmodSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { looseObjectOf } from '../../../test/lot-station-workspace.ts'
import {
	createScratchRepository,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { treeOfWorkingFiles } from '../../../test/scratch-tree.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readLastEnd } from './last-end.ts'
import { STORE_FILES } from './store.constants.ts'

import { describe, expect, it } from 'vitest'

const END_RUN = 'run-end'
const END_AT = '2026-11-12T10:00:00.000Z'
const NO_TREE = `the end of run ${END_RUN} (${END_AT}) recorded no tree`
const TREE_GONE = `git no longer holds the tree of the end of run ${END_RUN} (${END_AT})`

type Given = {
	worktree: string
	/** A tree of the worktree holding a changed `src/a.ts`: its root and its `src` subtree are not HEAD's. */
	tree: string
}

/** A repository with `src/a.ts` committed, then changed, and the tree of the changed files. */
function givenWorktree(): Given {
	const worktree = createScratchRepository({ 'src/a.ts': 'export const a = 1\n' })
	writeFiles({ root: worktree, files: { 'src/a.ts': 'export const a = 2\n' } })
	return { worktree, tree: treeOfWorkingFiles(worktree) }
}

/** A lot folder whose events are one station end recording `stateTree`, or none at all (`null`). */
function lotFolderWith(end: { stateTree?: string } | null): string {
	const lotFolder = temporaryFolder('dialecte-last-end-lot-')
	const events = end === null ? [] : [{ kind: 'station.end', run: END_RUN, at: END_AT, ...end }]
	writeFileSync(
		join(lotFolder, STORE_FILES.events),
		events.map((event) => `${JSON.stringify(event)}\n`).join(''),
	)
	return lotFolder
}

/** What a lot's last end is read as when it is the one `END_RUN` wrote, alone in its events. */
function endReadAs(tree: { held: string } | { lost: string }) {
	return {
		kind: 'end',
		end: expect.objectContaining({ run: END_RUN, at: END_AT }),
		tree,
		later: [],
		earlierCount: false,
		damaged: 0,
	}
}

/** What the read answers, or the message it throws. */
function readOrThrown(params: { lotFolder: string; worktree: string }): unknown {
	try {
		return readLastEnd(params)
	} catch (error) {
		return { thrown: (error as Error).message }
	}
}

function removeObject(params: { root: string; revision: string }): void {
	rmSync(looseObjectOf(params))
}

/** Replaces the bytes of a loose object, which git writes read-only. */
function rewriteObject(params: { root: string; revision: string; text: string }): void {
	const file = looseObjectOf(params)
	chmodSync(file, 0o644)
	writeFileSync(file, params.text)
}

const lost: { name: string; given: (at: Given) => string | undefined; reason: string }[] = [
	{ name: 'the end recorded no tree', given: () => undefined, reason: NO_TREE },
	{ name: 'the recorded tree is no object id', given: () => 'not-a-tree', reason: TREE_GONE },
	{
		name: 'the root object of the tree is removed',
		given: ({ worktree, tree }) => {
			removeObject({ root: worktree, revision: tree })
			return tree
		},
		reason: TREE_GONE,
	},
	{
		name: 'a subtree object of the tree is removed',
		given: ({ worktree, tree }) => {
			removeObject({ root: worktree, revision: `${tree}:src` })
			return tree
		},
		reason: TREE_GONE,
	},
]

const held: { name: string; given: (at: Given) => void }[] = [
	{ name: 'git holds the whole tree', given: () => undefined },
	{
		name: 'a blob of the tree is removed',
		given: ({ worktree, tree }) => removeObject({ root: worktree, revision: `${tree}:src/a.ts` }),
	},
]

const unread: { name: string; given: (at: Given) => string; words: RegExp }[] = [
	{
		name: 'the folder is no repository',
		given: () => temporaryFolder('dialecte-last-end-no-repository-'),
		words: /git cat-file --batch-check[\s\S]*not a git repository/,
	},
	{
		name: 'a subtree object cannot be read',
		given: ({ worktree, tree }) => {
			chmodSync(looseObjectOf({ root: worktree, revision: `${tree}:src` }), 0o000)
			return worktree
		},
		words: /git rev-list[\s\S]*Permission denied/,
	},
	{
		name: 'the root object is empty',
		given: ({ worktree, tree }) => {
			rewriteObject({ root: worktree, revision: tree, text: '' })
			return worktree
		},
		words: /git cat-file --batch-check[\s\S]*is empty/,
	},
	{
		name: 'a subtree object is corrupt',
		given: ({ worktree, tree }) => {
			rewriteObject({ root: worktree, revision: `${tree}:src`, text: 'garbage garbage' })
			return worktree
		},
		words: /git rev-list[\s\S]*corrupt/,
	},
]

describe('readLastEnd: the last station end and its tree', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('the lot has no end -> none', () => {
		const { worktree } = givenWorktree()
		const lotFolder = lotFolderWith(null)

		const last = readOrThrown({ lotFolder, worktree })

		expect(last).toEqual({ kind: 'none', damaged: 0 })
	})

	it('the events hold only a line that cannot be read -> none, the line counted', () => {
		const { worktree } = givenWorktree()
		const lotFolder = lotFolderWith(null)
		writeFileSync(join(lotFolder, STORE_FILES.events), 'not an event\n')

		const last = readOrThrown({ lotFolder, worktree })

		expect(last).toEqual({ kind: 'none', damaged: 1 })
	})

	it.each(lost)('$name -> the tree is lost, with its reason', (row) => {
		const given = givenWorktree()
		const stateTree = row.given(given)
		const lotFolder = lotFolderWith(stateTree === undefined ? {} : { stateTree })

		const last = readOrThrown({ lotFolder, worktree: given.worktree })

		expect(last).toEqual(endReadAs({ lost: row.reason }))
	})

	it.each(held)('$name -> the tree is held', (row) => {
		const given = givenWorktree()
		row.given(given)
		const lotFolder = lotFolderWith({ stateTree: given.tree })

		const last = readOrThrown({ lotFolder, worktree: given.worktree })

		expect(last).toEqual(endReadAs({ held: given.tree }))
	})

	it.each(unread)("$name -> throws, naming the read and git's words", (row) => {
		const given = givenWorktree()
		const lotFolder = lotFolderWith({ stateTree: given.tree })
		const worktree = row.given(given)

		expect(() => readLastEnd({ lotFolder, worktree })).toThrow(row.words)
	})
})
