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

import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { isProcessAlive } from '../process-alive.ts'
import { formatDuration } from '../progress/format-duration.ts'
import { makeScratchFolder } from '../scratch/make-scratch-folder.ts'
import { readScratchMarker } from '../scratch/read-scratch-marker.ts'
import { scratchReadRoots } from '../scratch/scratch-roots.ts'
import { NAMESPACE_IMPORT_NAME } from './additive-change.constants.ts'
import { isAdditiveChange, lackingReadNamesOf } from './additive-change.ts'
import { BASE_RUN_TEMPORARY_FOLDER, BASE_RUN_TIMED_OUT } from './base-red.constants.ts'
import { copyBaseTree } from './base-tree.ts'
import { caseLabel } from './case-id.ts'
import { caseTextOf } from './case-reach.ts'
import { notARed } from './classify-failure.ts'
import { createBaseRunEvidenceReader, explainsLoadFailure } from './lot-symbol-evidence-base-run.ts'
import { createModuleResolver } from './module-resolver.ts'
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
	LOT_SYMBOL_KINDS,
	MISSING_INPUT_KINDS,
	OVERLAID_ROLE_PATTERN,
	DECLINED_READ,
	LOT_SYMBOL_ALL_NAMES,
	OVERLAY_DECLINED_RED,
	RED_KINDS,
} from './tdd.constants.ts'
import { baseLacksProjects } from './vitest-selection.ts'

import type { BaseOverlay, BaseRedVerdict, BaseRunBound } from './base-red.types.ts'
import type { CaseRow } from './case-reach.types.ts'
import type { LotSymbolEvidence } from './lot-symbol-evidence.types.ts'
import type { PackageDeclaration } from './package-declaration.types.ts'
import type {
	CaseFailure,
	ModuleResolver,
	ReportedError,
	ReportedModule,
	RunCase,
	RunnerObserver,
	SyncOutputs,
	TestCaseId,
	VitestSelectionReader,
} from './tdd.types.ts'
import type { TestCodePresence } from './test-code-presence.types.ts'

/**
 * Which files of the change go over the base's tree: every test-code file, as it is now or gone, then the constants
 * and types files the lot adds (`added`, with the run's `syncOutputs`), named `overlaid`; none when it adds none.
 */
