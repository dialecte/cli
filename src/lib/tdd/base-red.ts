/**
 * The base as round 0: a revised case that passes now is run once more in a throwaway copy of the base's tree
 * with the lot's current test code laid over it; the lot's own tree is never touched.
 */
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
} from 'node:fs'
import { dirname, isAbsolute, join, posix, relative, resolve, sep } from 'node:path'

import { realPathOf } from '../file-system.ts'
import { formatDuration } from '../progress/format-duration.ts'
import { makeScratchFolder } from '../scratch/make-scratch-folder.ts'
import { readScratchMarker } from '../scratch/read-scratch-marker.ts'
import { scratchReadRoots } from '../scratch/scratch-roots.ts'
import { isAdditiveChange, targetsLackingReadNames } from './additive-change.ts'
import { BASE_RUN_TEMPORARY_FOLDER, BASE_RUN_TIMED_OUT } from './base-red.constants.ts'
import { copyBaseTree } from './base-tree.ts'
import { caseLabel } from './case-id.ts'
import { notARed } from './classify-failure.ts'
import { hashProductionTree } from './production-hash.ts'
import { runTestCases } from './run-test-cases.ts'
import { readRunCases } from './select-cases.ts'
import {
	isPackageTestCode,
	isProductionPath,
	listChangedSince,
	listDeletedSince,
	readSyncOutputs,
} from './tdd-files.ts'
import {
	BASE_LACKS_IGNORED_INPUT,
	BASE_RUN_CAP_MS,
	BASE_RUN_FLOOR_MS,
	BASE_RUN_MULTIPLE,
	BASE_RED_FOLDER_PREFIX,
	BASE_RED_OWNER_FILE,
	BASE_RED_TREE_FOLDER,
	DID_NOT_RUN_ON_BASE,
	FAILED_ON_BASE_WITHOUT_ERROR,
	MISSING_INPUT_KINDS,
	MODULE_REFERENCE_PATTERN,
	OVERLAID_ROLE_PATTERN,
	OVERLAY_DECLINED_RED,
	OVERLAY_DECLINED_ROUTE,
	RED_KINDS,
} from './tdd.constants.ts'
import { baseLacksProjects } from './vitest-selection.ts'

import type { PackageJson } from '../package-json.types.ts'
import type { BaseOverlay, BaseRedVerdict, BaseRunBound } from './base-red.types.ts'
import type {
	CaseFailure,
	RunCase,
	RunnerObserver,
	SyncOutputs,
	VitestSelectionReader,
} from './tdd.types.ts'
import type { TestCodePresence } from './test-code-presence.types.ts'

/**
 * Which files of the change go over the base's tree: every test-code file, as it is now or gone, then the constants
 * and types files the lot adds (`added`, with the run's `syncOutputs`), named `overlaid`; none when it adds none.
 */
export function selectBaseOverlay(params: {
	root: string
	packageJson: PackageJson
	changed: readonly string[]
	deleted: readonly string[]
	added?: readonly string[]
	/** The paths the lot modifies. Default: none. */
	modified?: readonly string[]
	/** The folder holding the base copy, where a modified file's base text is read. */
	baseRoot?: string
	syncOutputs?: SyncOutputs
}): BaseOverlay {
	const { root, packageJson } = params
	const syncOutputs = params.syncOutputs ?? readSyncOutputs(root)
	function isOverlaidRole(file: string): boolean {
		return (
			OVERLAID_ROLE_PATTERN.test(file) && isProductionPath({ root, file, packageJson, syncOutputs })
		)
	}
	const added = (params.added ?? []).filter(isOverlaidRole)
	const { additive, declined } = settleAdditive({
		root,
		baseRoot: params.baseRoot,
		added,
		modified: params.modified ?? [],
		candidates: (params.modified ?? []).filter(isOverlaidRole),
	})
	const overlaid = [...added, ...additive]
	return {
		write: [
			...params.changed.filter((file) => isPackageTestCode({ root, file, packageJson })),
			...overlaid,
		],
		remove: params.deleted.filter((file) => isPackageTestCode({ root, file, packageJson })),
		...(overlaid.length > 0 && { overlaid }),
		...(additive.length > 0 && { additive }),
		...(declined.length > 0 && { declined }),
	}
}

