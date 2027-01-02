/**
 * Production changed after the last edit station ended: the whole difference between the tree that station handed over
 * and the tree now, each file judged by its own package. It is compared only at one lot base: at another one the
 * difference would mix the base branch's work with the lot's.
 */
import { existsSync } from 'node:fs'
import { join, posix } from 'node:path'

import { firstLineOf } from '../error-reason.ts'
import { startOf, startsOf } from '../events/paired-key.ts'
import { readEvents } from '../events/read-events.ts'
import { STATE_EXCLUDED_PATTERN } from '../gate-records/gate-records.constants.ts'
import { computeStateTree } from '../gate-records/state-hash.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { PACKAGE_MANIFEST_FILE } from '../package-json.constants.ts'
import { readPackageJson } from '../package-json.ts'
import { readPackageDeclaration } from '../tdd/package-declaration.ts'
import { resolveTddBase } from '../tdd/tdd-base.ts'
import { isPackageTestCode, readSyncOutputs } from '../tdd/tdd-files.ts'
import { LOT_FILE_PATTERN } from '../worktree/worktree.constants.ts'
import { damagedReasonOf, heldTreeOf } from './last-end.ts'
import { readLotStateInput, registryOfLotFolder } from './lot-records.ts'
import { EDIT_STATIONS } from './next-station.constants.ts'
import { runningStart } from './next-station.ts'
import {
	DRIFT_BASE_LINES,
	DRIFT_COMMIT_LENGTH,
	DRIFT_UNCHECKED_REASONS,
	PRODUCTION_DRIFT_LINES,
} from './production-drift.constants.ts'
import { kindOfFile, outsideGenerators, readContents } from './read-drift.ts'
import { LAST_END_LINES } from './station-check.constants.ts'
import { treeDiffOf } from './station-issues.ts'
import { FREE_FILE_PATTERN } from './station-kind-refusal.constants.ts'
import { walkStationOf } from './station-order.ts'
import { readStationRecords } from './station-records.ts'
import { STORE_FILES } from './store.constants.ts'

import type { LotEvent } from '../events/event.types.ts'
import type { TddBase } from '../tdd/tdd.types.ts'
import type {
	DriftAnchor,
	DriftEnds,
	DriftPackage,
	ProductionDrift,
} from './production-drift.types.ts'

/** The lot base of the worktree as it is now; undefined when it cannot be read. */
export function lotBaseNowOf(params: { worktree: string }): TddBase | undefined {
	const { worktree } = params
	try {
		const base = resolveTddBase({ root: worktree, packageJson: readPackageJson(worktree) })
		return 'failure' in base ? undefined : base
	} catch {
		return undefined
	}
}

/**
 * What a `red` of the lot whose worktree is `worktree` may say of production: refused when it changed since the last
 * edit station ended, unchecked when that cannot be told (a read that fails too), else clear.
 */
