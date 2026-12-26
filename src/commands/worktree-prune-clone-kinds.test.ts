/**
 * `worktree prune --json`: a rehearsal clone that stays names the kind of its keep beside its line. Each case leaves one
 * reason to keep the clone.
 */
import { join } from 'node:path'

import { deadPid } from '../../test/dead-pid.ts'
import { keptTextOf, writeKeepLine } from '../../test/keep-decision-workspace.ts'
import { landingLotOf } from '../../test/landing-lot.ts'
import { addRehearsalFolder, addRehearsalFolderWithMarker } from '../../test/lot-prune-workspace.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { worktreePruneJsonItemsOf } from '../../test/worktree-prune-items.ts'

import { describe, expect, it } from 'vitest'

import type { ProcessFolder } from '../lib/worktree/worktree.types.ts'

/** Why the processes are not known, as a lister answers it. */
const PROCESSES_UNKNOWN = 'the processes cannot be listed: lsof failed'

/** The folder of a rehearsal in the case's scratch root. */
const CLONE_NAME = 'dialecte-rehearse-case'

/** A workspace, its scratch root, the line the clone in it is kept with, and what a lister answers. */
type Arranged = {
	workspace: string
	scratchRoot: string
	kept: string
	processes: ProcessFolder[] | string
}

/** A workspace and a scratch root of the case's own. */
function createRoots(): { workspace: string; scratchRoot: string } {
	return {
		workspace: temporaryFolder('dialecte-prune-clone-'),
		scratchRoot: temporaryFolder('dialecte-scratch-root-'),
	}
}

/** A clone whose rehearsal is the test's own process, its marker naming a hand-over no lot owns. */
function cloneOfARunningRehearsal(): Arranged {
	const roots = createRoots()
	const handover = join(roots.workspace, 'handover')
	addRehearsalFolder({
		scratchRoot: roots.scratchRoot,
		name: CLONE_NAME,
		pid: process.pid,
		handover,
	})
	const kept = `its rehearsal still runs: pid ${process.pid}`
	return { ...roots, kept, processes: [] }
}

function cloneWithoutMarker(): Arranged {
	const roots = createRoots()
	addRehearsalFolderWithMarker({
		scratchRoot: roots.scratchRoot,
		name: CLONE_NAME,
		marker: undefined,
	})
	const kept = 'no rehearsal marker: not made by this cli, or still starting'
	return { ...roots, kept, processes: [] }
}

/** A dead rehearsal's clone, its marker naming the folder of a store lot kept on purpose. */
function cloneOfAKeptLot(): Arranged {
	const lot = landingLotOf()
	writeKeepLine({ lotFolder: lot.lotFolder })
	const scratchRoot = temporaryFolder('dialecte-scratch-root-')
	addRehearsalFolder({ scratchRoot, name: CLONE_NAME, pid: deadPid(), handover: lot.lotFolder })
	return { workspace: lot.workspace.workspace, scratchRoot, kept: keptTextOf(), processes: [] }
}

function cloneWhenProcessesAreNotListed(): Arranged {
	const roots = createRoots()
	const handover = join(roots.workspace, 'handover')
	addRehearsalFolder({
		scratchRoot: roots.scratchRoot,
		name: CLONE_NAME,
		pid: deadPid(),
		handover,
	})
	return { ...roots, kept: PROCESSES_UNKNOWN, processes: PROCESSES_UNKNOWN }
}

describe(
	'worktree prune --json: the kind of a keep of a rehearsal clone',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each([
			{
				name: 'a rehearsal that still runs -> inUse',
				arrange: cloneOfARunningRehearsal,
				keepKind: 'inUse',
			},
			{ name: 'a clone with no marker -> unread', arrange: cloneWithoutMarker, keepKind: 'unread' },
			{ name: 'a clone of a kept lot -> lot', arrange: cloneOfAKeptLot, keepKind: 'lot' },
			{
				name: 'processes that cannot be listed -> processesUnknown',
				arrange: cloneWhenProcessesAreNotListed,
				keepKind: 'processesUnknown',
			},
		])('$name', async ({ arrange, keepKind }) => {
			const { workspace, scratchRoot, kept, processes } = arrange()
			const clone = join(scratchRoot, CLONE_NAME)

			const items = await worktreePruneJsonItemsOf({
				workspace,
				scratchRoot,
				listProcesses: function listed() {
					return processes
				},
			})

			expect(items.filter((item) => item.kind === 'rehearsal clone')).toEqual([
				{ kind: 'rehearsal clone', name: clone, kept, keepKind },
			])
		})
	},
)