/**
 * Which modified constants and types files go over the base: a fixpoint, starting from every candidate and dropping
 * the one whose change is not additive against the base copy, the added files and the candidates still standing, until
 * none drops (a drop cascades to the files importing what it exposed). `additive` is sorted; `declined` keeps the
 * candidates' order.
 */
function settleAdditive(params: {
	root: string
	baseRoot: string | undefined
	added: readonly string[]
	modified: readonly string[]
	candidates: readonly string[]
}): { additive: string[]; declined: string[] } {
	const { root, added, modified, candidates } = params
	const { baseRoot } = params
	if (baseRoot === undefined) return { additive: [], declined: [] }
	const baseFolder: string = baseRoot
	const modifiedSet = new Set(modified)
	let standing = [...candidates]
	for (;;) {
		const overlaid = new Set([...added, ...standing])
		function resolves(path: string): boolean {
			return overlaid.has(path) || (!modifiedSet.has(path) && existsSync(join(baseFolder, path)))
		}
		const kept = standing.filter(
			(file) =>
				isAdditiveChange({
					file,
					baseText: readFileSync(join(baseFolder, file), 'utf8'),
					lotText: readFileSync(join(root, file), 'utf8'),
					resolves,
				}).additive,
		)
		if (kept.length === standing.length) break
		standing = kept
	}
	return {
		additive: standing.slice().sort(),
		declined: candidates.filter((file) => !standing.includes(file)),
	}
}

/** The wall-clock bound of a base run: `min(cap, max(floor, multiple x head run time))`; the floor when the head time is unknown. */
export function baseRunBoundOf(params: BaseRunBound & { headRunMs?: number }): number {
	const {
		floorMs = BASE_RUN_FLOOR_MS,
		multiple = BASE_RUN_MULTIPLE,
		capMs = BASE_RUN_CAP_MS,
	} = params
	const scaled = params.headRunMs === undefined ? 0 : multiple * params.headRunMs
	return Math.min(capMs, Math.max(floorMs, scaled))
}

/** Runs the case on the base's production with the lot's current test code, and says what it did there. */
export async function runCaseOnBase(params: {
	root: string
	base: string
	/** The run's presence map of the change since the base. */
	presence: TestCodePresence
	packageJson: PackageJson
	testCase: RunCase
	/** Told of the runner's start and end (a progress step). Default: nobody. */
	observer?: RunnerObserver
	/** The head's selection of vitest projects: the base run selects the same ones. Default: every project. */
	vitestSelection?: VitestSelectionReader
	/** The head's own run time in milliseconds, the base of the base run's bound. Default: unknown (the floor). */
	headRunMs?: number
	/** Internal: the bound's floor, multiple and cap (tests use a short bound). Default: the constants. */
	bound?: BaseRunBound
}): Promise<BaseRedVerdict> {
	const verdicts = await runCasesOnBase({ ...params, testCases: [params.testCase] })
	return (
		verdicts.get(caseLabel(params.testCase)) ?? { kind: 'refused', reason: DID_NOT_RUN_ON_BASE }
	)
}

/**
 * Runs the cases on the base's production with the lot's current test code, in one copy of the base and one run of
 * their files, and says what each did there, by its label (`caseLabel`).
 */
