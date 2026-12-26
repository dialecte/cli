/**
 * `worktree prune --json`: a gone worktree held by another, and a merged branch that stays, name the kind of the keep
 * beside their line. Each case leaves one reason to keep the item it reads.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { landingLotOf, removeLotWorktree } from '../../test/landing-lot.ts'
import { commitThenReset, mergeOnOrigin } from '../../test/landing-repository.ts'
import {
	git,
	initializeRepository,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { worktreePruneJsonItemsOf } from '../../test/worktree-prune-items.ts'

import { describe, expect, it } from 'vitest'

/** A workspace, and the item its plan must hold, without its keep's kind (the case's row names it). */
type Arranged = {
	workspace: string
	expected: { kind: 'worktree' | 'branch'; name: string; branch?: string; kept: string }
}

/** No process anywhere. */
function noProcess(): [] {
	return []
}

/** A workspace holding the repository `core` on `main` with one commit. */
function createWorkspace(): { workspace: string; core: string } {
	const workspace = temporaryFolder('dialecte-prune-branch-')
	const core = initializeRepository({ root: join(workspace, 'core') })
	return { workspace, core }
}

/** `branch` cut from `main`, one commit of its own made on it, fast-forwarded into `main`, `main` checked out. */
function addMergedBranch(params: { core: string; branch: string }): void {
	const { core, branch } = params
	git({ root: core, args: ['checkout', '-q', '-b', branch] })
	writeFiles({ root: core, files: { 'src/merged.ts': 'export {}\n' } })
	git({ root: core, args: ['add', 'src/merged.ts'] })
	git({ root: core, args: ['commit', '-q', '-m', 'feat: merged'] })
	git({ root: core, args: ['checkout', '-q', 'main'] })
	git({ root: core, args: ['merge', '-q', '--ff-only', branch] })
}

/** A merged branch with a commit made on it afterwards and reset away: its reflog alone holds that commit. */
function mergedThenDropped(): { workspace: string; core: string; branch: string; dropped: string } {
	const { workspace, core } = createWorkspace()
	const branch = 'feat/dropped'
	addMergedBranch({ core, branch })
	git({ root: core, args: ['checkout', '-q', branch] })
	const dropped = commitThenReset({
		worktree: core,
		files: { 'src/dropped.ts': 'export const dropped = 1\n' },
	})
	git({ root: core, args: ['checkout', '-q', 'main'] })
	return { workspace, core, branch, dropped }
}

/** A merged worktree deleted from disk, beside a detached one deleted too: one prune would unregister both. */
function goneBesideAGoneDetached(): Arranged {
	const { workspace, core } = createWorkspace()
	const merged = join(workspace, 'merged')
	const detached = join(workspace, 'detached')
	git({ root: core, args: ['worktree', 'add', '-q', '-b', 'feat/merged', merged, 'main'] })
	writeFiles({ root: merged, files: { 'src/merged.ts': 'export {}\n' } })
	git({ root: merged, args: ['add', 'src/merged.ts'] })
	git({ root: merged, args: ['commit', '-q', '-m', 'feat: merged'] })
	git({ root: core, args: ['merge', '-q', '--ff-only', 'feat/merged'] })
	git({ root: core, args: ['worktree', 'add', '-q', '--detach', detached, 'main'] })
	rmSync(merged, { recursive: true })
	rmSync(detached, { recursive: true })
	const kept = `deleted from disk; git worktree prune would also unregister ${detached}, kept for the work it holds`
	return {
		workspace,
		expected: { kind: 'worktree', name: merged, branch: 'feat/merged', kept },
	}
}

