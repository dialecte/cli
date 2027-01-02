/**
 * The state of the change's tests, as `tdd status` and the gate read it: every case of the changed test
 * files (a collect-only run) with its status, flags and the receipts the read rule skips; the test code
 * changed since the red run that last froze it; the test cases the change deletes (an untitled test call of the base, in a file a `gone` entry of
 * the lot file names, is declared gone with its reason); the files whose cases cannot be listed; the files that ran
 * no case (refused with why) and those no vitest config includes (no test code tdd measures).
 */
import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'

import { ownLotFolderOf } from '../design/design-gate.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readPackageJson } from '../package-json.ts'
import { readPackagePrefix } from '../package-path.ts'
import { CHANGE_UNKNOWN } from './accept-chain.constants.ts'
import { acceptNoteOf } from './accept-standing.ts'
import { caseLabel, isCaseForm } from './case-id.ts'
import { CASES_NOT_LISTED_FAILURE } from './case-listing.constants.ts'
import { isWrittenAsString } from './case-of-change.ts'
import { caseProofOf } from './case-proof.ts'
import { createSkippedAsWrittenReader, flagsOf } from './case-status.ts'
import { describeSkippedReceipts } from './counting-receipts.ts'
import { findDuplicateCaseIds, isDuplicateMember } from './duplicate-case-ids.ts'
import { freezeReaderOf, openFileReadOf, openNoteOf } from './file-freeze.ts'
import { booksFilesOf, judgedAmong, unaccountedRedsOf } from './green-books.ts'
import {
	entryNamesFile,
	findCaseEntry,
	personFlagOf,
	readAcceptances,
	readGoneEntries,
	readMovedEntries,
	readRevisions,
	unverifiedNoteOf,
	verifiedEntriesOf,
} from './lot-declaration.ts'
import { createModuleResolver } from './module-resolver.ts'
import {
	allCallsMoved,
	baseCollectLine,
	movedCaseLabels,
	movedLines,
	movedSources,
} from './moved-cases.ts'
import { askedTargetsOf, movedEntryReadsOf } from './moved-entry-use.ts'
import { EVERY_CASE_TARGETED } from './orphaned-reds.constants.ts'
import { readPackageDeclaration } from './package-declaration.ts'
import { pythonBaseTextsOf } from './python-case.ts'
import { readMoves } from './read-moves.ts'
import { readRetiredReds } from './retired-reds.ts'
import { lotBaseToCompareOf, revisionLineOf } from './revised-on-base.ts'
import { acceptedOnlyHelpersOf, helperNoteOf } from './route-notes.ts'
import { runTestCases } from './run-test-cases.ts'
import { everyCaseSelected } from './run-time-skip.constants.ts'
import { readRunCases } from './select-cases.ts'
import { resolveTddBase } from './tdd-base.ts'
import {
	hashChangedTestCode,
	hashTestCodeText,
	listChangedTestFiles,
	listDeletedTestFiles,
	listMovedTestFiles,
	listTestFilesOfChange,
	readAtBase,
	readLedger,
	readSyncOutputs,
} from './tdd-files.ts'
import {
	CHANGE_LISTING_FAILED_NOTE,
	LISTED_ZERO_CASE_REASONS,
	SKIPPED_RECEIPTS_LABEL,
	UNTITLED_CALL_GONE,
} from './tdd.constants.ts'
import { changedTestCodeOf, declaredPathRefusalOf } from './test-code-presence.ts'
import { testDependenciesReaderOf } from './test-dependencies.ts'
import { listTestCalls } from './test-source.ts'
import { readVitestConfigs } from './vitest-configs.ts'
import { createVitestSelectionReader, projectsRunningFile } from './vitest-selection.ts'
import { judgeZeroCaseFiles } from './zero-case-verdict.ts'