export async function runCasesOnBase(params: {
	root: string
	base: string
	/** The run's presence map of the change since the base. */
	presence: TestCodePresence
	packageJson: PackageJson
	testCases: readonly RunCase[]
	/** Told of the runner's start and end (a progress step). Default: nobody. */
	observer?: RunnerObserver
	/** The head's selection of vitest projects: the base run selects the same ones. Default: every project. */
	vitestSelection?: VitestSelectionReader
	/** The head's own run time in milliseconds, the base of the base run's bound. Default: unknown (the floor). */
	headRunMs?: number
	/** Internal: the bound's floor, multiple and cap (tests use a short bound). Default: the constants. */
	bound?: BaseRunBound
}): Promise<Map<string, BaseRedVerdict>> {
	const { root, base, packageJson, testCases } = params
	const verdicts = new Map<string, BaseRedVerdict>()
	if (testCases.length === 0) return verdicts
	/** Every case refused for the same reason. */
	function refuseAll(refusal: { reason: string; timedOut?: true }): Map<string, BaseRedVerdict> {
		const { reason, timedOut } = refusal
		for (const testCase of testCases)
			verdicts.set(caseLabel(testCase), {
				kind: 'refused',
				reason,
				// a timeout says it already: `timedOut` stands for the whole run
				...(timedOut ? { timedOut } : { wholeRun: true as const }),
			})
		return verdicts
	}
	const bound = baseRunBoundOf({
		...(params.headRunMs !== undefined && { headRunMs: params.headRunMs }),
		...params.bound,
	})
	// in the scratch root, never inside the lot's tree; owned by this process through its scratch.json (a later run
	// trashes it only once that process is gone), removed whatever the run did
	const throwaway = makeScratchFolder({ purpose: BASE_RED_FOLDER_PREFIX, cwd: root })
	const folder = join(throwaway, BASE_RED_TREE_FOLDER)
	mkdirSync(folder)
	const temporaryFolder = join(throwaway, BASE_RUN_TEMPORARY_FOLDER)
	mkdirSync(temporaryFolder)
	try {
		const copied = await copyBaseTree({ root, base, folder })
		if (copied) return refuseAll({ reason: copied })
		// the base copy's sync outputs, read once for its production hash and its failures' judge
		const syncOutputs = readSyncOutputs(folder)
		// the base's production as the base holds it, before any test code is laid over
		const productionHash = hashProductionTree({
			root,
			tree: base,
			isProduction: (file) => isProductionPath({ root: folder, file, packageJson, syncOutputs }),
		})
		if (typeof productionHash !== 'string') return refuseAll({ reason: productionHash.refusal })
		const overlay = selectBaseOverlay({
			root,
			packageJson,
			changed: listChangedSince(params),
			deleted: listDeletedSince(params),
			added: listAdded(params.presence),
			modified: listModified(params.presence),
			baseRoot: folder,
			syncOutputs: readSyncOutputs(root),
		})
		layOverlay({ root, folder, overlay })
		// the base runs the head's CI projects: a name its config lacks fails the run, naming it
		const files = [...new Set(testCases.map((testCase) => testCase.file))]
		const lacking = await baseLacksProjects({
			reader: params.vitestSelection,
			folder,
			base,
			files,
		})
		if (lacking) return refuseAll({ reason: lacking.failure })
		const modules = await runTestCases({
			root: folder,
			files,
			filter: { names: [...new Set(testCases.map((testCase) => testCase.name))] },
			interpreterRoot: root,
			timeoutMs: bound,
			temporaryFolder,
			...(params.observer && { observer: params.observer }),
			...(params.vitestSelection && { vitestSelection: params.vitestSelection }),
		})
		if ('failure' in modules)
			return modules.timedOut
				? refuseAll({
						reason: BASE_RUN_TIMED_OUT.replace('{bound}', () => formatDuration(bound)),
						timedOut: true,
					})
				: refuseAll({ reason: modules.failure })
		const run = readRunCases({
			root: folder,
			packageJson,
			syncOutputs,
			modules,
			files: files.map((file) => ({
				file,
				text: readFileSync(join(folder, file), 'utf8'),
				baseText: undefined,
			})),
		})
		const unlisted = new Map(run.unlisted.map((file) => [file.file, file.failure]))
		const addedFiles = listAdded(params.presence)
		// the runner names its files by their real path: the scratch folder may sit behind a link
		const realFolder = realPathOf(folder)
		for (const testCase of testCases) {
			const failure = unlisted.get(testCase.file)
			const route = routeOf({ root, folder, overlay, file: testCase.file })
			const onBase = run.cases.find(
				(candidate) =>
					candidate.file === testCase.file &&
					candidate.name === testCase.name &&
					candidate.project === testCase.project,
			)
			verdicts.set(
				caseLabel(testCase),
				failure
					? {
							kind: 'refused',
							reason: routed({ reason: notARed(failure), route }),
							...(isMissingLotModule({
								failure,
								realFolder,
								testFile: testCase.file,
								added: addedFiles,
							}) && { cannotJudge: true as const }),
						}
					: verdictOf({
							onBase,
							productionHash,
							overlaid: overlay.overlaid,
							additive: overlay.additive,
							route,
						}),
			)
		}
		return verdicts
	} finally {
		rmSync(throwaway, { recursive: true, force: true })
	}
}

