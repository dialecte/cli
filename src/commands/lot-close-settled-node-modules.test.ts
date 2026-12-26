/**
 * A settled lot's worktree that stays gives back its `node_modules`: trashed, never parked, its recent git activity
 * aside; every other keep rule stands, and nothing else of the worktree moves. `worktree prune --reclaim`, which names
 * no settled worktree, decides as before. A tracked path a flag hides from `git status` keeps its worktree whole while
 * the path is on disk.
 */
import { chmodSync, existsSync, readFileSync, realpathSync } from 'node:fs'
import { basename, join } from 'node:path'

import {
	AGED,
	DIRTY_NOTE_TEXT,
	HIDDEN_EDIT_TEXT,
	LANDING_LOT_FILE,
} from '../../test/landing-lot.constants.ts'
import {
	addLandingLot,
	closeArgumentsOf,
	closeOutcomesOf,
	registerLotEntry,
} from '../../test/landing-lot.ts'
import { landingHostOf } from '../../test/landing-repository.ts'
import {
	addReclaimWorktree,
	ageEverything,
	createReclaimWorkspace,
	gitFolderOf,
	touchGitFile,
} from '../../test/reclaim-workspace.ts'
import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import {
	changeHidden,
	dirtyWithNodeModules,
	landedLotOf,
	settledDirty,
	standingOf,
	targetOf,
	trackedIn,
	workspaceOf,
} from '../../test/settled-lots.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { MARKER_FILE, POOL_COMMAND_CASE_MS } from '../../test/worktree-pool.constants.ts'
import { createRecordingSpawner, poolEntriesOf, trashedNamesOf } from '../../test/worktree-pool.ts'
import { registerHandover } from '../lib/handover/handover-store.ts'
import { executeReclaim, planReclaim } from '../lib/worktree/prune-worktrees.ts'
import { RECLAIM_KEEP_REASONS } from '../lib/worktree/worktree.constants.ts'
import { runLotClose } from './lot-close.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { BriefWorkspace } from '../../test/brief-workspace.types.ts'
import type { LandingLot } from '../../test/landing-lot.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { ProcessFolder, ReclaimItem, ReclaimPlan } from '../lib/worktree/worktree.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The pid of the process a case says works in a worktree. */
const LIVE_PID = 4242

/** The files and links of a fake node_modules with no marker. */
const FAKE_NODE_MODULES_FILES = 6

/** The cutoff of the reclaim cases: git activity in the last two days keeps a worktree. */
const OLDER_THAN_DAYS = 2

/** `lot close <named>` from the main checkout, aged, the processes those given. */
function closing(params: { named: LandingLot; processes: ProcessFolder[] }): CommandResult {
	const host = landingHostOf({}).host
	const given = closeArgumentsOf({ lot: params.named, names: [params.named.name], host })
	return runLotClose({
		...given,
		now: AGED,
		listProcesses: function listed() {
			return params.processes
		},
	})
}

/** The markers of the folders in the workspace's trash that hold one, sorted. */
function trashedMarkersOf(workspaceFolder: string): string[] {
	const worktreesFolder = join(workspaceFolder, '.worktrees')
	return trashedNamesOf(worktreesFolder)
		.map((name) => join(worktreesFolder, '_trash', name, MARKER_FILE))
		.filter((path) => existsSync(path))
		.map((path) => readFileSync(path, 'utf8'))
		.sort()
}