import type { PackageJson } from '../package-json.types.ts'
import type { ReadAcceptancesParams } from './accept-chain.types.ts'
import type { AcceptCurrents } from './accept-evidence.types.ts'
import type { CaseProof, TddStateWithProofs } from './case-proof.types.ts'
import type { MovedEntryReadsParams, MovedEntryUseLine } from './moved-entry-use.types.ts'
import type { PackageDeclaration } from './package-declaration.types.ts'
import type { RetiredRed } from './retired-reds.types.ts'
import type {
	CaseHashes,
	CaseListing,
	CaseStatus,
	CaseStatusLine,
	LotMovedEntry,
	ChangedTestFile,
	DeclaredCaseEntry,
	FileFreeze,
	LotGoneEntry,
	ReportedModule,
	SyncOutputs,
	TddBase,
	TddFinding,
	TddLedger,
	TddMoves,
	TddReceipt,
	TddState,
	TestCaseId,
	TestRunFailure,
	ZeroCaseRefusal,
} from './tdd.types.ts'
import type { TestCodePresence } from './test-code-presence.types.ts'

export async function readTddState(
	params: Parameters<typeof readTddStateWithProofs>[0],
): Promise<TddState | TestRunFailure> {
	const read = await readTddStateWithProofs(params)
	return 'failure' in read ? read : read.state
}

