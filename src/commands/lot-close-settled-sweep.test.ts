/**
 * `lot close <lot>` sweeps the store's other settled lots after its own targets: working, failed and unmerged lots
 * stay, the exit code and the `--json` array are the named targets' alone, and a sweep that cannot run says so once.
 * A worktree the sweep keeps gives its `node_modules` back only when its uncommitted files alone keep it.
 */
import { existsSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

import { ENOUGH } from '../../test/disk-floor.constants.ts'
import { AGED, DIRTY_NOTE_TEXT } from '../../test/landing-lot.constants.ts'
import {
	addLandingLot,
	closeArgumentsOf,
	closeOutcomesOf,
	landingLotOf,
	registerLotEntry,
	writeLandedFact,
} from '../../test/landing-lot.ts'
import { commitIn, landingHostOf, mergeOnOrigin } from '../../test/landing-repository.ts'
import { pointIdentityAt } from '../../test/lot-keep-workspace.ts'
import { WORKING_PID } from '../../test/lot-prune-workspace.constants.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import {
	dirtyWithNodeModules,
	excludeIn,
	heldSweepLockOf,
	landedLotOf,
	settledDirty,
	standingOf,
	startBeside,
	startSeamsOf,
	sweepLinesOf,
	targetOf,
	unreadableSweepLockOf,
	workspaceOf,
} from '../../test/settled-lots.ts'
import { transitionOf } from '../../test/store-records.ts'
import { linesWritten, spyStreams } from '../../test/stream-spies.ts'
import { runOf, sweep } from '../../test/sweep-settled.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { MARKER_FILE } from '../../test/worktree-pool.constants.ts'
import { trashedNamesOf } from '../../test/worktree-pool.ts'
import {
	SWEEP_KIND_LABELS,
	SWEEP_LINE,
	SWEEP_REASON_COUNT,
} from '../lib/cleanup/sweep-settled.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { runLotClose } from './lot-close.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'
import type { SweptRun } from '../lib/cleanup/sweep-settled.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

/** The other landed lot closed, the unmerged one left as not settled; the named lot is not the sweep's. */
const CLOSED_ONE_ONE_LEFT = fillMessage({
	template: SWEEP_LINE,
	values: {
		n: '2',
		c: '1',
		m: '1',
		reasons: fillMessage({
			template: SWEEP_REASON_COUNT,
			values: { count: '1', reason: SWEEP_KIND_LABELS.notSettled },
		}),
		o: '0',
	},
})

afterEach(function restoreEnvironment() {
	vi.restoreAllMocks()
	vi.unstubAllEnvs()
})

/** The lot to name (`landedLotOf`) and a second landed lot the sweep should close. */
function twoLandedLots(): { named: LandingLot; other: LandingLot } {
	const named = landedLotOf()
	const other = targetOf({ lot: named, later: [] })
	mergeOnOrigin({ repository: other.repository, how: 'squash' })
	writeLandedFact({ lot: other, tip: other.tip })
	return { named, other }
}

/** `lot close <words>` from the main checkout, aged, without `--json` unless the words hold it. */
function closing(params: { lot: LandingLot; words: string[] }): CommandResult {
	const host = landingHostOf({}).host
	const given = closeArgumentsOf({ lot: params.lot, names: [], host })
	return runLotClose({ ...given, argv: params.words, now: AGED })
}