/**
 * Trashes the base-run folders a killed run left in the scratch root (and in the system's temporary folder, where
 * earlier versions made them): those of the prefix older than the running process whose owner (the process id of
 * their scratch.json, or of an earlier version's owner file) is gone, or that name none. A folder a live process owns
 * is kept, as is every other folder.
 */
export function trashBaseRunLeftovers(): void {
	const startedAt = Date.now() - process.uptime() * 1000
	for (const root of scratchReadRoots())
		for (const name of listFolder(root)) {
			if (!name.startsWith(BASE_RED_FOLDER_PREFIX)) continue
			const folder = join(root, name)
			try {
				if (statSync(folder).mtimeMs >= startedAt || isOwnerAlive(folder)) continue
				rmSync(folder, { recursive: true, force: true })
			} catch {
				// gone meanwhile, or not ours to read: left as it is
			}
		}
}

/** The names in a folder; none when it does not read (a scratch root not made yet). */
function listFolder(folder: string): string[] {
	try {
		return readdirSync(folder)
	} catch {
		return []
	}
}

/** The process id the folder's scratch.json (or an earlier version's owner file) names is a live process. */
function isOwnerAlive(folder: string): boolean {
	const pid = readScratchMarker(folder)?.pid ?? readOwnerFile(folder)
	if (pid === undefined) return false
	try {
		process.kill(pid, 0)
		return true
	} catch (error) {
		// EPERM: the process lives, under another user
		return error instanceof Error && 'code' in error && error.code === 'EPERM'
	}
}

/** The process id an earlier version's owner file names; undefined without one. */
function readOwnerFile(folder: string): number | undefined {
	const owner = join(folder, BASE_RED_OWNER_FILE)
	if (!existsSync(owner)) return undefined
	const pid = Number(readFileSync(owner, 'utf8').trim())
	return Number.isInteger(pid) && pid > 0 ? pid : undefined
}