/** The state of the change (`readTddState`) with each listed case's proof, by its label, for the commit hook. */
export async function readTddStateWithProofs(params: {
	root: string
	packageJson: PackageJson
	ledger: TddLedger
	base: string
	/** The run's presence map of the change since the base. */
	presence: TestCodePresence
	/** The run's sync outputs (`readSyncOutputs`), when its entry read them; else read here, once for the state. */
	syncOutputs?: SyncOutputs
	/** The run's declaration, when its entry read it; else read here, once for the state. */
	declaration?: PackageDeclaration
}): Promise<TddStateWithProofs | TestRunFailure> {
	const { root, ledger, base, presence } = params
	const read = params.declaration
		? { declaration: params.declaration }
		: readPackageDeclaration({ root })
	if ('unread' in read) return { failure: read.unread.text }
	const { declaration } = read
	const testCode = hashChangedTestCode({ root, base, presence, declaration })
	// one reader of each file's freeze: an open file (edited since or not) is listed open, never unfrozen
	const freezeOf = freezeReaderOf({ ledger, testCode })
	const freezes = [...testCode.keys()].map((file) => ({ file, freeze: freezeOf(file) }))
	const openFiles = freezes.flatMap((read) => openFileReadOf(read) ?? [])
	const unfrozen = freezes
		.filter(({ freeze }) => freeze.kind === 'never' || freeze.kind === 'edited')
		.map(({ file }) => file)
	const changed = listChangedTestFiles({ root, base, presence })
	const gone = readGoneEntries(root)
	if ('failure' in gone) return gone
	const movedEntries = readMovedEntries(root)
	if ('failure' in movedEntries) return movedEntries
	// the lot store the entries of the lot file are checked against: none outside the lot's own worktree
	const lotFolder = ownLotFolderOf({ cwd: root })
	// a test file moved with its bytes: its cases listed, unchanged, with no receipt to hold
	const moved = listMovedTestFiles({ root, base, presence })
	// in path order, as the changed files are listed
	const listed = listTestFilesOfChange({ changed, moved })
	if (listed.length === 0) {
		// no case is collected: an accept never counts for an absent case, and no vitest selection is built (a red
		// whose file left the change has no project to run)
		const declared = readDeclaredOf({
			root,
			lotFolder,
			ledger,
			current: new Map(),
			moves: movedEntries,
			cases: [],
		})
		if ('failure' in declared) return declared
		const state: TddState = {
			cases: [],
			duplicates: [],
			unfrozen,
			openFiles,
			findings: findDeletedCases({ root, base, presence, ledger, changed, gone }),
			unlisted: [],
			unaccounted: unaccountedRedsOf({
				ledger,
				root,
				base,
				files: [],
				targets: EVERY_CASE_TARGETED,
				cases: [],
				accounted: new Set(),
				moves: movedEntries,
				acceptances: verifiedEntriesOf(declared.acceptances),
				revisions: verifiedEntriesOf(declared.revisions),
				retired: declared.retired,
				projectsRunning: () => undefined,
			}),
			files: [],
			acceptances: declared.acceptances,
			revisions: declared.revisions,
			movedUses: movedUsesOf({
				moves: movedEntries,
				ledger,
				cases: [],
				judged: () => false,
				files: [],
				acceptances: verifiedEntriesOf(declared.acceptances),
				revisions: verifiedEntriesOf(declared.revisions),
				retired: declared.retired,
			}),
		}
		return { state, proofs: new Map() }
	}
	// the projects CI runs the files in: read once, on first use, every run of the state (the base collect too)
	const vitestSelection = createVitestSelectionReader({
		root,
		packageJson: params.packageJson,
		files: [...listed, ...changed],
		baseFiles: listDeletedTestFiles({ root, base, presence }),
	})
	const modules = await runTestCases({
		root,
		files: listed.map((file) => file.file),
		filter: 'collect',
		baseTexts: pythonBaseTextsOf(listed),
		vitestSelection,
	})
	if ('failure' in modules) return modules
	// what the collect saw, for the listing of each file's dependencies below (a pytest file's come from its run)
	const reported: readonly ReportedModule[] = modules
	const { cases, unlisted } = readRunCases({
		root,
		declaration,
		modules,
		files: listed,
		syncOutputs: params.syncOutputs ?? readSyncOutputs(root),
	})
	// the lot file's entries checked at the cases as they are now (nit N5): read once their hashes are known
	const declared = readDeclaredOf({
		root,
		lotFolder,
		ledger,
		current: caseHashCurrentsOf(cases),
		moves: movedEntries,
		cases,
	})
	if ('failure' in declared) return declared
	const acceptances = verifiedEntriesOf(declared.acceptances)
	const revisions = verifiedEntriesOf(declared.revisions)
	const { retired } = declared
	// read once for the state: why a changed test file ran no case
	const zeroCases = judgeZeroCaseFiles({
		root,
		configs: readVitestConfigs({ root }),
		modules,
		files: changed,
		unlisted,
		collectOnly: true,
		selected: everyCaseSelected,
	})
	const movedFiles = new Set(moved.map((file) => file.file))
	const isSkippedAsWritten = createSkippedAsWrittenReader({
		root,
		texts: new Map(listed.map((file) => [file.file, file.text])),
		modules: reported,
	})
	// a moved file's hash read from its text, as a green records it (the changed files' map leaves moved files out)
	const movedHashes = new Map(
		moved.map((file) => [file.file, hashTestCodeText({ file: file.file, text: file.text })]),
	)
	const duplicates = findDuplicateCaseIds(cases)
	// state names no target: a case is judged when it is collected and not skipped as written (a listing reports every
	// case `skipped`)
	const judged = judgedAmong(cases.filter((testCase) => !isSkippedAsWritten(testCase)))
	const moveReads = {
		moves: movedEntries,
		ledger,
		cases,
		judged,
		files: listed.map((file) => ({ file: file.file, movedFile: movedFiles.has(file.file) })),
		acceptances,
		revisions,
		retired,
	}
	// a moved base case a source's red is still asked of keeps `missing receipt`
	const asked = new Set(askedTargetsOf(moveReads).map(caseLabel))
	// cases moved out of a deleted or shrunk test file keep the base's proof (no receipt needed); a name two
	// cases share names no single case to move
	const moves = await readMoves({
		root,
		base,
		presence,
		declaration,
		files: changed,
		cases: cases.filter((testCase) => !isDuplicateMember({ testCase, duplicates })),
		vitestSelection,
	})
	const movedCases = movedCaseLabels(moves)
	const findings = findDeletedCases({ root, base, presence, ledger, changed, gone, moves })
	const resolveModule = createModuleResolver({ root })
	const listDependencies = testDependenciesReaderOf({
		root,
		changedTestCode: [...testCode.keys()],
		resolveModule,
		declaration,
		modules: reported,
	})
	/** The test code a test file depends on, read once per file. */
	function dependenciesOf(file: string): string[] {
		return listDependencies(file).dependencies
	}
	const lotBase = lotBaseToCompareOf({ root, packageJson: params.packageJson, ledger })
	const proofs = new Map<string, CaseProof>()
	const statusLines = cases.map(function statusLine(testCase): CaseStatusLine {
		const id = { file: testCase.file, name: testCase.name, project: testCase.project }
		const shown = {
			testFileHash: movedHashes.get(testCase.file) ?? testCode.get(testCase.file) ?? '',
			...(isSkippedAsWritten(testCase) && { skippedAsWritten: true as const }),
		}
		// one read per case: its line takes the status and the shown receipts, the commit hook the rest
		const proof = caseProofOf({
			root,
			ledger,
			testCase: id,
			current: {
				testFileHash: shown.testFileHash,
				caseHash: testCase.caseHash,
				dependencies: dependenciesOf(testCase.file),
			},
			declared,
		})
		proofs.set(caseLabel(id), proof)
		if (movedFiles.has(testCase.file))
			return {
				...id,
				status: 'unchanged' as const,
				flags: [],
				...shown,
				movedFile: true as const,
			}
		// an entry the store does not back is shown by its note, never again as receipts it no longer declares
		const { status, shownCounting: counting, shownSkipped: skipped } = proof
		const allNotes = caseNotesOf({
			freeze: freezeOf(testCase.file),
			declared,
			testCase: id,
			status,
			caseHash: testCase.caseHash,
			counting,
			lot: lotFolder === undefined ? undefined : basename(lotFolder),
		})
		const flags = flagsOf({ ledger, testCase: id })
		const revision = revisionLineOf({
			root,
			ledger,
			testCase: id,
			dependencies: dependenciesOf(testCase.file),
			lotBase,
			status,
			flags,
			revisions: verifiedEntriesOf(declared.revisions),
		})
		// `tdd status` prints the base's words as the first note of a `revised` case
		const notes =
			status === 'revised' && revision?.words !== undefined
				? [revision.words, ...allNotes]
				: allNotes
		return {
			...id,
			...(revision && { revision }),
			// a moved case with no receipt yet is the base's case, as a file moved with its bytes
			status:
				status === 'missing receipt' && movedCases.has(caseLabel(id)) && !asked.has(caseLabel(id))
					? 'unchanged'
					: status,
			flags,
			...(skipped.length && { skipped: [...skipped] }),
			...shown,
			caseHash: testCase.caseHash,
			dependencies: dependenciesOf(testCase.file),
			...(notes.length && { notes }),
		}
	})
	// a file no vitest config includes is no test code tdd measures
	function isMeasured(file: string): boolean {
		return !zeroCases.notVitest.includes(file) && !zeroCases.pytestIgnored.includes(file)
	}
	const unfrozenCode = unfrozen.filter(isMeasured)
	const openMeasured = openFiles.filter((open) => isMeasured(open.file))
	const helpers = acceptedOnlyHelpersOf({
		root,
		unfrozen: unfrozenCode,
		files: changed.map((file) => ({
			file: file.file,
			kinds: statusLines.filter((line) => line.file === file.file).map((line) => line.status),
		})),
		dependenciesOf,
	})
	const state: TddState = {
		cases: statusLines.map((line) => {
			const dependsOn = helpers.filter((helper) => dependenciesOf(line.file).includes(helper))
			return dependsOn.length
				? {
						...line,
						notes: [...(line.notes ?? []), ...dependsOn.map((helper) => helperNoteOf({ helper }))],
					}
				: line
		}),
		duplicates,
		unfrozen: unfrozenCode,
		openFiles: openMeasured,
		findings,
		unlisted,
		// the reds tdd green refuses, over every collected case: the gate and status print them as green does
		unaccounted: unaccountedRedsOf({
			ledger,
			root,
			base,
			files: booksFilesOf({
				files: listed,
				notVitest: zeroCases.notVitest,
				hashOf: (file) => movedHashes.get(file) ?? testCode.get(file) ?? '',
				movedFiles,
			}),
			targets: EVERY_CASE_TARGETED,
			cases,
			judged,
			accounted: new Set(cases.map(caseLabel)),
			moves: movedEntries,
			acceptances,
			revisions,
			retired,
			projectsRunning: (file) => projectsRunningFile({ selection: vitestSelection.peek(), file }),
		}),
		files: listed.map((file) => file.file),
		...(zeroCases.refused.length && { zeroCases: zeroCases.refused }),
		...(zeroCases.notVitest.length && { notVitest: zeroCases.notVitest }),
		...(zeroCases.pytestIgnored.length && { pytestIgnored: zeroCases.pytestIgnored }),
		...(hasMoves(moves) && { moves }),
		acceptances: declared.acceptances,
		revisions: declared.revisions,
		movedUses: movedUsesOf(moveReads),
	}
	return { state, proofs }
}