export function productionDriftOf(params: {
	lotFolder: string
	worktree: string
	verb: string
}): ProductionDrift {
	const { lotFolder, worktree, verb } = params
	let before: string = DRIFT_BASE_LINES.notRead
	let now: string = DRIFT_BASE_LINES.notRead
	/** The comparison not made, for `reason`. */
	function unchecked(reason: string): ProductionDrift {
		const values = { reason, before, now }
		const mark = fillMessage({ template: PRODUCTION_DRIFT_LINES.mark, values })
		const line = fillMessage({
			template: PRODUCTION_DRIFT_LINES.unchecked,
			values: { verb, mark },
		})
		return { kind: 'unchecked', line, mark }
	}
	try {
		if (isEditStationOpen({ lotFolder })) return { kind: 'clear' }
		const { events, damaged } = readEvents({ file: join(lotFolder, STORE_FILES.events) })
		const { anchor, moved } = endsOf({ worktree, events })
		const base = lotBaseNowOf({ worktree })
		before = shortBaseOf(anchor?.end.lotBase)
		now = base === undefined ? DRIFT_BASE_LINES.notRead : shortBaseOf(base.commit)
		const damagedReason = damagedReasonOf({ damaged })
		if (anchor === undefined && damagedReason !== undefined) return unchecked(damagedReason)
		if (moved !== undefined) return unchecked(reasonOf({ name: 'baseMoved', run: moved }))
		if (anchor === undefined) return { kind: 'clear' }
		const { end } = anchor
		const run = String(end.run)
		if (typeof end.lotBase !== 'string') return unchecked(reasonOf({ name: 'noBase', run }))
		if (base === undefined) return unchecked(DRIFT_UNCHECKED_REASONS.baseUnread)
		if (base.commit !== end.lotBase) return unchecked(reasonOf({ name: 'otherBase', run }))
		const values = { run, at: end.at }
		if (typeof end.stateTree !== 'string')
			return unchecked(fillMessage({ template: LAST_END_LINES.noTree, values }))
		if (!('held' in heldTreeOf({ root: worktree, tree: end.stateTree })))
			return unchecked(fillMessage({ template: LAST_END_LINES.treeGone, values }))
		const lines = refusalLinesOf({ worktree, verb, anchor, tree: end.stateTree, base })
		if (lines !== undefined) return { kind: 'refused', lines }
		return damagedReason === undefined ? { kind: 'clear' } : unchecked(damagedReason)
	} catch (error) {
		const values = { problem: firstLineOf(error) }
		return unchecked(fillMessage({ template: DRIFT_UNCHECKED_REASONS.readFailed, values }))
	}
}

function reasonOf(params: { name: 'otherBase' | 'baseMoved' | 'noBase'; run: string }): string {
	const values = { run: params.run }
	return fillMessage({ template: DRIFT_UNCHECKED_REASONS[params.name], values })
}

function shortBaseOf(commit: unknown): string {
	return typeof commit === 'string'
		? commit.slice(0, DRIFT_COMMIT_LENGTH)
		: DRIFT_BASE_LINES.notRecorded
}

function isEditStationName(name: unknown): boolean {
	return EDIT_STATIONS.some((edit) => edit === walkStationOf(String(name)))
}

/**
 * True while the lot's running station is an edit one, by its walk name (`implementer-strong` is an implementer): that
 * work is the station's own.
 */
function isEditStationOpen(params: { lotFolder: string }): boolean {
	const { lotFolder } = params
	const input = readLotStateInput({ lotFolder, registry: registryOfLotFolder(lotFolder) })
	if (input === undefined) return false
	const running = runningStart(readStationRecords({ lotFolder, input }).timeline)
	return running !== null && isEditStationName(running.station)
}

/**
 * The anchor is the last end of an edit station that has a start, changed something and stayed on one lot base. A run
 * that changed nothing is passed over in silence; one the base moved under is named.
 */
function endsOf(params: { worktree: string; events: LotEvent[] }): DriftEnds {
	const { worktree, events } = params
	const starts = startsOf({ events })
	let moved: string | undefined
	for (let index = events.length - 1; index >= 0; index--) {
		const end = events[index]
		if (end.kind !== 'station.end' || !isEditStationName(end.station)) continue
		const start = startOf({ starts, event: end })
		if (start === undefined || !changedSomething({ worktree, start, end })) continue
		if (start.lotBase === end.lotBase)
			return { anchor: { end, later: events.slice(index + 1) }, moved }
		moved ??= String(end.run)
	}
	return { anchor: undefined, moved }
}

/** False only when the two trees are read and differ in no path that counts. */
function changedSomething(params: { worktree: string; start: LotEvent; end: LotEvent }): boolean {
	const { worktree: root } = params
	const fromTree = params.start.stateTree
	const toTree = params.end.stateTree
	if (typeof fromTree !== 'string' || typeof toTree !== 'string') return true
	if (fromTree === toTree) return false
	try {
		const held = [fromTree, toTree].every((tree) => 'held' in heldTreeOf({ root, tree }))
		return !held || countedDiffOf({ root, fromTree, toTree }).length > 0
	} catch {
		// nothing shows that the run was empty; the comparison reads the tree again and says so
		return true
	}
}