describe('lot close sweeps the other settled lots', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('`runLotClose` on a lot → the other settled lots closed; working, failed, unmerged lots untouched', () => {
		const { named, other } = twoLandedLots()
		const working = addLandingLot({ lot: named, name: '0003-repo-working', branch: 'feat/w' })
		const failed = addLandingLot({
			lot: named,
			name: '0004-repo-failed',
			branch: 'feat/f',
			later: [transitionOf({ seq: 2, state: 'failed' })],
		})
		const unmerged = addLandingLot({ lot: named, name: '0005-repo-unmerged', branch: 'feat/u' })
		registerLotEntry({ lot: unmerged })

		const result = closing({ lot: named, words: [named.name] })

		expect({
			exitCode: result.exitCode,
			stands: [named, other, working, failed, unmerged].map((lot) => existsSync(lot.worktree)),
			lines: sweepLinesOf(result),
		}).toEqual({
			exitCode: 0,
			stands: [false, false, true, true, true],
			lines: [CLOSED_ONE_ONE_LEFT],
		})
	})

	it("`runLotClose` under --json → the array of the named lot's outcome alone, the other still swept", () => {
		const { named, other } = twoLandedLots()

		const result = closing({ lot: named, words: [named.name, '--json'] })

		expect({
			exitCode: result.exitCode,
			outcomes: closeOutcomesOf(result).map((outcome) => outcome.closed),
			stands: existsSync(other.worktree),
		}).toEqual({ exitCode: 0, outcomes: [true], stands: false })
	})

	it('`runLotClose` naming nothing known → usage exit 2, nothing swept', () => {
		const { named, other } = twoLandedLots()

		const result = closing({ lot: named, words: ['0099-repo-none'] })

		expect({
			exitCode: result.exitCode,
			lines: sweepLinesOf(result),
			stands: existsSync(other.worktree),
		}).toEqual({ exitCode: 2, lines: [], stands: true })
	})

	it.each([
		{ failure: 'the sweep lock held by another process', arrange: heldSweepLockOf },
		{ failure: 'a sweep lock that cannot be read', arrange: unreadableSweepLockOf },
	])('`runLotClose`, $failure → one sweep: line, the named lot still closed', ({ arrange }) => {
		const { named, other } = twoLandedLots()
		const line = arrange(named)

		const result = closing({ lot: named, words: [named.name] })

		expect({
			exitCode: result.exitCode,
			lines: sweepLinesOf(result),
			stands: [existsSync(named.worktree), existsSync(other.worktree)],
		}).toEqual({ exitCode: 0, lines: [line], stands: [false, true] })
	})

	it.each([
		{ failure: 'the sweep lock held by another process', arrange: heldSweepLockOf },
		{ failure: 'a sweep lock that cannot be read', arrange: unreadableSweepLockOf },
	])(
		'`runLotClose` under --json, $failure → the array as it was, the sweep: line on standard error',
		({ arrange }) => {
			const { named, other } = twoLandedLots()
			const line = arrange(named)
			const { stderr } = spyStreams()

			const result = closing({ lot: named, words: [named.name, '--json'] })

			const landed = `landed on main at ${named.tip.slice(0, 12)}: its tip is on main`
			expect({
				exitCode: result.exitCode,
				outcomes: JSON.parse(result.output) as unknown,
				errors: linesWritten(stderr),
				stands: [existsSync(named.worktree), existsSync(other.worktree)],
			}).toStrictEqual({
				exitCode: 0,
				outcomes: [{ handover: named.name, closed: true, landed }],
				errors: [line],
				stands: [false, true],
			})
		},
	)
})

/** The one entry of the reclaim that trashed the node_modules of `lot`, as its producer wrote it. */
function trashedOf(lot: LandingLot) {
	const [trashed] = trashedNamesOf(join(workspaceOf(lot), '.worktrees')).filter((name) =>
		existsSync(join(workspaceOf(lot), '.worktrees', '_trash', name, MARKER_FILE)),
	)
	const line = `trashed  .worktrees/${lot.name}  node_modules -> .worktrees/_trash/${trashed}`
	return { path: realpathSync(lot.worktree), moved: true, line }
}

/** A landed lot, its worktree dirty with a node_modules. */
function dirtyLandedOf(): LandingLot {
	const lot = landedLotOf()
	dirtyWithNodeModules(lot)
	return lot
}

/** A file of node_modules a lot tracks. */
const TRACKED_MODULE = 'node_modules/own/index.js'

/** A landed lot whose branch tracks a file of node_modules, its worktree dirty with a node_modules. */
function trackedLandedOf(): LandingLot {
	const lot = landingLotOf()
	const files = { [TRACKED_MODULE]: 'export const own = 1\n' }
	const tip = commitIn({ root: lot.worktree, files, message: 'own module' })
	mergeOnOrigin({ repository: lot.repository, how: 'squash' })
	writeLandedFact({ lot, tip })
	dirtyWithNodeModules(lot)
	return lot
}

/** One sweep of the lot's store, aged, a process inside each of `worked`; the dirty worktree after it. */
function sweptOf(params: { dirty: LandingLot; worked: string[] }) {
	const { dirty, worked } = params
	const processes = worked.map((folder) => ({ pid: WORKING_PID, folder }))
	const deadline = Number.MAX_SAFE_INTEGER
	const run = runOf(sweep({ lot: dirty, now: AGED, host: undefined, processes, deadline }))
	return { ...standingOf(dirty), reclaimed: run.reclaimed }
}