/** The use of each `moved` entry of the lot, read for the state: the gate and `lot status` print the same. */
function movedUsesOf(params: MovedEntryReadsParams): MovedEntryUseLine[] {
	return movedEntryReadsOf(params).map(({ entry, use }) => ({ entry, use }))
}

/** The notes of a case's line: those of the lot file's entries that name it, then the open note of its file. */
function caseNotesOf(params: {
	/** The freeze of the case's file now, read once for the file. */
	freeze: FileFreeze
	declared: Parameters<typeof notesOf>[0]['declared']
	testCase: TestCaseId
	status: CaseStatus
	caseHash: string
	counting: readonly TddReceipt[]
	lot: string | undefined
}): string[] {
	const { declared, status, counting, lot } = params
	const notes = notesOf({
		declared,
		testCase: params.testCase,
		status,
		caseHash: params.caseHash,
		counting,
		lot,
	})
	const open = openNoteOf({ freeze: params.freeze, testCase: params.testCase })
	return [...notes, ...(open === undefined ? [] : [open])]
}

/**
 * What the state reads of the lot before it judges a case, once for every path of the state (a change with test
 * files, or one whose reds all left it): the lot file's `accept` and `revised` entries, each checked against the lot
 * store, and the store's retirements of reds; or why the entries cannot be read.
 */