export function selectBaseOverlay(params: {
	root: string
	declaration: PackageDeclaration
	changed: readonly string[]
	deleted: readonly string[]
	added?: readonly string[]
	/** The paths the lot modifies. Default: none. */
	modified?: readonly string[]
	/** The folder holding the base copy, where a modified file's base text is read. */
	baseRoot?: string
	syncOutputs?: SyncOutputs
}): BaseOverlay {
	const { root, declaration } = params
	const syncOutputs = params.syncOutputs ?? readSyncOutputs(root)
	function isOverlaidRole(file: string): boolean {
		return (
			OVERLAID_ROLE_PATTERN.test(file) && isProductionPath({ root, file, declaration, syncOutputs })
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
			...params.changed.filter((file) => isPackageTestCode({ root, file, declaration })),
			...overlaid,
		],
		remove: params.deleted.filter((file) => isPackageTestCode({ root, file, declaration })),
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
	declaration: PackageDeclaration
	testCase: RunCase
	/** Told of the runner's start and end (a progress step). Default: nobody. */
	observer?: RunnerObserver
	/** The head's selection of vitest projects: the base run selects the same ones. Default: every project. */
	vitestSelection?: VitestSelectionReader
	/** The head's own run time in milliseconds, the base of the base run's bound. Default: unknown (the floor). */
	headRunMs?: number
	/** The test-code dependencies of a file (a helper it imports): the reader of the lot's symbols reads them too. Default: the file alone. */
	dependenciesOf?: (file: string) => readonly string[]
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
	declaration: PackageDeclaration
	testCases: readonly TestCaseId[]
	/** Told of the runner's start and end (a progress step). Default: nobody. */
	observer?: RunnerObserver
	/** The head's selection of vitest projects: the base run selects the same ones. Default: every project. */
	vitestSelection?: VitestSelectionReader
	/** The head's own run time in milliseconds, the base of the base run's bound. Default: unknown (the floor). */
	headRunMs?: number
	/** The test-code dependencies of a file (a helper it imports): the reader of the lot's symbols reads them too. Default: the file alone. */
	dependenciesOf?: (file: string) => readonly string[]
	/** Internal: the bound's floor, multiple and cap (tests use a short bound). Default: the constants. */
	bound?: BaseRunBound
	/** False: the plain base tree, nothing of the lot laid over it. Default: true. */
	overlay?: boolean
}): Promise<Map<string, BaseRedVerdict>> {
	const { root, base, declaration, testCases } = params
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
			isProduction: (file) => isProductionPath({ root: folder, file, declaration, syncOutputs }),
		})
		if (typeof productionHash !== 'string') return refuseAll({ reason: productionHash.refusal })
		const overlay =
			params.overlay === false ? { write: [], remove: [] } : overlayTheLot({ ...params, folder })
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
			declaration,
			syncOutputs,
			modules: withoutFailedMatchers(modules),
			files: files.map((file) => ({
				file,
				text: readFileSync(join(folder, file), 'utf8'),
				baseText: undefined,
			})),
		})
		const unlisted = new Map(run.unlisted.map((file) => [file.file, file.failure]))
		const evidenceOf = createBaseRunEvidenceReader({
			root,
			folder,
			overlay,
			presence: params.presence,
			declaration: params.declaration,
			dependenciesOf: params.dependenciesOf,
		})
		// the declined reads resolve a specifier as the evidence does (an alias too); built once, only when a file is declined
		const resolveModule =
			(overlay.declined ?? []).length > 0 ? createModuleResolver({ root }) : undefined
		for (const testCase of testCases) {
			const failure = unlisted.get(testCase.file)
			const onBase = run.cases.find(
				(candidate) =>
					candidate.file === testCase.file &&
					candidate.name === testCase.name &&
					candidate.project === testCase.project,
			)
			/** The code of its file the case reaches; the whole file when that cannot be told. */
			function textOfCase(): string {
				const text = readFileSync(join(root, testCase.file), 'utf8')
				const reached = caseTextOf({
					file: testCase.file,
					text,
					location: onBase?.location,
					row: onBase && caseRowOf({ cases: run.cases, onBase }),
				})
				return reached ?? text
			}
			verdicts.set(
				caseLabel(testCase),
				failure
					? {
							kind: 'refused',
							reason: notARed(failure),
							...loadCannotJudge({
								cannotJudge: explainsLoadFailure({
									failure,
									evidence: evidenceOf(testCase.file),
								}),
								evidence: () => evidenceOf(testCase.file),
							}),
						}
					: verdictOf({
							onBase,
							productionHash,
							overlaid: overlay.overlaid,
							additive: overlay.additive,
							evidence: () => evidenceOf(testCase.file, textOfCase()),
							declinedReads: () =>
								declinedReadsOf({
									root,
									folder,
									overlay,
									file: testCase.file,
									text: textOfCase,
									resolveModule,
								}),
						}),
			)
		}
		return verdicts
	} finally {
		rmSync(throwaway, { recursive: true, force: true })
	}
}

/** Selects the lot's overlay and lays it over the base copy in `folder`. */
function overlayTheLot(params: {
	root: string
	base: string
	declaration: PackageDeclaration
	presence: TestCodePresence
	folder: string
}): BaseOverlay {
	const { root, declaration, presence, folder } = params
	const overlay = selectBaseOverlay({
		root,
		declaration,
		changed: listChangedSince(params),
		deleted: listDeletedSince(params),
		added: listAdded(presence),
		modified: listModified(presence),
		baseRoot: folder,
		syncOutputs: readSyncOutputs(root),
	})
	layOverlay({ root, folder, overlay })
	return overlay
}

/**
 * The run's modules with no error naming a failed matcher: a base run does not believe it, since a helper's matcher
 * may read `undefined` for a name the lot adds and answer "no", a red that proves nothing.
 */
function withoutFailedMatchers(modules: readonly ReportedModule[]): ReportedModule[] {
	return modules.map((testModule) => ({
		...testModule,
		errors: testModule.errors.map(withoutFailedMatcher),
		cases: testModule.cases.map((testCase) => ({
			...testCase,
			errors: testCase.errors.map(withoutFailedMatcher),
		})),
	}))
}

/** The error without its `failedMatcher`. */
function withoutFailedMatcher(error: ReportedError): ReportedError {
	const { failedMatcher: _, ...rest } = error
	return rest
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
	return isProcessAlive(pid)
}

/** The process id an earlier version's owner file names; undefined without one. */
function readOwnerFile(folder: string): number | undefined {
	const owner = join(folder, BASE_RED_OWNER_FILE)
	if (!existsSync(owner)) return undefined
	const pid = Number(readFileSync(owner, 'utf8').trim())
	return Number.isInteger(pid) && pid > 0 ? pid : undefined
}

/**
 * Whether a failure on the base copy is the base's own judgement of the case: it ran and failed there, neither out of
 * time nor for an input the copy lacks because git ignores it.
 */
export function failedOnBaseOf(failure: CaseFailure | undefined): boolean {
	if (!failure) return true
	const lacksInput = failure.missingInput === true && MISSING_INPUT_KINDS.includes(failure.kind)
	return failure.kind !== 'timeout' && !lacksInput
}