describe('lot close reclaims a settled lot’s node_modules', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('lot close, a settled lot’s dirty aged worktree → its node_modules trashed, the worktree kept', () => {
		const named = landedLotOf()
		const dirty = settledDirty(targetOf({ lot: named, later: [] }))
		const unlanded = addLandingLot({ lot: named, name: '0003-repo-unlanded', branch: 'feat/u' })
		registerLotEntry({ lot: unlanded })
		dirtyWithNodeModules(unlanded)

		const result = closing({ named, processes: [] })

		expect({
			exitCode: result.exitCode,
			outcomes: closeOutcomesOf(result).map((outcome) => outcome.closed),
			dirty: standingOf(dirty),
			unlanded: standingOf(unlanded),
			trashed: trashedMarkersOf(workspaceOf(named)),
		}).toEqual({
			exitCode: 0,
			outcomes: [true],
			dirty: { note: DIRTY_NOTE_TEXT, nodeModules: false },
			unlanded: { note: DIRTY_NOTE_TEXT, nodeModules: true },
			trashed: [dirty.name],
		})
	})

	it('lot close, a process inside one of two settled dirty worktrees → its node_modules kept, the other’s trashed', () => {
		const named = landedLotOf()
		const idle = settledDirty(targetOf({ lot: named, later: [] }))
		const worked = settledDirty(
			addLandingLot({ lot: named, name: '0003-repo-z', branch: 'feat/z' }),
		)

		const result = closing({ named, processes: [{ pid: LIVE_PID, folder: worked.worktree }] })

		expect({
			exitCode: result.exitCode,
			idle: standingOf(idle),
			worked: standingOf(worked),
			trashed: trashedMarkersOf(workspaceOf(named)),
		}).toEqual({
			exitCode: 0,
			idle: { note: DIRTY_NOTE_TEXT, nodeModules: false },
			worked: { note: DIRTY_NOTE_TEXT, nodeModules: true },
			trashed: [idle.name],
		})
	})
})

/** The keep of a worktree whose one hidden path is `path`. */
function hiddenKeepOf(path: string): string {
	return `1 path(s) hidden from git status, first: ${path}`
}

/** A tracked file of an installed package: ignored, yet committed. */
const TRACKED_PACKAGE_FILE = 'node_modules/tracked.js'

const FLAGS = ['--skip-worktree', '--assume-unchanged']

describe('a path hidden from git status', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each([
		{ flag: '--skip-worktree', change: 'edited' as const },
		{ flag: '--assume-unchanged', change: 'edited' as const },
		{ flag: '--assume-unchanged', change: 'a dangling link' as const },
	])('`lot close` and its sweep, $flag then $change → both worktrees kept', ({ flag, change }) => {
		const named = landedLotOf()
		const other = settledDirty(targetOf({ lot: named, later: [] }))
		const otherFile = `src/${other.name}.ts`
		changeHidden({ worktree: named.worktree, path: LANDING_LOT_FILE, flag, change })
		changeHidden({ worktree: other.worktree, path: otherFile, flag, change })

		const result = closing({ named, processes: [] })

		expect({
			named: closeOutcomesOf(result).map((outcome) => outcome.kept),
			stands: [named, other].map((lot) => existsSync(lot.worktree)),
			nodeModules: standingOf(other).nodeModules,
		}).toEqual({
			named: [hiddenKeepOf(LANDING_LOT_FILE)],
			stands: [true, true],
			nodeModules: true,
		})
	})

	it.each(FLAGS)('the reclaim, %s on an edited node_modules file → node_modules kept', (flag) => {
		const named = landedLotOf()
		const committed = trackedIn({
			lot: targetOf({ lot: named, later: [] }),
			path: TRACKED_PACKAGE_FILE,
		})
		const hidden = settledDirty(committed)
		const path = TRACKED_PACKAGE_FILE
		changeHidden({ worktree: hidden.worktree, path, flag, change: 'edited' })

		closing({ named, processes: [] })

		const file = join(hidden.worktree, path)
		expect({
			edit: existsSync(file) ? readFileSync(file, 'utf8') : undefined,
			trashed: trashedMarkersOf(workspaceOf(named)),
		}).toEqual({ edit: HIDDEN_EDIT_TEXT, trashed: [] })
	})

	it('`lot close`, a flagged file absent from disk (a sparse checkout) → the worktree goes', () => {
		const named = landedLotOf()
		const flag = '--skip-worktree'
		changeHidden({ worktree: named.worktree, path: LANDING_LOT_FILE, flag, change: 'absent' })

		const result = closing({ named, processes: [] })

		expect({
			closed: closeOutcomesOf(result).map((outcome) => outcome.closed),
			stands: existsSync(named.worktree),
		}).toEqual({ closed: [true], stands: false })
	})

	it('`lot close`, a flagged path that cannot be read → kept, the read named', () => {
		const named = landedLotOf()
		const flag = '--skip-worktree'
		changeHidden({ worktree: named.worktree, path: LANDING_LOT_FILE, flag, change: 'edited' })
		const folder = join(named.worktree, 'src')
		chmodSync(folder, 0o000)

		const result = closing({ named, processes: [] })
		if (existsSync(folder)) chmodSync(folder, 0o755)

		expect(closeOutcomesOf(result).map((outcome) => outcome.kept)).toEqual([
			`EACCES: permission denied, lstat '${join(named.worktree, LANDING_LOT_FILE)}'`,
		])
	})
})