function readDeclaredOf(params: {
	root: string
	lotFolder: string | undefined
	ledger: TddLedger
	current: AcceptCurrents
	/** The lot's moved entries, the cases of the change now: what an accept travels along. */
	moves: readonly LotMovedEntry[]
	cases: ReadonlyArray<TestCaseId & { body: string }>
}):
	| {
			acceptances: DeclaredCaseEntry[]
			revisions: DeclaredCaseEntry[]
			retired: readonly RetiredRed[]
	  }
	| { failure: string } {
	const acceptances = readAcceptances({
		...params,
		bodyOf: bodyOfCases(params.cases),
		inChange: params.cases,
	})
	if ('failure' in acceptances) return acceptances
	const revisions = readRevisions(params)
	if ('failure' in revisions) return revisions
	// green, the hook and the gate read the retirements alike
	const retired = readRetiredReds({
		lotFolder: params.lotFolder,
		package: readPackagePrefix({ root: params.root }),
	})
	return { acceptances, revisions, retired }
}

/** The test call of each case of a run, by the case: what a carried accept is checked over (`readAcceptances`). */
export function bodyOfCases(
	cases: ReadonlyArray<TestCaseId & { body: string }>,
): (testCase: TestCaseId) => string | undefined {
	const bodies = new Map(cases.map((testCase) => [caseLabel(testCase), testCase.body]))
	return function bodyOfCase(testCase) {
		return bodies.get(caseLabel(testCase))
	}
}