/** The paths from the top that differ between two trees, less those the state tree leaves out. */
function countedDiffOf(params: { root: string; fromTree: string; toTree: string }): string[] {
	return treeDiffOf(params).filter((file) => !STATE_EXCLUDED_PATTERN.test(file))
}

/** The refusal over the production that differs from the anchor's tree; undefined when none does. */
function refusalLinesOf(params: {
	worktree: string
	verb: string
	anchor: DriftAnchor
	tree: string
	base: TddBase
}): string[] | undefined {
	const { worktree: root, verb, anchor, tree, base } = params
	const now = computeStateTree(root)
	const differing = countedDiffOf({ root, fromTree: tree, toTree: now })
	const changed = outsideGenerators({
		root,
		fromTree: tree,
		toTree: now,
		files: differing,
		events: anchor.later,
	})
	const files = productionOf({ worktree: root, files: changed, base })
	if (files.length === 0) return undefined
	const held = readContents({ root, tree: now, files })
	const { end } = anchor
	const head = { verb, station: String(end.station), run: String(end.run), at: end.at }
	return [
		fillMessage({ template: PRODUCTION_DRIFT_LINES.head, values: head }),
		...files.map((file) =>
			fillMessage({
				template: PRODUCTION_DRIFT_LINES[held.has(file) ? 'file' : 'deleted'],
				values: { file },
			}),
		),
		fillMessage({ template: PRODUCTION_DRIFT_LINES.route, values: { verb, tree } }),
		PRODUCTION_DRIFT_LINES.why,
	]
}

/**
 * The `files` (from the top) that are production of their own package: the nearest folder above each that holds a
 * package.json, the top counting as one. A nested package an enclosing one reads as test code is none of its own. A
 * package that cannot be read counts its files as production, markdown and the lot file excepted.
 */
function productionOf(params: { worktree: string; files: string[]; base: TddBase }): string[] {
	const { worktree, files, base } = params
	const read = new Map<string, DriftPackage | undefined>()
	/** The package of `folder` (`''` the top), read once at the lot base; undefined when it cannot be. */
	function packageOf(folder: string): DriftPackage | undefined {
		if (!read.has(folder))
			read.set(folder, readDriftPackage({ root: join(worktree, folder), base }))
		return read.get(folder)
	}
	/** Whether the package of `folder` reads `file` (from the top) as test code. */
	function readsAsTest(params: { folder: string; file: string }): boolean {
		const { folder } = params
		const own = packageOf(folder)
		if (own === undefined) return false
		const file = posix.relative(folder, params.file)
		try {
			const root = join(worktree, folder)
			return isPackageTestCode({ root, file, declaration: own.declaration })
		} catch {
			return false
		}
	}
	/** The folder of the package that judges the file. */
	function ownerOf(file: string): string {
		const parts = file.split('/').slice(0, -1)
		return parts
			.map((_, index) => parts.slice(0, index + 1).join('/'))
			.filter((folder) => existsSync(join(worktree, folder, PACKAGE_MANIFEST_FILE)))
			.reduce(
				function ownerAt(owners: string[], folder) {
					const manifest = posix.join(folder, PACKAGE_MANIFEST_FILE)
					const isTest = owners.some((owner) => readsAsTest({ folder: owner, file: manifest }))
					return isTest ? owners : [...owners, folder]
				},
				[''],
			)
			.slice(-1)[0]
	}
	return files.filter(function isProduction(file) {
		const folder = ownerOf(file)
		const own = packageOf(folder)
		const unreadCounts = !FREE_FILE_PATTERN.test(file) && !LOT_FILE_PATTERN.test(file)
		if (own === undefined) return unreadCounts
		const relative = posix.relative(folder, file)
		try {
			const root = join(worktree, folder)
			return kindOfFile({ root, file: relative, ...own }) === 'production'
		} catch {
			return unreadCounts
		}
	})
}

function readDriftPackage(params: { root: string; base: TddBase }): DriftPackage | undefined {
	const { root, base } = params
	try {
		const read = readPackageDeclaration({ root, base })
		if ('unread' in read) return undefined
		return { declaration: read.declaration, syncOutputs: readSyncOutputs(root) }
	} catch {
		return undefined
	}
}