/** What the case did on the base: red for a real reason, passing, or a run that proves nothing. */
function verdictOf(params: {
	onBase: RunCase | undefined
	productionHash: string
	overlaid: string[] | undefined
	additive: string[] | undefined
	/** The route to name when the case reads a name of a declined file; none when it reads no such name. */
	route: string | undefined
}): BaseRedVerdict {
	const { onBase, route } = params
	const overlaid = params.overlaid && {
		overlaid: params.overlaid,
		...(params.additive && { overlaidAdditive: params.additive }),
	}
	if (onBase?.state === 'passed') return { kind: 'passes', ...overlaid }
	if (onBase?.state !== 'failed') return { kind: 'refused', reason: DID_NOT_RUN_ON_BASE }
	if (!onBase.failure) return { kind: 'refused', reason: FAILED_ON_BASE_WITHOUT_ERROR }
	// the copy holds what git tracks: a file it misses is an input git ignores, the environment, not production
	// a thrown error only (never an assertion or a stub's red, whatever its message says), told by its code or name
	if (onBase.failure.missingInput && MISSING_INPUT_KINDS.includes(onBase.failure.kind))
		return { kind: 'refused', reason: BASE_LACKS_IGNORED_INPUT, cannotJudge: true }
	if (!RED_KINDS.includes(onBase.failure.kind))
		return { kind: 'refused', reason: routed({ reason: notARed(onBase.failure), route }) }
	// a red read against a declined file may be an `undefined` against an assertion: proof of nothing
	if (route)
		return { kind: 'refused', reason: OVERLAY_DECLINED_RED.replace('{route}', () => route) }
	return {
		kind: 'red',
		failure: onBase.failure,
		productionHash: params.productionHash,
		...overlaid,
	}
}

/**
 * The test file fails to load on the base because a module the lot adds is missing there: its error is a missing-module
 * error whose module, resolved against the file that imports it, is one of the lot's added files. Any other load
 * failure (even of a file that also imports an added module) is a failure the base can judge.
 */
function isMissingLotModule(params: {
	failure: CaseFailure
	/** The real path of the base-run folder. */
	realFolder: string
	testFile: string
	added: readonly string[]
}): boolean {
	const { failure, realFolder: root, added } = params
	if (!failure.missingInput) return false
	const reference = MODULE_REFERENCE_PATTERN.exec(failure.message)
	if (!reference) return false
	const [, specifier, importer] = reference
	const importerPath = importer ?? join(root, params.testFile)
	const resolved = isAbsolute(specifier) ? specifier : resolve(dirname(importerPath), specifier)
	const path = relative(root, resolved).split(sep).join(posix.sep)
	return added.some(
		(file) => file === path || file.startsWith(`${path}.`) || file.startsWith(`${path}/index.`),
	)
}

/** The reason with the route after it; the reason alone without a route. */
function routed(params: { reason: string; route: string | undefined }): string {
	return params.route ? `${params.reason}; ${params.route}` : params.reason
}

/**
 * The route a case's refusal names: the declined files the test file reads a name from (an import, or a read through
 * a namespace import) that the base copy of the file does not export (a base `export *` lets any name through, so such
 * a file never counts). Undefined when none.
 */
function routeOf(params: {
	root: string
	folder: string
	overlay: BaseOverlay
	file: string
}): string | undefined {
	const { root, folder, overlay, file } = params
	const declined = overlay.declined ?? []
	if (declined.length === 0) return undefined
	const lacking = targetsLackingReadNames({
		file,
		text: readFileSync(join(root, file), 'utf8'),
		targets: declined,
		baseTextOf: (target) => readFileSync(join(folder, target), 'utf8'),
		lotTextOf: (target) => readFileSync(join(root, target), 'utf8'),
	})
	return lacking.length > 0
		? OVERLAY_DECLINED_ROUTE.replace('{files}', () => lacking.join(', '))
		: undefined
}

/** Writes the overlay's files into the base copy at their bytes in the lot's tree, and removes those it deletes. */
function layOverlay(params: { root: string; folder: string; overlay: BaseOverlay }): void {
	for (const file of params.overlay.write) {
		const target = join(params.folder, file)
		mkdirSync(dirname(target), { recursive: true })
		copyFileSync(join(params.root, file), target)
	}
	for (const file of params.overlay.remove) rmSync(join(params.folder, file), { force: true })
}

/** The paths the presence map holds as added since the base. */
function listAdded(presence: TestCodePresence): string[] {
	return [...presence.paths].filter(([, path]) => path.state === 'added').map(([file]) => file)
}

/** The paths the presence map holds as modified since the base. */
function listModified(presence: TestCodePresence): string[] {
	return [...presence.paths].filter(([, path]) => path.state === 'modified').map(([file]) => file)
}