/** Each case of a run at its case hash: what the readers of the lot file check its entries at. */
export function caseHashCurrentsOf(
	cases: ReadonlyArray<{ file: string; name: string; project: string; caseHash: string }>,
): AcceptCurrents {
	return new Map(
		cases.map((testCase) => {
			const id = { file: testCase.file, name: testCase.name, project: testCase.project }
			return [caseLabel(id), { testCase: id, current: { caseHash: testCase.caseHash } }]
		}),
	)
}

/**
 * What a case's line shows of the lot file's entries that name it: an unverified accept or revision (shown, never
 * counted), and the flag of a person accept a counted `accepted` status rests on.
 */
export function notesOf(params: {
	declared: { acceptances: readonly DeclaredCaseEntry[]; revisions: readonly DeclaredCaseEntry[] }
	testCase: { file: string; name: string; project: string }
	status: string
	caseHash: string
	/** The receipts of the case that count (`countingReceipts`). */
	counting: readonly TddReceipt[]
	/** The run's lot; undefined when unknown. */
	lot: string | undefined
}): string[] {
	const { declared, testCase } = params
	const person =
		params.status === 'accepted'
			? personFlagOf(
					findCaseEntry({
						entries: verifiedEntriesOf(declared.acceptances),
						testCase,
						list: 'accept',
					}),
				)
			: undefined
	return [
		// a case its own red and green prove is judged by its receipts: its accept entry is not checked
		acceptNoteOf({
			acceptances: declared.acceptances,
			testCase,
			caseHash: params.caseHash,
			counting: params.counting,
			proven: params.status === 'green',
			lot: params.lot,
		}),
		unverifiedNoteOf({ entries: declared.revisions, testCase, list: 'revised' }),
		person,
	].filter((note): note is string => note !== undefined)
}

/**
 * The change a run measures: its base (`resolveTddBase`: the lot base, or `--base <ref>`), whether that base is the
 * lot base (`isLotBase`), and its presence map (`changedTestCodeOf`); or why there is none: no base, a lot file that cannot be read, or a `gone` or
 * `moved` entry naming a path the presence map refuses (`declaredPathRefusalOf`), refused before anything is read.
 */
export function readChange(params: {
	root: string
	packageJson: PackageJson
	ledger: TddLedger
	ref: string | undefined
}): { base: string; atLotBase: boolean; presence: TestCodePresence } | { failure: string } {
	const { root, ledger } = params
	const resolved = resolveTddBase(params)
	if ('failure' in resolved) return resolved
	const base = resolved.commit
	const presence = changedTestCodeOf({ root, base })
	if ('unread' in presence) return { failure: presence.unread.text }
	const gone = readGoneEntries(root)
	if ('failure' in gone) return gone
	const moved = readMovedEntries(root)
	if ('failure' in moved) return moved
	const refusal = declaredPathRefusalOf({ root, presence, ledger, gone, moved })
	return refusal === undefined
		? { base, atLotBase: isLotBase({ ...params, resolved }), presence }
		: { failure: refusal }
}

/**
 * Whether a resolved base is the lot base: the lot base itself (kind `lot`), or a `--base <ref>` whose merge-base is
 * the lot base's commit (`--base` of the base branch); never HEAD without a base branch, nor a lot base git cannot read.
 */
function isLotBase(params: { root: string; packageJson: PackageJson; resolved: TddBase }): boolean {
	const { resolved } = params
	if (resolved.kind !== 'flag') return resolved.kind === 'lot'
	const lotBase = resolveTddBase({ root: params.root, packageJson: params.packageJson })
	return !('failure' in lotBase) && lotBase.kind === 'lot' && lotBase.commit === resolved.commit
}

