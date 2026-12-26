/**
 * Landed lots of a scratch store, and the start of a new lot beside them with each of its seams recorded. Nothing here
 * reads the sweep itself: a case about what a verb leaves alone runs on the lot base too.
 */
import {
	appendFileSync,
	chmodSync,
	existsSync,
	mkdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'

import { startLot } from '../src/commands/lot-start.ts'
import {
	SWEEP_FAILED,
	SWEEP_LEFT_REASON,
	SWEEP_LINE,
	SWEEP_REASON_COUNT,
	SWEEP_LOCK_FILE,
	SWEEP_SKIPPED,
} from '../src/lib/cleanup/sweep-settled.constants.ts'
import { fillMessage } from '../src/lib/knowledge/standard/fill-message.ts'
import { processStartTime } from '../src/lib/process-start-time.ts'
import { STORE_FILES } from '../src/lib/store/store.constants.ts'
import { briefWith } from './brief-workspace.ts'
import { AGED, DIRTY_NOTE, DIRTY_NOTE_TEXT, HIDDEN_EDIT_TEXT } from './landing-lot.constants.ts'
import { addLandingLot, landingLotOf, writeLandedFact } from './landing-lot.ts'
import { headOf, landingHostOf, mergeOnOrigin } from './landing-repository.ts'
import { entriesOf } from './lot-start-workspace.ts'
import { otherLivePid } from './other-live-pid.ts'
import { git } from './scratch-repository.ts'
import { createFakeNodeModules, createRecordingSpawner } from './worktree-pool.ts'

import type { StartSeams } from '../src/commands/lot-start.types.ts'
import type { CommandResult } from '../src/lib/command-result.types.ts'
import type { Transition } from '../src/lib/store/store.types.ts'
import type { ProcessFolder } from '../src/lib/worktree/worktree.types.ts'
import type { LandingLot } from './landing-lot.types.ts'

/** `pattern` ignored in the repository `root` belongs to, and in each of its worktrees. */
export function excludeIn(params: { root: string; pattern: string }): void {
	const { root, pattern } = params
	const common = git({ root, args: ['rev-parse', '--path-format=absolute', '--git-common-dir'] })
	appendFileSync(join(common.trim(), 'info', 'exclude'), `${pattern}\n`)
}

/** The lot's worktree left dirty, holding a fake node_modules marked with the lot's name. */
export function dirtyWithNodeModules(lot: LandingLot): void {
	excludeIn({ root: lot.workspace.repository, pattern: 'node_modules' })
	writeFileSync(join(lot.worktree, DIRTY_NOTE), DIRTY_NOTE_TEXT)
	createFakeNodeModules({ folder: join(lot.worktree, 'node_modules'), marker: lot.name })
}

/** `lot` squash-merged and landed, its worktree dirty with a node_modules. */
export function settledDirty(lot: LandingLot): LandingLot {
	mergeOnOrigin({ repository: lot.repository, how: 'squash' })
	writeLandedFact({ lot, tip: lot.tip })
	dirtyWithNodeModules(lot)
	return lot
}

/** `path`, tracked in the worktree, marked with the `update-index` argument `flag`, then changed. */
export function changeHidden(params: {
	worktree: string
	path: string
	flag: string
	/** What stands where the file was. */
	change: 'edited' | 'absent' | 'a dangling link'
}): void {
	const { worktree, path, flag, change } = params
	git({ root: worktree, args: ['update-index', flag, path] })
	const file = join(worktree, path)
	rmSync(file)
	if (change === 'edited') writeFileSync(file, HIDDEN_EDIT_TEXT)
	if (change === 'a dangling link') symlinkSync('nowhere', file)
}

/** `lot` with one more commit tracking `path` in its worktree, an ignored folder's file too. */
export function trackedIn(params: { lot: LandingLot; path: string }): LandingLot {
	const { lot, path } = params
	const file = join(lot.worktree, path)
	mkdirSync(dirname(file), { recursive: true })
	writeFileSync(file, 'tracked\n')
	git({ root: lot.worktree, args: ['add', '-f', path] })
	git({ root: lot.worktree, args: ['commit', '-qm', `feat: ${path}`] })
	return { ...lot, tip: headOf(lot.worktree) }
}

/** What stands of a dirty settled lot's worktree. */
export function standingOf(lot: LandingLot) {
	const note = join(lot.worktree, DIRTY_NOTE)
	return {
		note: existsSync(note) ? readFileSync(note, 'utf8') : undefined,
		nodeModules: existsSync(join(lot.worktree, 'node_modules')),
	}
}

/** A lot squash-merged on origin, its landed fact written at `LANDING_NOW`. */
export function landedLotOf(): LandingLot {
	const lot = landingLotOf()
	mergeOnOrigin({ repository: lot.repository, how: 'squash' })
	writeLandedFact({ lot, tip: lot.tip })
	return lot
}

/** A second lot of the same store, `0002-repo-y`, its transitions after the first given. */
export function targetOf(params: { lot: LandingLot; later: Transition[] }): LandingLot {
	return addLandingLot({
		lot: params.lot,
		name: '0002-repo-y',
		branch: 'feat/y',
		later: params.later,
	})
}

/** The folder that holds `.worktrees`: the one whose volume the floor reads. */
export function workspaceOf(lot: LandingLot): string {
	return realpathSync(lot.workspace.workspace)
}

/** The seams of a start, what each was asked recorded. */
export function startSeamsOf(params: { free: number | undefined; processes: ProcessFolder[] }) {
	const { spawner, calls } = createRecordingSpawner()
	const asked: string[] = []
	const listed: number[] = []
	const seams: StartSeams = {
		host: landingHostOf({}).host,
		spawner,
		listProcesses: function listProcesses() {
			listed.push(1)
			return params.processes
		},
		scratchRoots: [],
		diskFree: function diskFree({ path }) {
			asked.push(realpathSync(path))
			return params.free
		},
	}
	return { seams, calls, asked, listed }
}

/** The start of a new lot `name`, on a scope no other lot holds, in the workspace of `lot`. */
export function startBeside(params: {
	lot: LandingLot
	seams: StartSeams
	name: string
	extra: string[]
}): CommandResult {
	const { workspace } = params.lot
	const scope = [`src/${params.name}.ts`]
	const briefPath = join(workspace.briefFolder, `${params.name}.json`)
	const brief = briefWith({
		feature: params.name,
		branch: `feat/${params.name}`,
		scope,
		lots: [{ paths: scope, message: `feat: ${params.name}` }],
	})
	writeFileSync(briefPath, `${JSON.stringify(brief, null, 2)}\n`)
	return startLot({
		cwd: workspace.workspace,
		argv: [briefPath, ...params.extra],
		now: AGED,
		seams: params.seams,
	})
}

/** A `--json` start of a new lot beside `lot`: its exit code, its object's keys and `sweepSkipped`, the lot folders. */
export function jsonStartOf(lot: LandingLot) {
	const { seams } = startSeamsOf({ free: 100 * 1024 ** 3, processes: [] })
	const result = startBeside({ lot, seams, name: 'lot-b', extra: ['--json'] })
	const json = JSON.parse(result.output) as Record<string, unknown>
	return {
		exitCode: result.exitCode,
		keys: Object.keys(json).sort(),
		sweepSkipped: json.sweepSkipped,
		lots: lotsOf(lot).length,
	}
}

/** The lot folders of the store. */
export function lotsOf(lot: LandingLot): string[] {
	return entriesOf(lot.workspace.store).filter((name) => /^\d/.test(name))
}

/** The output's lines that speak of a sweep. */
export function sweepLinesOf(result: CommandResult): string[] {
	return result.output.split('\n').filter((line) => /^(swept |sweep: )/.test(line))
}

/** The sweep lock of the lot's store held by another live process; the one line a verb then prints. */
export function heldSweepLockOf(lot: LandingLot): string {
	const pid = otherLivePid()
	writeFileSync(
		join(lot.workspace.store, SWEEP_LOCK_FILE),
		`${pid}\n${processStartTime(pid) ?? ''}\n`,
	)
	return fillMessage({ template: SWEEP_SKIPPED, values: { n: String(pid) } })
}

/** The sweep lock of the lot's store made unreadable, so that the sweep fails; the one line a verb then prints. */
export function unreadableSweepLockOf(lot: LandingLot): string {
	const path = join(realpathSync(lot.workspace.store), SWEEP_LOCK_FILE)
	writeFileSync(path, 'x\n')
	chmodSync(path, 0o000)
	const message = `EACCES: permission denied, open '${path}'`
	return fillMessage({ template: SWEEP_FAILED, values: { message } })
}

/** What `lot close --json` prints of the lot it names, and closes. */
export function closedArrayOf(named: LandingLot): unknown[] {
	const landed = `landed on main at ${named.tip.slice(0, 12)}: its tip is on main`
	return [{ handover: named.name, closed: true, landed }]
}

/** The summary line of two lots, one closed and one left for `reason`, none counted outside the engine. */
export function oneLeft(reason: string): string {
	const reasons = fillMessage({ template: SWEEP_REASON_COUNT, values: { count: '1', reason } })
	return fillMessage({ template: SWEEP_LINE, values: { n: '2', c: '1', m: '1', reasons, o: '0' } })
}

/** The lot's identity with `fields` over its own: the store publishes it read-only. */
export function rewriteIdentity(params: { lot: LandingLot; fields: Record<string, string> }): void {
	const file = join(params.lot.lotFolder, STORE_FILES.identity)
	const identity = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
	chmodSync(file, 0o644)
	writeFileSync(file, JSON.stringify({ ...identity, ...params.fields }))
}

/** A landed lot, and a second lot of its store whose identity holds no time of the store. */
export function besideDamaged(): { lot: LandingLot; left: { lot: string; reason: string } } {
	const lot = landedLotOf()
	const damaged = targetOf({ lot, later: [] })
	rewriteIdentity({ lot: damaged, fields: { created: 'never' } })
	const reason = fillMessage({
		template: SWEEP_LEFT_REASON,
		values: { lotFolder: damaged.lotFolder },
	})
	return { lot, left: { lot: damaged.name, reason } }
}