/** What the case did on the base: red for a real reason, passing, or a run that proves nothing. */
function verdictOf(params: {
	onBase: RunCase | undefined
	productionHash: string
	overlaid: string[] | undefined
	additive: string[] | undefined
	/** The symbols the lot adds that the case reads; asked only for a failure a name can explain. */
	evidence: () => LotSymbolEvidence | undefined
	/** The new names of declined files the case itself reads; asked only for a red. */
	declinedReads: () => string | undefined
}): BaseRedVerdict {
	const { onBase } = params
	const overlaid = params.overlaid && {
		overlaid: params.overlaid,
		...(params.additive && { overlaidAdditive: params.additive }),
	}
	if (onBase?.state === 'passed') return { kind: 'passes', ...overlaid }
	if (onBase?.state !== 'failed') return { kind: 'refused', reason: DID_NOT_RUN_ON_BASE }
	if (!onBase.failure)
		return { kind: 'refused', reason: FAILED_ON_BASE_WITHOUT_ERROR, failedOnBase: true }
	// the copy holds what git tracks: a file it misses is an input git ignores, the environment, not production
	// a thrown error only (never an assertion or a stub's red, whatever its message says), told by its code or name
	if (onBase.failure.missingInput && MISSING_INPUT_KINDS.includes(onBase.failure.kind))
		return { kind: 'refused', reason: BASE_LACKS_IGNORED_INPUT, cannotJudge: true }
	if (!RED_KINDS.includes(onBase.failure.kind)) {
		const evidence = LOT_SYMBOL_KINDS.includes(onBase.failure.kind) && params.evidence()
		return {
			kind: 'refused',
			reason: notARed(onBase.failure),
			...(evidence
				? { cannotJudge: true as const, evidence }
				: failedOnBaseOf(onBase.failure) && { failedOnBase: true as const }),
		}
	}
	// a red read against a declined file may be an `undefined` against an assertion: proof of nothing
	const reads = params.declinedReads()
	if (reads)
		return { kind: 'refused', reason: OVERLAY_DECLINED_RED.replace('{reads}', () => reads) }
	return {
		kind: 'red',
		failure: onBase.failure,
		productionHash: params.productionHash,
		...overlaid,
	}
}

/**
 * The case's place among the cases reported at its location; undefined when its file holds one name twice in its
 * project, the cases then not being paired with a table's rows by their order.
 */
function caseRowOf(params: { cases: readonly RunCase[]; onBase: RunCase }): CaseRow | undefined {
	const { onBase } = params
	const peers = params.cases.filter(
		(candidate) => candidate.file === onBase.file && candidate.project === onBase.project,
	)
	if (new Set(peers.map((candidate) => candidate.name)).size !== peers.length) return undefined
	const here = peers.filter(
		(candidate) =>
			candidate.location?.line === onBase.location?.line &&
			candidate.location?.column === onBase.location?.column,
	)
	return { index: here.indexOf(onBase), count: here.length }
}

/**
 * The names the case reads that declined files lack on the base, each as `DECLINED_READ`, joined with `; `; undefined
 * when none. The case's own code is read, never a helper's.
 */
function declinedReadsOf(params: {
	root: string
	folder: string
	overlay: BaseOverlay
	file: string
	text: () => string
	resolveModule?: ModuleResolver
}): string | undefined {
	const { root, folder, overlay, file, resolveModule } = params
	const targets = overlay.declined ?? []
	if (targets.length === 0) return undefined
	const lacking = lackingReadNamesOf({
		file,
		text: params.text(),
		targets,
		baseTextOf: (target) => readFileSync(join(folder, target), 'utf8'),
		lotTextOf: (target) => readFileSync(join(root, target), 'utf8'),
		resolveModule,
	})
	const reads = [...lacking].flatMap(([target, names]) =>
		(names.includes(NAMESPACE_IMPORT_NAME) ? [LOT_SYMBOL_ALL_NAMES] : names).map((name) =>
			fillMessage({ template: DECLINED_READ, values: { name, file: target } }),
		),
	)
	return reads.length > 0 ? reads.join('; ') : undefined
}

/** `cannotJudge` with the evidence when the load failure is explained by a name the lot adds; nothing otherwise. */
function loadCannotJudge(params: {
	cannotJudge: boolean
	evidence: () => LotSymbolEvidence | undefined
}): { cannotJudge?: true; evidence?: LotSymbolEvidence } {
	if (!params.cannotJudge) return {}
	const evidence = params.evidence()
	return { cannotJudge: true, ...(evidence && { evidence }) }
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