/** The files of the zero-case refusals whose reason is not a listed one (their cases are not listed with hashes). */
export function unlistedZeroCaseFiles(zeroCases: readonly ZeroCaseRefusal[]): string[] {
	return zeroCases
		.filter(({ reason }) => !LISTED_ZERO_CASE_REASONS.includes(reason))
		.map(({ file }) => file)
}

/**
 * The cases of the change in the package at `root` (each with its case hash, by its label) and the test files of the
 * change: read in process by the reader `tdd status` uses (its ledger, its change at the lot base, `readTddState`); or
 * why the cases cannot be listed, a test file of the change that lists no case among them.
 */
export async function readCaseHashes(params: {
	root: string
	/** The run's declaration, when its caller read it; else read here. */
	declaration?: PackageDeclaration
}): Promise<CaseListing | TestRunFailure> {
	const { root } = params
	const packageJson = readPackageJson(root)
	const ledger = readLedger(root)
	if ('failure' in ledger) return ledger
	const change = readChange({ root, packageJson, ledger, ref: undefined })
	if ('failure' in change) return change
	const state = await readTddState({
		root,
		packageJson,
		ledger,
		...change,
		...(params.declaration && { declaration: params.declaration }),
	})
	if ('failure' in state) return state
	const notListed = [
		...state.unlisted.map(({ file }) => file),
		...unlistedZeroCaseFiles(state.zeroCases ?? []),
	]
	if (notListed.length)
		return {
			failure: fillMessage({
				template: CASES_NOT_LISTED_FAILURE,
				values: { count: String(notListed.length), files: notListed.join(', ') },
			}),
		}
	const hashes: CaseHashes = new Map(
		state.cases.flatMap(function hashed(line) {
			if (line.caseHash === undefined) return []
			const testCase = { file: line.file, name: line.name, project: line.project }
			return [[caseLabel(testCase), { testCase, caseHash: line.caseHash }] as const]
		}),
	)
	return { hashes, files: state.files }
}

/**
 * The cases of the change as the real listing reads them (`readCaseHashes`), for an accept to travel from a case absent
 * from them (a move, never a copy): read once, and only when a `moved` entry names a case. `CHANGE_UNKNOWN` when no
 * entry could carry or the listing cannot be read: nothing travels (fail closed), and `notes` names why the listing
 * failed, for the run to print.
 */
export async function readChangeCases(params: {
	root: string
	moves: readonly LotMovedEntry[]
}): Promise<{ inChange: ReadAcceptancesParams['inChange']; notes: string[] }> {
	if (!params.moves.some((move) => isCaseForm(move.to)))
		return { inChange: CHANGE_UNKNOWN, notes: [] }
	const listing = await readCaseHashes({ root: params.root })
	if ('failure' in listing)
		return {
			inChange: CHANGE_UNKNOWN,
			notes: [
				fillMessage({ template: CHANGE_LISTING_FAILED_NOTE, values: { reason: listing.failure } }),
			],
		}
	return { inChange: [...listing.hashes.values()].map((hashed) => hashed.testCase), notes: [] }
}

/** Something moved, something is ambiguous, or a base collect ran: the state carries the moves. */
function hasMoves(moves: TddMoves): boolean {
	return (
		moves.exact.groups.length +
			moves.exact.ambiguous.length +
			moves.byName.groups.length +
			moves.byName.ambiguous.length >
			0 || moves.baseCollect !== undefined
	)
}

/**
 * The lines `tdd status` and the gate print for the moves: the grouped lines, the ambiguous cases, and the
 * base collect run (with its duration) when one ran.
 */
export function movesLines(moves: TddMoves | undefined): string[] {
	if (!moves) return []
	const { grouped, ambiguous } = movedLines(moves)
	const collect = baseCollectLine(moves)
	return [...grouped, ...ambiguous, ...(collect ? [collect] : [])]
}