/** A plan of the workspace with no live process; `settled` names the worktrees of settled lots. */
function settledPlanOf(params: { workspace: BriefWorkspace; settled: string[] }): ReclaimPlan {
	return planReclaim({
		...idleArguments(params.workspace),
		settled: new Set(params.settled),
	})
}

/** The arguments of a plan of the workspace that names no settled worktree. */
function idleArguments(workspace: BriefWorkspace): Parameters<typeof planReclaim>[0] {
	return {
		workspace: workspace.workspace,
		now: new Date(),
		olderThanDays: OLDER_THAN_DAYS,
		listProcesses: function none() {
			return []
		},
		scratchRoots: [],
	}
}

/** The execution of `plan`, `settled` named again, the processes those given. */
function execute(params: {
	workspace: BriefWorkspace
	plan: ReclaimPlan
	settled: string[]
	processes: ProcessFolder[]
}): void {
	executeReclaim({
		plan: params.plan,
		workspace: params.workspace.workspace,
		now: new Date(),
		spawner: createRecordingSpawner().spawner,
		listProcesses: function listed() {
			return params.processes
		},
		scratchRoots: [],
		settled: new Set(params.settled),
	})
}

/** The plan's items but the main checkouts', by folder name. */
function worktreeItemsOf(plan: ReclaimPlan): Record<string, ReclaimItem> {
	return Object.fromEntries(
		plan.items
			.filter((item) => item.worktree !== item.repository)
			.map((item) => [basename(item.worktree), item]),
	)
}

/** A git write in the worktree a day ago: activity after the cutoff. */
function touch(worktree: string): void {
	touchGitFile({ gitFolder: gitFolderOf(worktree), file: 'index', days: 1 })
}

