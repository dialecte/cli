/**
 * `worktree prune --json`: the remaining keeps of a worktree item (no commit of its own, ignored files, a store lot, a
 * link, a detached HEAD, a gone folder beside a link) name the kind of the keep beside their line.
 */
import { appendFileSync, mkdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { landingLotOf } from '../../test/landing-lot.ts'
import { landingRepositoryOf } from '../../test/landing-repository.ts'
import {
	git,
	initializeRepository,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { worktreePruneJsonItemsOf } from '../../test/worktree-prune-items.ts'

import { describe, expect, it } from 'vitest'

/** A workspace, and the items its plan must hold, each without its keep's kind (the case's row names it). */
type Arranged = {
	workspace: string
	expected: { kind: 'worktree'; name: string; branch?: string; kept: string }[]
}

/** No process anywhere. */
function noProcess(): [] {
	return []
}

/** A workspace holding the repository `core` on `main` with one commit. */
function createWorkspace(): { workspace: string; core: string } {
	const workspace = temporaryFolder('dialecte-prune-item-')
	const core = initializeRepository({ root: join(workspace, 'core') })
	return { workspace, core }
}

/** A worktree of `core` in the folder `folder` of the workspace, on the new branch `feat/<folder>` cut from `main`. */
function addWorktree(params: { workspace: string; core: string; folder: string }): {
	worktree: string
	branch: string
} {
	const { workspace, core, folder } = params
	const worktree = join(workspace, folder)
	const branch = `feat/${folder}`
	git({ root: core, args: ['worktree', 'add', '-q', '-b', branch, worktree, 'main'] })
	return { worktree, branch }
}

/** `addWorktree` with one commit of its own, merged into `main`: nothing keeps it until a case adds its reason. */
function addMergedWorktree(params: { workspace: string; core: string; folder: string }): {
	worktree: string
	branch: string
} {
	const added = addWorktree(params)
	const file = `src/${params.folder}.ts`
	writeFiles({ root: added.worktree, files: { [file]: 'export {}\n' } })
	git({ root: added.worktree, args: ['add', file] })
	git({ root: added.worktree, args: ['commit', '-q', '-m', `feat: ${params.folder}`] })
	git({ root: params.core, args: ['merge', '-q', '--no-edit', added.branch] })
	return added
}

/** The worktree's folder moved out of the workspace, a link to it left at its place. */
function replaceByLink(params: { worktree: string; target: string }): void {
	renameSync(params.worktree, params.target)
	symlinkSync(params.target, params.worktree)
}

function branchWithoutCommit(): Arranged {
	const { workspace, core } = createWorkspace()
	const { worktree, branch } = addWorktree({ workspace, core, folder: 'idle' })
	const kept = `${branch}: no commit of its own in its reflog`
	return { workspace, expected: [{ kind: 'worktree', name: worktree, branch, kept }] }
}

/** One worktree with few enough ignored files to name them all, one with more: the two lines of the one rule. */
function ignoredFiles(): Arranged {
	const { workspace, core } = createWorkspace()
	appendFileSync(join(core, '.git', 'info', 'exclude'), '*.env\n')
	const few = addMergedWorktree({ workspace, core, folder: 'few' })
	const many = addMergedWorktree({ workspace, core, folder: 'many' })
	writeFileSync(join(few.worktree, 'a.env'), 'kept by nothing\n')
	for (const file of ['a.env', 'b.env', 'c.env', 'd.env'])
		writeFileSync(join(many.worktree, file), 'kept by nothing\n')
	return {
		workspace,
		expected: [
			{
				kind: 'worktree',
				name: few.worktree,
				branch: few.branch,
				kept: `${few.branch}: ignored files git worktree remove would delete: a.env`,
			},
			{
				kind: 'worktree',
				name: many.worktree,
				branch: many.branch,
				kept: `${many.branch}: 4 ignored files git worktree remove would delete, first: a.env, b.env, c.env`,
			},
		],
	}
}

function storeLotWorktree(): Arranged {
	const lot = landingLotOf()
	const { workspace } = lot.workspace
	const name = join(workspace, '.worktrees', lot.name)
	const kept = `${lot.branch}: lot ${lot.name} working`
	return { workspace, expected: [{ kind: 'worktree', name, branch: lot.branch, kept }] }
}

function worktreeThatIsALink(): Arranged {
	const { workspace, core } = createWorkspace()
	const { worktree, branch } = addMergedWorktree({ workspace, core, folder: 'linked' })
	replaceByLink({ worktree, target: join(temporaryFolder('dialecte-prune-moved-'), 'linked') })
	const kept = 'a link: prune never removes a link nor what it points to'
	return { workspace, expected: [{ kind: 'worktree', name: worktree, branch, kept }] }
}

function detachedHead(): Arranged {
	const repository = landingRepositoryOf()
	const { root, worktree } = repository
	git({ root: worktree, args: ['checkout', '-q', '--detach'] })
	return {
		workspace: dirname(root),
		expected: [{ kind: 'worktree', name: worktree, kept: 'detached HEAD' }],
	}
}

/** A merged worktree deleted from disk, beside a worktree replaced by a link to a folder holding no checkout. */
function goneBesideALink(): Arranged {
	const { workspace, core } = createWorkspace()
	const gone = addMergedWorktree({ workspace, core, folder: 'gone' })
	const linked = addMergedWorktree({ workspace, core, folder: 'linked' })
	rmSync(gone.worktree, { recursive: true })
	rmSync(linked.worktree, { recursive: true })
	const empty = join(temporaryFolder('dialecte-prune-empty-'), 'empty')
	mkdirSync(empty)
	symlinkSync(empty, linked.worktree)
	return {
		workspace,
		expected: [
			{
				kind: 'worktree',
				name: gone.worktree,
				branch: gone.branch,
				kept: `${gone.branch}: deleted from disk; pruning it would also unregister the worktree at the link ${linked.worktree}`,
			},
			{
				kind: 'worktree',
				name: linked.worktree,
				branch: linked.branch,
				kept: 'a link: prune never removes a link nor what it points to',
			},
		],
	}
}

/** git lists worktrees in no promised order: the items are compared by name. */
function byName(first: { name: string }, second: { name: string }): number {
	return first.name.localeCompare(second.name)
}

describe(
	'worktree prune --json: the kind of every other keep of a worktree item',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each([
			{
				name: 'a branch with no commit of its own -> branch',
				arrange: branchWithoutCommit,
				keepKind: 'branch',
			},
			{
				name: 'ignored files the removal would delete -> files',
				arrange: ignoredFiles,
				keepKind: 'files',
			},
			{ name: 'a store lot’s worktree -> lot', arrange: storeLotWorktree, keepKind: 'lot' },
			{ name: 'a worktree that is a link -> link', arrange: worktreeThatIsALink, keepKind: 'link' },
			{ name: 'a detached HEAD -> branch', arrange: detachedHead, keepKind: 'branch' },
			{
				name: 'a gone folder whose prune would unregister the worktree at a link -> link',
				arrange: goneBesideALink,
				keepKind: 'link',
			},
		])('$name', async ({ arrange, keepKind }) => {
			const { workspace, expected } = arrange()

			const items = await worktreePruneJsonItemsOf({
				workspace,
				scratchRoot: temporaryFolder('dialecte-scratch-root-'),
				listProcesses: noProcess,
			})

			expect([...items].sort(byName)).toEqual(expected.map((item) => ({ ...item, keepKind })))
		})
	},
)
