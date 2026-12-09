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
import { dirname, join } from 'node:path'

import { formatDuration } from '../progress/format-duration.ts'
import { makeScratchFolder } from '../scratch/make-scratch-folder.ts'
import { readScratchMarker } from '../scratch/read-scratch-marker.ts'
import { scratchReadRoots } from '../scratch/scratch-roots.ts'
import { BASE_RUN_TEMPORARY_FOLDER, BASE_RUN_TIMED_OUT } from './base-red.constants.ts'
import { copyBaseTree } from './base-tree.ts'
import { notARed } from './classify-failure.ts'
import { listTreeFiles } from './package-files.ts'
import { runTestCases } from './run-test-cases.ts'
import { caseLabel, readRunCases } from './select-cases.ts'
import {
	hashProduction,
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
	OVERLAID_ROLE_PATTERN,
	RED_KINDS,
} from './tdd.constants.ts'
import { baseLacksProjects } from './vitest-selection.ts'

import type { PackageJson } from '../package-json.types.ts'
import type { BaseOverlay, BaseRedVerdict } from './base-red.types.ts'
import type { RunCase, RunnerObserver, SyncOutputs, VitestSelectionReader } from './tdd.types.ts'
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
	syncOutputs?: SyncOutputs
}): BaseOverlay {
	const { root, packageJson } = params
	const syncOutputs = params.syncOutputs ?? readSyncOutputs(root)
	const overlaid = (params.added ?? []).filter(
		(file) =>
			OVERLAID_ROLE_PATTERN.test(file) &&
			isProductionPath({ root, file, packageJson, syncOutputs }),
	)
	return {
		write: [
			...params.changed.filter((file) => isPackageTestCode({ root, file, packageJson })),
			...overlaid,
		],
		remove: params.deleted.filter((file) => isPackageTestCode({ root, file, packageJson })),
		...(overlaid.length > 0 && { overlaid }),
	}
}

/** The wall-clock bound of a base run: `min(cap, max(floor, multiple x head run time))`; the floor when the head time is unknown. */
export function baseRunBoundOf(params: {
	headRunMs?: number
	floorMs?: number
	multiple?: number
	capMs?: number
}): number {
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
	bound?: { floorMs?: number; multiple?: number; capMs?: number }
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
	bound?: { floorMs?: number; multiple?: number; capMs?: number }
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
				...(timedOut && { timedOut }),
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
		const productionHash = hashProduction({
			root: folder,
			packageJson,
			files: listTreeFiles(folder),
			syncOutputs,
		})
		if (typeof productionHash !== 'string') return refuseAll({ reason: productionHash.refusal })
		const overlay = selectBaseOverlay({
			root,
			packageJson,
			changed: listChangedSince(params),
			deleted: listDeletedSince(params),
			added: listAdded(params.presence),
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
		for (const testCase of testCases) {
			const failure = unlisted.get(testCase.file)
			const onBase = run.cases.find(
				(candidate) =>
					candidate.file === testCase.file &&
					candidate.name === testCase.name &&
					candidate.project === testCase.project,
			)
			verdicts.set(
				caseLabel(testCase),
				failure
					? { kind: 'refused', reason: notARed(failure) }
					: verdictOf({ onBase, productionHash, overlaid: overlay.overlaid }),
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
}): BaseRedVerdict {
	const { onBase } = params
	const overlaid = params.overlaid && { overlaid: params.overlaid }
	if (onBase?.state === 'passed') return { kind: 'passes', ...overlaid }
	if (onBase?.state !== 'failed') return { kind: 'refused', reason: DID_NOT_RUN_ON_BASE }
	if (!onBase.failure) return { kind: 'refused', reason: FAILED_ON_BASE_WITHOUT_ERROR }
	// the copy holds what git tracks: a file it misses is an input git ignores, the environment, not production
	// a thrown error only (never an assertion or a stub's red, whatever its message says), told by its code or name
	if (onBase.failure.missingInput && MISSING_INPUT_KINDS.includes(onBase.failure.kind))
		return { kind: 'refused', reason: BASE_LACKS_IGNORED_INPUT }
	if (!RED_KINDS.includes(onBase.failure.kind))
		return { kind: 'refused', reason: notARed(onBase.failure) }
	return {
		kind: 'red',
		failure: onBase.failure,
		productionHash: params.productionHash,
		...overlaid,
	}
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