describe('reclaim of the settled worktrees', { timeout: POOL_COMMAND_CASE_MS }, () => {
	it('`whyKeepReclaimed`, a settled worktree with recent git activity → not kept for that alone; locked, still kept', () => {
		const workspace = createReclaimWorkspace()
		const active = addReclaimWorktree({ workspace, name: '0001-repo-active' })
		const locked = addReclaimWorktree({ workspace, name: '0002-repo-locked' })
		git({ root: workspace.repository, args: ['worktree', 'lock', locked] })
		ageEverything({ workspace })
		touch(active)
		touch(locked)

		const items = worktreeItemsOf(settledPlanOf({ workspace, settled: [active, locked] }))

		expect(items).toMatchObject({
			'0001-repo-active': { action: 'trash' },
			'0002-repo-locked': { action: 'keep', reason: RECLAIM_KEEP_REASONS.locked },
		})
	})

	it('`whyKeepReclaimed`, a settled worktree a pending hand-over names → still kept, naming the hand-over', () => {
		const workspace = createReclaimWorkspace()
		const free = addReclaimWorktree({ workspace, name: '0001-repo-free' })
		const handed = addReclaimWorktree({ workspace, name: '0002-repo-handed' })
		const handover = registerHandover({
			root: handed,
			folder: realpathSync(temporaryFolder('dialecte-handover-')),
			branch: 'feat/handed',
			now: new Date(),
		})
		ageEverything({ workspace })
		touch(handed)

		const items = worktreeItemsOf(settledPlanOf({ workspace, settled: [free, handed] }))

		expect(items).toMatchObject({
			'0001-repo-free': { action: 'trash' },
			'0002-repo-handed': {
				action: 'keep',
				reason: RECLAIM_KEEP_REASONS.handover
					.replace('{name}', handover)
					.replace('{state}', 'pending'),
			},
		})
	})

	it('`decideReclaim`, a settled worktree whose lock key matches main → node_modules trashed, not parked', () => {
		const workspace = createReclaimWorkspace()
		const settled = addReclaimWorktree({ workspace, name: '0001-repo-settled', marker: 'settled' })
		ageEverything({ workspace })

		const plan = settledPlanOf({ workspace, settled: [settled] })
		const planned = worktreeItemsOf(plan)['0001-repo-settled']
		execute({ workspace, plan, settled: [settled], processes: [] })

		expect({
			action: planned?.action,
			files: planned?.files,
			nodeModules: existsSync(join(settled, 'node_modules')),
			parked: poolEntriesOf(join(workspace.workspace, '.worktrees')),
			trashed: trashedMarkersOf(workspace.workspace),
		}).toEqual({
			action: 'trash',
			// the marker file beside the fake packages
			files: FAKE_NODE_MODULES_FILES + 1,
			nodeModules: false,
			parked: [],
			trashed: ['settled'],
		})
	})

	it('`executeReclaim`, settled and recently active at the move → trashed; a process inside keeps it', () => {
		const workspace = createReclaimWorkspace()
		const active = addReclaimWorktree({ workspace, name: '0001-repo-active', marker: 'active' })
		const worked = addReclaimWorktree({ workspace, name: '0002-repo-worked', marker: 'worked' })
		ageEverything({ workspace })
		const settled = [active, worked]
		const plan = settledPlanOf({ workspace, settled })
		touch(active)
		touch(worked)

		execute({ workspace, plan, settled, processes: [{ pid: LIVE_PID, folder: worked }] })

		expect({
			active: existsSync(join(active, 'node_modules')),
			worked: existsSync(join(worked, 'node_modules')),
			trashed: trashedMarkersOf(workspace.workspace),
		}).toEqual({ active: false, worked: true, trashed: ['active'] })
	})

	it('`planReclaim` given the settled worktrees → only those planned; an open lot’s throwaway not listed', () => {
		const workspace = createReclaimWorkspace()
		const settled = addReclaimWorktree({ workspace, name: '0001-repo-settled', lot: 'committed' })
		addReclaimWorktree({ workspace, name: '0002-repo-open', lot: 'working' })
		addReclaimWorktree({ workspace, name: '0002-repo-open-round-1', merged: false })
		addReclaimWorktree({ workspace, name: '0003-repo-idle' })
		ageEverything({ workspace })

		const plan = settledPlanOf({ workspace, settled: [settled] })

		expect(Object.keys(worktreeItemsOf(plan))).toEqual(['0001-repo-settled'])
	})

	it('`ReclaimContext` naming no settled worktree → worktree prune reclaims by its idle rules as before', () => {
		// guard: an absent set waives no rule and turns no park into a trash
		const workspace = createReclaimWorkspace()
		addReclaimWorktree({ workspace, name: '0001-repo-idle' })
		const active = addReclaimWorktree({ workspace, name: '0002-repo-active' })
		ageEverything({ workspace })
		touch(active)

		const items = worktreeItemsOf(planReclaim(idleArguments(workspace)))

		expect(items).toMatchObject({
			'0001-repo-idle': { action: 'park' },
			'0002-repo-active': {
				action: 'keep',
				reason: expect.stringContaining(RECLAIM_KEEP_REASONS.activity.split('{')[0]),
			},
		})
	})
})