/** A hand-over folder of the workspace naming the merged branch, none of its lots committed. */
function branchAHandoverIsPendingOn(): Arranged {
	const { workspace, core } = createWorkspace()
	const branch = 'feat/pending'
	addMergedBranch({ core, branch })
	const folder = join(workspace, '_commit-plan', 'pending-topic')
	mkdirSync(folder, { recursive: true })
	writeFileSync(
		join(folder, 'lots.json'),
		JSON.stringify({
			repository: core,
			branch,
			head: git({ root: core, args: ['rev-parse', branch] }).trim(),
			lots: [{ paths: ['CHANGELOG.md'], message: 'docs(changelog): pending' }],
		}),
	)
	writeFileSync(join(folder, 'commit.sh'), '#!/bin/sh\n')
	writeFileSync(join(folder, 'files.txt'), 'CHANGELOG.md\n')
	for (const file of ['files.sha256', 'files.deleted', 'lots.sha256'])
		writeFileSync(join(folder, file), '')
	const kept = 'a hand-over is pending on it'
	return { workspace, expected: { kind: 'branch', name: branch, kept } }
}

/** A store lot's branch, merged on origin, its worktree removed: the lot alone holds it. */
function storeLotBranch(): Arranged {
	const lot = landingLotOf()
	mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
	removeLotWorktree(lot)
	const kept = `lot ${lot.name} working`
	return {
		workspace: lot.workspace.workspace,
		expected: { kind: 'branch', name: lot.branch, kept },
	}
}

/** The branch reflog line of the dropped commit cut: git reads the reflog, one entry unlisted. */
function branchWithDamagedReflog(): Arranged {
	const { workspace, core, branch, dropped } = mergedThenDropped()
	const logs = `logs/refs/heads/${branch}`
	const file = resolve(core, git({ root: core, args: ['rev-parse', '--git-path', logs] }).trim())
	const lines = readFileSync(file, 'utf8').split('\n')
	const cut = lines.map((line) => (line.slice(41, 81) === dropped ? line.slice(0, 50) : line))
	writeFileSync(file, cut.join('\n'))
	const kept = `could not read the reflog of refs/heads/${branch}: 1 entr(ies) git did not list in ${file}; git reads it as valid, so a run again refuses again; to delete it anyway: cd ${core} && git branch -D ${branch}`
	return { workspace, expected: { kind: 'branch', name: branch, kept } }
}

function branchWhoseReflogHoldsACommit(): Arranged {
	const { workspace, branch, dropped } = mergedThenDropped()
	const kept = `1 commit(s) its removal would lose: ${dropped.slice(0, 12)}`
	return { workspace, expected: { kind: 'branch', name: branch, kept } }
}

function branchWithoutCommit(): Arranged {
	const { workspace, core } = createWorkspace()
	const branch = 'feat/idle'
	git({ root: core, args: ['branch', branch, 'main'] })
	const kept = 'no commit of its own in its reflog'
	return { workspace, expected: { kind: 'branch', name: branch, kept } }
}

describe(
	'worktree prune --json: the kind of a gone hold and of a kept merged branch',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each([
			{
				name: 'a gone worktree held by another kept gone one -> lostWork',
				arrange: goneBesideAGoneDetached,
				keepKind: 'lostWork',
			},
			{
				name: 'a merged branch a hand-over is pending on -> handover',
				arrange: branchAHandoverIsPendingOn,
				keepKind: 'handover',
			},
			{ name: 'a store lot’s merged branch -> lot', arrange: storeLotBranch, keepKind: 'lot' },
			{
				name: 'a merged branch whose reflog is damaged -> unread',
				arrange: branchWithDamagedReflog,
				keepKind: 'unread',
			},
			{
				name: 'a merged branch whose reflog holds a commit it would lose -> lostWork',
				arrange: branchWhoseReflogHoldsACommit,
				keepKind: 'lostWork',
			},
			{
				name: 'a merged branch with no commit of its own -> branch',
				arrange: branchWithoutCommit,
				keepKind: 'branch',
			},
		])('$name', async ({ arrange, keepKind }) => {
			const { workspace, expected } = arrange()

			const items = await worktreePruneJsonItemsOf({
				workspace,
				scratchRoot: temporaryFolder('dialecte-scratch-root-'),
				listProcesses: noProcess,
			})

			expect(items.filter((item) => item.name === expected.name)).toEqual([
				{ ...expected, keepKind },
			])
		})
	},
)