/**
 * Test cases the change removes: a test call of the base whose source and title are gone from its file, a
 * test file of the base deleted, a new test file that held receipts and is gone.
 */
function findDeletedCases(params: {
	root: string
	base: string
	presence: TestCodePresence
	ledger: TddLedger
	changed: readonly ChangedTestFile[]
	/** The lot file's `gone` entries. */
	gone: readonly LotGoneEntry[]
	/** The moves of the change's cases: a test call moved to another file is not gone. */
	moves?: TddMoves
}): TddFinding[] {
	const findings: TddFinding[] = []
	const sources = params.moves ? movedSources(params.moves) : new Set<string>()
	const targetTexts = movedTargetTexts({ changed: params.changed, moves: params.moves })
	for (const file of params.changed) {
		if (file.baseText === undefined) continue
		for (const call of listTestCalls({ text: file.baseText, file: file.file })) {
			if (file.text.includes(call.text)) continue
			if (sources.has(file.file) && targetTexts.some((text) => text.includes(call.text))) continue
			if (call.title !== undefined && isWrittenAsString({ text: file.text, title: call.title }))
				continue
			if (call.title !== undefined) {
				findings.push({
					verb: 'deleted',
					file: file.file,
					detail: `the test "${call.title}" of the base is gone`,
				})
				continue
			}
			// an edited call with a computed title looks deleted: the lot file may say why
			const declared = params.gone.find((entry) =>
				entryNamesFile({ entry: entry.file, file: file.file }),
			)
			findings.push(
				declared
					? { verb: 'gone', file: file.file, detail: `${UNTITLED_CALL_GONE} (${declared.reason})` }
					: { verb: 'deleted', file: file.file, detail: UNTITLED_CALL_GONE },
			)
		}
	}
	// a deleted file every test call of which moved is reported by its moved line instead; a partial move
	// keeps the deleted finding (the cases that moved nowhere)
	const { moves } = params
	for (const file of listDeletedTestFiles(params).filter(
		(file) =>
			!moves ||
			!sources.has(file) ||
			!allCallsMoved({ file, baseText: readAtBase({ ...params, file }) ?? '', moves }),
	))
		findings.push({ verb: 'deleted', file, detail: 'the test file of the base is deleted' })
	const receiptFiles = new Set(
		params.ledger.entries.flatMap((entry) => (entry.kind === 'freeze' ? [] : [entry.file])),
	)
	for (const file of receiptFiles)
		if (!existsSync(join(params.root, file)) && readAtBase({ ...params, file }) === undefined)
			findings.push({ verb: 'deleted', file, detail: 'a new test file deleted after its receipts' })
	return findings
}

/** The texts of the files cases moved into, exactly or by name. */
function movedTargetTexts(params: {
	changed: readonly ChangedTestFile[]
	moves: TddMoves | undefined
}): string[] {
	if (!params.moves) return []
	const targets = new Set(
		[...params.moves.exact.groups, ...params.moves.byName.groups].flatMap((group) => group.targets),
	)
	return params.changed.filter((file) => targets.has(file.file)).map((file) => file.text)
}

/** A finding as `tdd status` and the gate print it: `deleted  <file>  <detail>`, `gone  <file>  <detail>`. */
export function findingLine(finding: TddFinding): string {
	return `${finding.verb}  ${finding.file}  ${finding.detail}`
}

/**
 * The receipts of a case the read rule skips, as `tdd status` and the gate print them:
 * `skipped  <case>  1 accepted receipt (no longer declared)`; undefined when none is skipped.
 */
export function skippedReceiptsLine(line: CaseStatusLine): string | undefined {
	if (!line.skipped?.length) return undefined
	return `${SKIPPED_RECEIPTS_LABEL}  ${caseLabel(line)}  ${describeSkippedReceipts(line.skipped)}`
}