describe('which kept worktree gives its node_modules back', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('`reclaimKept`, a worktree kept for its uncommitted files alone → reclaimed, and said', () => {
		const dirty = dirtyLandedOf()

		const swept = sweptOf({ dirty, worked: [] })

		const reclaimed = [trashedOf(dirty)]
		expect(swept).toEqual({ note: DIRTY_NOTE_TEXT, nodeModules: false, reclaimed })
	})

	it.each<{ why: string; arrange: (lot: LandingLot) => string[] }>([
		{
			why: 'a commit since the landing',
			arrange: function commitLater({ worktree: root }) {
				commitIn({ root, files: { 'src/later.ts': 'export const later = 1\n' }, message: 'later' })
				return []
			},
		},
		{
			why: 'another branch',
			arrange: function switchBranch({ worktree: root }) {
				git({ root, args: ['switch', '-qc', 'feat/other'] })
				return []
			},
		},
		{
			why: 'a commit only its HEAD reflog holds',
			arrange: function commitDetached({ worktree: root }) {
				git({ root, args: ['switch', '-q', '--detach'] })
				commitIn({ root, files: { 'src/lost.ts': 'export const lost = 1\n' }, message: 'lost' })
				git({ root, args: ['switch', '-q', '-'] })
				return []
			},
		},
		{
			why: 'an ignored file nothing else holds',
			arrange: function ignoreFile({ worktree: root }) {
				excludeIn({ root, pattern: 'secret.txt' })
				writeFiles({ root, files: { 'secret.txt': 'kept nowhere else\n' } })
				return []
			},
		},
		{
			why: 'a second settled lot naming it, not on its branch',
			arrange: function nameTwice(lot) {
				const second = targetOf({ lot, later: [] })
				writeLandedFact({ lot: second, tip: second.tip })
				pointIdentityAt({ lotFolder: second.lotFolder, worktree: lot.worktree })
				return []
			},
		},
		{ why: 'a process inside', arrange: ({ worktree }) => [worktree] },
	])('`reclaimKept`, a dirty worktree with $why → its node_modules kept', ({ arrange }) => {
		const lot = landedLotOf()
		const worked = arrange(lot)
		dirtyWithNodeModules(lot)

		expect(sweptOf({ dirty: lot, worked })).toEqual({
			note: DIRTY_NOTE_TEXT,
			nodeModules: true,
			reclaimed: [],
		})
	})

	it('`reclaimKept`, a dirty and locked worktree → its node_modules kept', () => {
		// guard: the worktree's own keep and the reclaim's both read the lock
		const lot = dirtyLandedOf()
		git({ root: lot.worktree, args: ['worktree', 'lock', lot.worktree] })

		expect(sweptOf({ dirty: lot, worked: [] })).toEqual({
			note: DIRTY_NOTE_TEXT,
			nodeModules: true,
			reclaimed: [],
		})
	})

	it.each<{ what: string; arrange: () => LandingLot }>([
		{
			what: 'untracked and not ignored',
			arrange: function unignored() {
				const lot = dirtyLandedOf()
				writeFiles({ root: lot.worktree, files: { '.gitignore': '!node_modules\n' } })
				return lot
			},
		},
		{
			what: 'tracked and modified',
			arrange: function modified() {
				const lot = trackedLandedOf()
				writeFiles({ root: lot.worktree, files: { [TRACKED_MODULE]: 'changed\n' } })
				return lot
			},
		},
		{
			what: 'tracked and renamed out of it',
			arrange: function renamed() {
				const lot = trackedLandedOf()
				git({ root: lot.worktree, args: ['mv', TRACKED_MODULE, 'src/moved.js'] })
				return lot
			},
		},
	])('`reclaimKept`, uncommitted work in node_modules, $what → kept', ({ arrange }) => {
		expect(sweptOf({ dirty: arrange(), worked: [] })).toEqual({
			note: DIRTY_NOTE_TEXT,
			nodeModules: true,
			reclaimed: [],
		})
	})

	it('lot start, lot start --json, lot close --json → the reclaim in one line, or in `swept`', () => {
		const text = dirtyLandedOf()
		const json = dirtyLandedOf()
		const named = landedLotOf()
		const beside = settledDirty(targetOf({ lot: named, later: [] }))
		const { stderr } = spyStreams()
		const start = { name: 'lot-b', seams: startSeamsOf({ free: ENOUGH, processes: [] }).seams }

		const said = startBeside({ lot: text, ...start, extra: [] }).output.split('\n')
		const { swept } = JSON.parse(
			startBeside({ lot: json, ...start, extra: ['--json'] }).output,
		) as {
			swept: SweptRun
		}
		closing({ lot: named, words: [named.name, '--json'] })

		expect({
			text: said[1],
			json: swept.reclaimed,
			close: linesWritten(stderr)[1],
		}).toEqual({
			text: trashedOf(text).line,
			json: [trashedOf(json)],
			close: trashedOf(beside).line,
		})
	})
})
