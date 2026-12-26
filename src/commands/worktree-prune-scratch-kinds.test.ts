/**
 * `worktree prune --json`: a scratch folder that stays names the kind of its keep beside its line. Each case leaves one
 * reason to keep the folder.
 */
import { mkdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { deadPid } from '../../test/dead-pid.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { worktreePruneJsonItemsOf } from '../../test/worktree-prune-items.ts'

import { describe, expect, it } from 'vitest'

import type { ProcessFolder } from '../lib/worktree/worktree.types.ts'

/** Why the processes are not known, as a lister answers it. */
const PROCESSES_UNKNOWN = 'the processes cannot be listed: lsof failed'

/** A day and an hour: past the age a scratch folder is kept for. */
const OLD_AGE_MS = 25 * 60 * 60 * 1000

/** Two hours and five minutes, one second more: the line says `2 h 5 m` for the next 59 seconds. */
const YOUNG_AGE_MS = (2 * 60 * 60 + 5 * 60 + 1) * 1000

/** A workspace, its scratch root, the folder that must stay with its line, and what a lister answers. */
type Arranged = {
	workspace: string
	scratchRoot: string
	folder: string
	kept: string
	processes: ProcessFolder[] | string
}

/** A workspace and a scratch root of the case's own, and the path of one scratch folder in that root. */
function createRoots(): { workspace: string; scratchRoot: string; folder: string } {
	const workspace = temporaryFolder('dialecte-prune-scratch-')
	const scratchRoot = temporaryFolder('dialecte-scratch-root-')
	return { workspace, scratchRoot, folder: join(scratchRoot, 'dlt-hook-case') }
}

/** The folder made, with a `scratch.json` naming the process `pid` and started `ageMs` ago. */
function makeScratchFolder(params: { folder: string; pid: number; ageMs: number }): void {
	mkdirSync(params.folder, { recursive: true })
	writeFileSync(
		join(params.folder, 'scratch.json'),
		JSON.stringify({
			pid: params.pid,
			startedAt: new Date(Date.now() - params.ageMs).toISOString(),
			command: 'hook',
		}),
	)
}

function folderThatIsALink(): Arranged {
	const roots = createRoots()
	const target = temporaryFolder('dialecte-prune-moved-')
	symlinkSync(target, roots.folder)
	const kept = 'a link: prune never removes a link nor what it points to'
	return { ...roots, kept, processes: [] }
}

function folderWithoutMarker(): Arranged {
	const roots = createRoots()
	mkdirSync(roots.folder)
	const kept = 'no scratch.json: not made by this cli, or still starting'
	return { ...roots, kept, processes: [] }
}

function folderWhoseProcessRuns(): Arranged {
	const roots = createRoots()
	makeScratchFolder({ folder: roots.folder, pid: process.pid, ageMs: OLD_AGE_MS })
	const kept = `its process still runs: pid ${process.pid}`
	return { ...roots, kept, processes: [] }
}

function folderMadeToday(): Arranged {
	const roots = createRoots()
	makeScratchFolder({ folder: roots.folder, pid: deadPid(), ageMs: YOUNG_AGE_MS })
	return { ...roots, kept: 'made 2 h 5 m ago: kept for a day', processes: [] }
}

function folderALinkPointsTo(): Arranged {
	const roots = createRoots()
	makeScratchFolder({ folder: roots.folder, pid: deadPid(), ageMs: OLD_AGE_MS })
	const link = join(roots.workspace, 'alias')
	symlinkSync(realpathSync(roots.folder), link)
	return { ...roots, kept: `the link ${link} points to it`, processes: [] }
}

function folderWhenProcessesAreNotListed(): Arranged {
	const roots = createRoots()
	makeScratchFolder({ folder: roots.folder, pid: deadPid(), ageMs: OLD_AGE_MS })
	return { ...roots, kept: PROCESSES_UNKNOWN, processes: PROCESSES_UNKNOWN }
}

describe(
	'worktree prune --json: the kind of a keep of a scratch folder',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each([
			{ name: 'a folder that is a link -> link', arrange: folderThatIsALink, keepKind: 'link' },
			{ name: 'no scratch.json -> unread', arrange: folderWithoutMarker, keepKind: 'unread' },
			{
				name: 'its process still runs -> inUse',
				arrange: folderWhoseProcessRuns,
				keepKind: 'inUse',
			},
			{
				name: 'made under a day ago, its process gone -> recent',
				arrange: folderMadeToday,
				keepKind: 'recent',
			},
			{ name: 'a link points to it -> link', arrange: folderALinkPointsTo, keepKind: 'link' },
			{
				name: 'processes that cannot be listed -> processesUnknown',
				arrange: folderWhenProcessesAreNotListed,
				keepKind: 'processesUnknown',
			},
		])('$name', async ({ arrange, keepKind }) => {
			const { workspace, scratchRoot, folder, kept, processes } = arrange()

			const items = await worktreePruneJsonItemsOf({
				workspace,
				scratchRoot,
				listProcesses: function listed() {
					return processes
				},
			})

			expect(items).toEqual([{ kind: 'scratch folder', name: folder, kept, keepKind }])
		})
	},
)
