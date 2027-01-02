/**
 * `dialecte tdd red|green [<test file> | <test file>::<case name>]... [--base <ref>] [--json] | status [--base <ref>] [--json]` - the
 * receipts that make the order of a lot's work visible: each new or changed test case failed for a real
 * reason before the code (red), then passed with the test code untouched (green). Receipts live in the
 * worktree's git folder.
 *
 * - `red`: runs every case of the changed test files (or of the files named). A case failing on an
 *   assertion (or on a stub's `not implemented`, or on a TypeError of existing code, inside an asserting
 *   `expect(...)`) gets a red receipt; a passing case that is new or changed is refused (it proves
 *   nothing), one the same as at the base is marked unchanged, one with a receipt and the same test call is
 *   kept, one the lot declares revised at review (a proven case, or an edited case the base provably
 *   holds) is recorded revised. A file with a refusal still records its other cases' receipts, and is frozen
 *   only when one of them is red (the refused case stays unproven); else it is recorded open, with its hash and its
 *   refused rows, unless a freeze stands at its bytes; the files without a refusal are frozen,
 *   and the changed helpers, fixtures and snapshots a red or a revised case of theirs depends on, or a
 *   `revised` entry names when every test file depending on them is frozen without a red (recorded revised),
 *   or, with no changed test file depending on them, that the unchanged test files importing them pass with
 *   (`helper-dependents.ts`). The suite infrastructure (vitest setup files and the helpers they import) is
 *   production, never frozen. A passing case a `moved` entry names carries the red of its earlier label
 *   when its test call is the one that red froze. The change is measured from the lot base
 *   (`resolveTddBase`: HEAD's fork point from the base branch, or from an open stack parent's line), or from where
 *   HEAD left `--base <ref>`; its test code is read through one presence map (`changedTestCodeOf`; a git read it cannot make stops the run, naming the read), and a `gone` or
 *   `moved` entry naming a path the change leaves unchanged, or one known nowhere, is refused before any run. An acceptance never overrides a proof: a
 *   case proven red → green keeps its proof, the line says the acceptance is not needed.
 * - Every subcommand reads a case's receipts through `countingReceipts`: an acceptance or a revision the lot
 *   file no longer declares stands for no proof.
 * - `green`: every case of the changed test files (or those named) must hold a red receipt, its file and
 *   its test call as frozen, the helpers untouched, production changed since its red, and pass.
 * - `status` (takes no file): each case of the change, the test code changed since it was frozen, the deleted cases (and
 *   the test calls of the base the lot file declares gone); `status --legend`: the tdd terms of the
 *   hand-over card's legend.
 */
import { existsSync } from 'node:fs'
import { basename, join, posix, relative, sep } from 'node:path'

import { DEFAULT_CARD_COLUMNS } from '../lib/card/card.constants.ts'
import { resolveCardColumns } from '../lib/card/render-section-card.ts'
import { floorRefusalResultOf } from '../lib/cli-floor/cli-floor.ts'
import { closestNames } from '../lib/closest-names.ts'
import { resultOf } from '../lib/command-result.ts'
import { getArg, hasFlag, positionalArguments } from '../lib/config.ts'
import { designGateOf, ownLotFolderOf } from '../lib/design/design-gate.ts'
import { readEvents } from '../lib/events/read-events.ts'
import { startStep } from '../lib/events/record-step.ts'
import { isPresent, realPathOf } from '../lib/file-system.ts'
import { computeStateHash } from '../lib/gate-records/state-hash.ts'
import { operationInProgressOf } from '../lib/git-operation.ts'
import { tryReadGit } from '../lib/git.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { TDD_LEGEND_TERMS } from '../lib/legend/legend.constants.ts'
import { renderLegend } from '../lib/legend/render-legend.ts'
import { readPackageJson } from '../lib/package-json.ts'
import { filePartOf, readPackagePrefix } from '../lib/package-path.ts'
import { printCommandResult } from '../lib/print/command-output.ts'
import { joinedOf, jsonOf, linesOf, textOf } from '../lib/print/print.ts'
import { relayedTextOf } from '../lib/print/relayed.ts'
import { formatDuration } from '../lib/progress/format-duration.ts'
import { openProcessLiveOutput } from '../lib/progress/process-live-output.ts'
import { createStepProgress } from '../lib/progress/step-progress.ts'
import { createSystemClock } from '../lib/progress/system-clock.ts'
import { ownChangeOf } from '../lib/review-rounds/own-change.ts'
import { shellWord } from '../lib/shell-quote.ts'
import { declaredMarkOf } from '../lib/store/declared-mark.ts'
import { judgedKeyOf } from '../lib/store/judged-key.ts'
import { lotFailureExit } from '../lib/store/lot-exits.ts'
import { answerNextOf } from '../lib/store/lot-next.ts'
import { readLotStateInput, registryOfLotFolder } from '../lib/store/lot-records.ts'
import { productionDriftOf } from '../lib/store/production-drift.ts'
import { takeWorktreeRunLock } from '../lib/store/run-lock.ts'
import { runningStationCheck } from '../lib/store/station-issues.ts'
import { workTreeHolding } from '../lib/store/store-folder.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { TREE_MOVED_OUTCOME } from '../lib/store/tree-moved.constants.ts'
import { readTreeOrUnreadable, treeMovedRefusalOf } from '../lib/store/tree-moved.ts'
import { isWholeGreenAsked } from '../lib/store/whole-green-asked.ts'
import { lastRedReceiptOf } from '../lib/tdd/accept-evidence.ts'
import { ACCEPT_PERSON_ROUTE } from '../lib/tdd/accept-standing.constants.ts'
import { acceptNoteOf } from '../lib/tdd/accept-standing.ts'
import { arrivedTestFilesOf, judgeArrived } from '../lib/tdd/arrived-tests.ts'
import { runCaseOnBase, runCasesOnBase, trashBaseRunLeftovers } from '../lib/tdd/base-red.ts'
import { ranGreenVerdictFieldsOf } from '../lib/tdd/base-verdict-fields.ts'
import {
	CARRIED_FLAG,
	CARRIED_FROM,
	CARRIED_PASSES_ON_BASE,
} from '../lib/tdd/carry-over.constants.ts'
import { lotCarryOf, readCarry } from '../lib/tdd/carry-over.ts'
import { CUT_PIECE_SEPARATOR } from '../lib/tdd/case-id.constants.ts'
import {
	caseLabel,
	cutPiecesOf,
	foldQuotes,
	holdsInOrder,
	isCaseForm,
	ledgerCasesOf,
} from '../lib/tdd/case-id.ts'
import { caseProofOf, isProvenAt, standsRed } from '../lib/tdd/case-proof.ts'
import { createSkippedAsWrittenReader, frozenHashOf } from '../lib/tdd/case-status.ts'
import { firstLine, notARed } from '../lib/tdd/classify-failure.ts'
import { countingReceipts, isProvenRedThenGreen, receiptsOf } from '../lib/tdd/counting-receipts.ts'
import {
	cannotJudgeReasonOf,
	coveredVerdictOf,
	coveringEntryOf,
	overlayFieldsOf,
	testCodeChangedRefusal,
} from '../lib/tdd/covered-on-base.ts'
import { isDataDependency } from '../lib/tdd/data-dependency.ts'
import {
	duplicateReasonOf,
	findDuplicateCaseIds,
	isDuplicateMember,
} from '../lib/tdd/duplicate-case-ids.ts'
import { refusedByFailedRun } from '../lib/tdd/failed-green-run.ts'
import {
	freezeReaderOf,
	openFileLinesOf,
	openFileReadOf,
	openNoteOf,
	openRecordOf,
} from '../lib/tdd/file-freeze.ts'
import {
	booksFilesOf,
	isFileAsFrozen,
	judgedAmong,
	namesNothing,
	unaccountedLine,
	unaccountedRedsOf,
} from '../lib/tdd/green-books.ts'
import { GREEN_HOOK_PARTS_TEXTS } from '../lib/tdd/green-hook-parts.constants.ts'
import {
	planGreenHookParts,
	planRedHookParts,
	runGreenHookParts,
} from '../lib/tdd/green-hook-parts.ts'
import { redOutdatedRefusalOf } from '../lib/tdd/green-outdated.ts'
import {
	budgetDependents,
	judgeHelpers,
	listOrphanHelpers,
	listUnchangedDependents,
} from '../lib/tdd/helper-dependents.ts'
import { listMisplacedHelpers, misplacedHelperLinesOf } from '../lib/tdd/helper-placement.ts'
import { NO_MOVED_FILES } from '../lib/tdd/judged-by-green.constants.ts'
import { isCaseJudgedByGreen } from '../lib/tdd/judged-by-green.ts'
import { lastEditUnproven } from '../lib/tdd/last-edit-unproven.ts'
import {
	confirmAcceptances,
	findCaseEntry,
	readAcceptances,
	readDeclaredCases,
	readRevisions,
	readMovedEntries,
	findMovedFroms,
	isRevisedCase,
	revisionOfHelper,
	unverifiedNoteOf,
	verifiedEntriesOf,
} from '../lib/tdd/lot-declaration.ts'
import { evidenceLinesOf } from '../lib/tdd/lot-symbol-evidence-lines.ts'
import { createModuleResolver } from '../lib/tdd/module-resolver.ts'
import { MOVED_BASE_LINES } from '../lib/tdd/moved-base.constants.ts'
import { movedCaseLabels } from '../lib/tdd/moved-cases.ts'
import { chainKnownOf } from '../lib/tdd/moved-chain.ts'
import { supersededLinesOf } from '../lib/tdd/moved-entry-use.ts'
import { holdsCallOf, sourceVerdictOf } from '../lib/tdd/moved-source-verdict.ts'
import { listOwnCode, targetResolverOf } from '../lib/tdd/own-code.ts'
import { readPackageDeclaration } from '../lib/tdd/package-declaration.ts'
import {
	filesMovedBack,
	readProductionState,
	rollbackCasesOf,
} from '../lib/tdd/production-states.ts'
import { pythonBaseTextsOf } from '../lib/tdd/python-case.ts'
import { applyMoves, readMoves } from '../lib/tdd/read-moves.ts'
import {
	readRetiredRedsOf,
	retiredCutOf,
	sourcesUpToRetired,
	withoutRetired,
} from '../lib/tdd/retired-reds.ts'
import {
	answerWordsOf,
	lotAnswerOf,
	lotBaseToCompareOf,
	owesAnswer,
	revisedWordsOf,
} from '../lib/tdd/revised-on-base.ts'
import {
	guardCasesOf,
	guardRunCaseOf,
	isGuardAt,
	wholeStateReturnOf,
} from '../lib/tdd/rollback-guard.ts'
import {
	ACCEPTED_ONLY_HELPER_ROUTE,
	GREEN_HELPER_ROUTE_POINTER,
	ANSWERS_RECORDED_FIRST,
	ANSWERS_SEPARATOR,
	NAMED_GREEN_NOTE,
	STATION_ENDED_FIRST,
	WRITTEN_AFTER_CODE_PERSON_NOTE,
	WRITTEN_AFTER_CODE_STATION_NOTE,
	WRITTEN_AFTER_CODE_WHERE,
} from '../lib/tdd/route-notes.constants.ts'
import {
	acceptedOnlyHelpersOf,
	helpersOutsideRunOf,
	unfrozenHelpersNoteOf,
} from '../lib/tdd/route-notes.ts'
import { runTestCases, testFileOf } from '../lib/tdd/run-test-cases.ts'
import { everyCaseSelected } from '../lib/tdd/run-time-skip.constants.ts'
import {
	caseHashOfBody,
	isTargeted,
	modulesOf,
	parseTargets,
	resolveTargets,
	targetedNames,
	readRunCases,
	targetFiles,
} from '../lib/tdd/select-cases.ts'
import {
	appendEntries,
	hashChangedTestCode,
	hashTestCode,
	hashTestCodeText,
	isTestFile,
	leftOutOnlyPatternOf,
	listChangedTestFiles,
	listDeletedTestFiles,
	listMovedTestFiles,
	listTestFilesOfChange,
	provenElsewhereLines,
	readLedger,
	readSyncOutputs,
	unnamedReceiptsLines,
} from '../lib/tdd/tdd-files.ts'
import { recordedTddRun, tddLogResultOf } from '../lib/tdd/tdd-runs.ts'
import {
	bodyOfCases,
	caseHashCurrentsOf,
	findingLine,
	movesLines,
	readChange,
	readChangeCases,
	readTddState,
	skippedReceiptsLine,
} from '../lib/tdd/tdd-state.ts'
import {
	ACCEPTANCE_NOT_NEEDED,
	CHANGED_AND_PASSES,
	DUPLICATE_LABEL,
	FROZEN_AFTER_RED,
	LEFT_OUT_BY_NAME,
	GUARD_FLAKY_LINE,
	HELPER_DEPENDENT_OUTSIDE_RUN,
	HELPER_DEPENDENTS_LIMIT,
	HELPER_DEPENDENTS_OVER_LIMIT,
	HELPER_DEPENDENTS_STEP,
	MODULE_MOCK_REASON,
	MODULE_MOCK_REFUSAL,
	VITEST_PROJECTS_STEP,
	VITEST_VI_BINDING,
	CUT_TITLE_RED_RECEIPT,
	GUARD_RECEIPT_KINDS,
	NO_RED_RECEIPT,
	NOT_RUN_CASE_STATES,
	NOTHING_CHANGED_SINCE_RED,
	ONLY_REFUSAL,
	ROLLBACK_REFUSAL_PREFIX,
	ROLLBACK_REFUSALS,
	ROLLBACK_ROUTE,
	ROLLBACK_ROUTE_NO_LOT,
	PRODUCTION_MOVED_REFUSAL,
	MOVED_CALL_DIFFERS,
	MOVED_CONFTESTS_DIFFER,
	MOVED_DEPENDENCY_DIFFERS,
	MOVED_FROM,
	CONFTEST_FILE_PATTERN,
	MOVED_BASE_RUN_STEP,
	MOVED_NO_OWN_CODE,
	MOVED_NO_RED,
	MOVED_OWN_CODE_DIFFERS,
	MOVED_PASSES_ON_BASE,
	OVERLAID_ADDITIVE_NOTE,
	OVERLAID_NOTE,
	PROOF_KINDS,
	PYTHON_FILE_PATTERN,
	PROVES_NOTHING,
	RED_KINDS,
	REVISION_NOT_NEEDED,
	ROLLBACK_EARLIER_RED,
	ROLLBACK_LINE,
	ROLLBACK_NO_GREEN_ROUTE,
	ROLLBACK_NOT_COUNTED_END,
	ROLLBACK_UNCOUNTED_ROUTES,
	RUNNER_DISPLAY_NAMES,
	SKIPPED_AT_THIS_RUN,
	SKIPPED_RECEIPT_REASONS,
	UNREAD_SETUP_LINE,
	UNRESOLVED_IMPORT_HINT,
	TDD_SUBCOMMANDS,
	TDD_STATUS_TAKES_NO_WORD,
	TDD_UNMATCHED_CLOSEST_LIMIT,
	TDD_UNMATCHED_NAME,
	TDD_UNMATCHED_NAME_NO_CHANGE,
	COVERED_BASE_RUN_REFUSED,
	DID_NOT_RUN_ON_BASE,
	MISSING_EXPORT_ROUTE,
} from '../lib/tdd/tdd.constants.ts'
import { WRITTEN_AFTER_CODE } from '../lib/tdd/tdd.constants.ts'
import { testDependenciesReaderOf } from '../lib/tdd/test-dependencies.ts'
import { findOnlyMarkers, isTableTitledAt, moduleMockCalls } from '../lib/tdd/test-source.ts'
import { TESTS_RECORD_STEP } from '../lib/tdd/tests-record.constants.ts'
import { refreshTddPart, testsRecordFolderOf } from '../lib/tdd/tests-record.ts'
import { readVitestConfigs } from '../lib/tdd/vitest-configs.ts'
import {
	createVitestSelectionReader,
	projectsRunningFile,
	selectionNotes,
	sharingProjectOf,
} from '../lib/tdd/vitest-selection.ts'
import { judgeZeroCaseFiles, zeroCaseLines } from '../lib/tdd/zero-case-verdict.ts'
import { LOT_FILE } from '../lib/worktree/worktree.constants.ts'
import { testStationRouteOf } from './test-station-route.ts'

import type { CommandResult } from '../lib/command-result.types.ts'
import type { EndStepParams } from '../lib/events/record-step.types.ts'
import type { ReadAcceptancesParams } from '../lib/tdd/accept-chain.types.ts'
import type { ArrivedRun } from '../lib/tdd/arrived-tests.types.ts'
import type { BaseRedVerdict } from '../lib/tdd/base-red.types.ts'
import type { Carry, LotCarryParams } from '../lib/tdd/carry-over.types.ts'
import type { ProofCurrent } from '../lib/tdd/case-proof.types.ts'
import type { GreenHookPlan, GreenHookRun } from '../lib/tdd/green-hook-parts.types.ts'
import type { TddRunSteps } from '../lib/tdd/tdd-runs.types.ts'
import type {
	CountingReceipts,
	DeclaredCaseEntry,
	LotCaseEntry,
	LotMovedEntry,
	MovedCarry,
	ModuleResolver,
	MovedFrom,
	ModuleMockRefusal,
	OutdatingFreeze,
	ProductionState,
	OwnCodeStatement,
	OwnCodeVerdict,
	ChangedTestFile,
	DuplicateCaseId,
	GuardCase,
	HelperVerdict,
	NamedPath,
	OpenFile,
	ReceiptFlag,
	RedJudgement,
	ReportedModule,
	RevisedHelper,
	RunCase,
	RunDeclarations,
	RunnerEnd,
	RunnerObserver,
	RunnerParams,
	GreenRun,
	RedRun,
	TddContext,
	UnlistedFile,
	TddRunAdmission,
	TddEntry,
	TddFreeze,
	FileFreeze,
	TddLedger,
	TddReceipt,
	TddSubcommand,
	TddTargets,
	CutTitlePair,
	TestCaseId,
	TestDependencies,
	TestRunFailure,
	VitestSelectionReader,
	ProbeAnnouncer,
} from '../lib/tdd/tdd.types.ts'
import type { TestCodePresence } from '../lib/tdd/test-code-presence.types.ts'
import type { TddRunParams, TddTreeMoved } from './tdd.types.ts'

export async function run(argv: string[]): Promise<void> {
	// a cli older than the package asks for runs no subcommand, before any live output opens
	const floorRefusal = floorRefusalResultOf({
		cwd: process.cwd(),
		argv,
		command: 'tdd',
		invokedPath: process.argv[1],
	})
	if (floorRefusal !== undefined) {
		await printCommandResult({ result: floorRefusal })
		return
	}
	const result = await runTdd({
		cwd: process.cwd(),
		argv,
		now: () => new Date(),
		// the legend's width: the terminal's columns, else $COLUMNS, else 80
		columns: resolveCardColumns({
			terminalColumns: process.stdout.isTTY ? process.stdout.columns : undefined,
			environmentColumns: process.env.COLUMNS,
		}),
		...(!hasFlag(argv, 'json') && { live: openProcessLiveOutput() }),
	})
	await printCommandResult({ result })
}

export async function runTdd(params: TddRunParams): Promise<CommandResult> {
	const [subcommand] = positionalArguments({ argv: params.argv, valueOptions: ['base'] })
	if (subcommand !== 'red' && subcommand !== 'green') return await runTddHeld(params)
	// a run holds the lot's run lock from its start to its end: a second one is refused before it reads anything
	const lock = takeWorktreeRunLock({ worktree: params.cwd, json: hasFlag(params.argv, 'json') })
	if ('refusal' in lock) return lock.refusal
	try {
		function run(steps: TddRunSteps): Promise<CommandResult> {
			return runTddHeld({ ...params, ...steps })
		}
		return await recordedTddRun({ params, verb: subcommand, run })
	} finally {
		lock.release()
	}
}

async function runTddHeld(params: TddRunParams & TddRunSteps): Promise<CommandResult> {
	const { cwd: root, argv } = params
	const [subcommand, ...words] = positionalArguments({ argv, valueOptions: ['base'] })
	if (!isSubcommand(subcommand))
		return resultOf({
			exitCode: 2,
			lines: [
				'tdd: red | green [<test file> | <test file>::<case name>]... [--base <ref>] [--json] | status [--base <ref>] [--json] [--flags] | status --legend | log [<run>] [--json]',
			],
		})
	// the legend needs no package: printed before any is looked up
	if (subcommand === 'status' && hasFlag(argv, 'legend'))
		return legendResultOf(params.columns ?? DEFAULT_CARD_COLUMNS)
	if (subcommand === 'log') return tddLogResultOf({ cwd: root, argv, words })
	if (subcommand === 'status' && words.length > 0)
		return resultOf({ exitCode: 2, lines: [TDD_STATUS_TAKES_NO_WORD] })
	const targets = parseTargets({ words, root, prefix: readPackagePrefix({ root }) })
	if ('refusal' in targets)
		return resultOf({ exitCode: 2, lines: [`tdd ${subcommand}: ${targets.refusal}`] })
	// before the change is read: mid-operation it would be read against the old base
	const operation = subcommand === 'status' ? undefined : operationInProgressOf({ root })
	if (operation !== undefined) {
		const template = MOVED_BASE_LINES[operation === 'squash' ? 'midSquash' : 'midOperation']
		return resultOf({ exitCode: 2, lines: [fillMessage({ template, values: { subcommand } })] })
	}
	// taken before anything the run judges is read: what changes from here on was not judged
	const judged =
		subcommand === 'green' && getArg(argv, 'base') === undefined ? judgedOf({ root }) : undefined
	// read once, at the lot base, and handed to every judge of the run
	const read = readPackageDeclaration({ root, ref: getArg(argv, 'base') })
	if ('unread' in read)
		return resultOf({ exitCode: 1, lines: [`tdd ${subcommand}: ${read.unread.text}`] })
	const { declaration, note } = read
	const packageJson = readPackageJson(root)
	const ledger = readLedger(root)
	if ('failure' in ledger)
		return resultOf({ exitCode: 1, lines: [`tdd ${subcommand}: ${ledger.failure}`] })
	const change = readChange({ root, packageJson, ledger, ref: getArg(argv, 'base') })
	if ('failure' in change)
		return resultOf({ exitCode: 1, lines: [`tdd ${subcommand}: ${change.failure}`] })
	const context: TddContext & TddRunSteps = {
		root,
		packageJson,
		declaration,
		...change,
		syncOutputs: readSyncOutputs(root),
		json: hasFlag(argv, 'json'),
		onStep: params.onStep,
		flagsOnly: hasFlag(argv, 'flags'),
		now: params.now,
		targets,
		ledger,
		retired: readRetiredRedsOf({ root }),
		...(params.live && {
			progress: createStepProgress({ live: params.live, clock: createSystemClock() }),
		}),
	}
	const admitted = admitLot({ root, change, subcommand })
	if ('refusal' in admitted) return admitted.refusal
	if (subcommand === 'red' || subcommand === 'green') {
		trashBaseRunLeftovers()
		// the state this run judges: its record is written only while the tree is still it
		const startHash = stepEndStateHashOf(root)
		const { unchecked, driftLine, ...admission } = admitRun({ context, subcommand })
		/** The result with the `!` lines of the checks not made, and the declaration's note, under it. */
		function underStationLine(result: CommandResult): CommandResult {
			const lines = [unchecked, driftLine, note]
			return underRunLines({ result, lines, json: context.json })
		}
		const narrowed = subcommand === 'green' && namesTestTarget(context)
		// the plan reads the gate source: only a run that is admitted, or refused for no test file alone, asks for it
		const plan =
			'refusal' in admission && admission.noTestFile !== true
				? undefined
				: greenPartsPlanOf({ context, subcommand })
		// a whole green's parts still run when the change holds no test file: that refusal is theirs to lift
		const noCasesToJudge =
			subcommand === 'green' &&
			'refusal' in admission &&
			admission.noTestFile === true &&
			plan?.kind === 'parts'
		if ('refusal' in admission && !noCasesToJudge) return underStationLine(admission.refusal)
		if (plan?.kind === 'refused') return underStationLine(plan.result)
		// the step's events: its lot from the worktree; a refused run writes none; the end after the ledger entry (D12)
		const recorder = startStep({ cwd: root, step: `tdd-${subcommand}`, heavy: false })
		let atEnd: string | null = null
		/** The end's state hash, asked by the recorder only when it writes the end (R3-2). */
		function endStateHash(): string | null {
			atEnd ??= stepEndStateHashOf(root)
			return atEnd
		}
		/** A red's end carries the fingerprint of the test code it ran, asked the same way. */
		const redTests = subcommand === 'red' ? { tests: () => ownChangeOf({ root }).tests } : undefined
		try {
			const unproven = subcommand === 'red' ? unprovenEditOf({ root }) : undefined
			const parts =
				plan?.kind === 'parts'
					? await runGreenHookParts({
							root,
							plan: plan.parts,
							...(unproven && { unproven: { ...unproven, declaration } }),
						})
					: undefined
			if (parts?.passed === false) {
				recorder.end({ exit: parts.result.exitCode, stateHash: endStateHash })
				return underStationLine(parts.result)
			}
			const result =
				'refusal' in admission
					? await noCasesResultOf(context)
					: subcommand === 'red'
						? await runRed({ context, admission, carry: admitted.carry, startHash })
						: await runGreen({ context, admission, startHash })
			if ('treeMoved' in result) {
				// nothing was recorded: the step ends with its outcome, no exit, and the command exits 1
				recorder.end({ outcome: TREE_MOVED_OUTCOME, stateHash: endStateHash, ...redTests })
				const moved = lotFailureExit({ lines: [result.treeMoved], json: hasFlag(argv, 'json') })
				return underStationLine(moved)
			}
			recorder.end({
				exit: result.exitCode,
				stateHash: endStateHash,
				...redTests,
				...(narrowed && { narrowed: true }),
				// a tree that moved during the run is not the one judged: its state proves nothing
				...(judged && startHash !== null && endStateHash() === startHash && { judged }),
			})
			const forgiven = parts?.passed ? parts.forgiven : undefined
			return underStationLine(underForgivenSteps({ result, forgiven, json: context.json }))
		} catch (error) {
			recorder.end({ exit: 1, stateHash: endStateHash, ...redTests })
			throw error
		}
	}
	const status = await runStatus(context)
	return underRunLines({ result: status, lines: [note], json: context.json })
}

/** The result with the lines of the run under it; `--json` stays as it is. */
function underRunLines(params: {
	result: CommandResult
	lines: ReadonlyArray<string | undefined>
	json: boolean
}): CommandResult {
	const { result, json } = params
	const lines = params.lines.filter((line): line is string => line !== undefined)
	if (json || lines.length === 0) return result
	return { ...result, output: joinedOf([result.output, textOf(lines)]) }
}

/**
 * What a red or green answers when its tree moved before its ledger write: the moved tree (its step ends with the
 * outcome `tree moved`), or a tree whose state could not be read, refused as a plain failure (exit 1).
 */
function treeRefusalAnswerOf(params: {
	refusal: { kind: 'moved' | 'unreadable'; line: string }
	json: boolean
}): CommandResult | TddTreeMoved {
	if (params.refusal.kind === 'moved') return { treeMoved: params.refusal.line }
	return lotFailureExit({ lines: [params.refusal.line], json: params.json })
}

/** True when a `tdd` run names a test file or a case. */
function namesTestTarget(context: TddContext): boolean {
	return context.targets.files.length > 0 || context.targets.cases.length > 0
}

/** The tree of the last implementer or fixer of the lot, when no whole green proved that run; `undefined` otherwise. */
function unprovenEditOf(params: { root: string }): { endTree: string | undefined } | undefined {
	const lotFolder = ownLotFolderOf({ cwd: params.root })
	const workTree = workTreeHolding({ from: params.root })
	if (lotFolder === undefined || workTree === undefined) return undefined
	const { events } = readEvents({ file: join(lotFolder, STORE_FILES.events) })
	const end = lastEditUnproven({ events, worktree: realPathOf(workTree) })
	if (end === undefined) return undefined
	return { endTree: typeof end.stateTree === 'string' ? end.stateTree : undefined }
}

/** A red that went on past failing steps: their lines and the one `!` line above its own; `--json` stays as it is. */
function underForgivenSteps(params: {
	result: CommandResult
	forgiven: Extract<GreenHookRun, { passed: true }>['forgiven']
	json: boolean
}): CommandResult {
	const { result, forgiven } = params
	if (forgiven === undefined || params.json) return result
	const line = fillMessage({
		template: GREEN_HOOK_PARTS_TEXTS.forgiven,
		values: { step: forgiven.steps[0] },
	})
	return { ...result, output: joinedOf([forgiven.output, textOf([line]), result.output]) }
}

/** The parts a run does first: a green's (`planGreenHookParts`), or the check and rules of a red. */
function greenPartsPlanOf(params: {
	context: TddContext
	subcommand: 'red' | 'green'
}): GreenHookPlan {
	const { root } = params.context
	const inLot = ownLotFolderOf({ cwd: root }) !== undefined
	if (params.subcommand === 'red') return planRedHookParts({ root, inLot })
	return planGreenHookParts({ root, narrowed: namesTestTarget(params.context), inLot })
}

/** `status --legend`: the legend of the status terms, wrapped to the width. */
function legendResultOf(width: number): CommandResult {
	return { exitCode: 0, output: renderLegend({ groups: [TDD_LEGEND_TERMS], width }) }
}

/**
 * What a red run in a lot's worktree reads of its lot before any run, or the refusal (exit 2) that stops it there: its
 * required design approved before its tests (DESIGN-GATE), at the run's one base; then, for a lot rebuilt with
 * `lot start --from`, its carry records (`readCarry`), untrusted ones refusing the run before anything is recorded.
 * Any other subcommand, or a worktree of no lot, reads nothing.
 */
function admitLot(params: {
	root: string
	change: { base: string; presence: TestCodePresence }
	subcommand: TddSubcommand
}): { carry: Carry | undefined } | { refusal: CommandResult } {
	const { root } = params
	if (params.subcommand !== 'red') return { carry: undefined }
	const designRefusal = redDesignRefusalOf({ root, change: params.change })
	if (designRefusal !== undefined)
		return { refusal: resultOf({ exitCode: 2, lines: [designRefusal] }) }
	// the lot's own worktree only: a review throwaway of the lot carries nothing (design B6)
	const lotFolder = ownLotFolderOf({ cwd: root })
	const carry =
		lotFolder === undefined
			? undefined
			: readCarry({ lotFolder, package: readPackagePrefix({ root }) })
	if (carry !== undefined && 'failure' in carry)
		return { refusal: resultOf({ exitCode: 2, lines: [`tdd red: ${carry.failure}`] }) }
	return { carry }
}

/**
 * The key and the declared mark a green of the lot is judged under; none outside the lot's own worktree, for a package
 * below its root, or when either cannot be read.
 */
function judgedOf(params: { root: string }): EndStepParams['judged'] {
	const { root } = params
	const lotFolder = ownLotFolderOf({ cwd: root })
	const worktree = workTreeHolding({ from: root })
	if (lotFolder === undefined || worktree === undefined) return undefined
	if (realPathOf(worktree) !== realPathOf(root)) return undefined
	const key = judgedKeyOf({ root })
	const declared = declaredMarkOf({ worktree: root, lotFolder })
	return key === undefined || declared === undefined ? undefined : { key, declared }
}

/**
 * The state hash a `red` or `green` step end carries (D29, D30): the hash of the tree the run handed over, as the gate
 * records it; null when it cannot be computed (the end is recorded all the same, never a refusal). Given to the
 * recorder as a function: it runs only when the end is written, never outside a lot (R3-2).
 */
function stepEndStateHashOf(root: string): string | null {
	try {
		return computeStateHash(root)
	} catch {
		return null
	}
}

/**
 * What a `red` or `green` run reads before it runs, or the refusal that stops it there. First the lot's running edit
 * station: a file it may not write refuses the run; a check not made gives the `!` line in `unchecked`. Then, for a
 * red, production changed since the last edit station ended: refused, or not checked (`driftLine`, and the mark).
 */
function admitRun(params: { context: TddContext; subcommand: 'red' | 'green' }): (
	| TddRunAdmission
	| { refusal: CommandResult; noTestFile?: true }
) & {
	unchecked?: string
	driftLine?: string
} {
	const { context, subcommand } = params
	const check = runningStationCheck({
		cwd: context.root,
		verb: `tdd ${subcommand}`,
		declaration: context.declaration,
	})
	if (check.kind === 'refused') return { refusal: resultOf({ exitCode: 1, lines: check.lines }) }
	const unchecked = check.kind === 'unchecked' ? { unchecked: check.line } : {}
	// a lot's own worktree only: elsewhere no edit station hands anything over
	const lotFolder = subcommand === 'red' ? ownLotFolderOf({ cwd: context.root }) : undefined
	const worktree = lotFolder && workTreeHolding({ from: context.root })
	const drift =
		lotFolder && worktree ? productionDriftOf({ lotFolder, worktree, verb: 'tdd red' }) : undefined
	if (drift?.kind === 'refused')
		return { refusal: resultOf({ exitCode: 2, lines: drift.lines }), ...unchecked }
	const admission = admitChange(params)
	if (drift?.kind !== 'unchecked') return { ...admission, ...unchecked }
	return { ...admission, ...unchecked, driftUnchecked: drift.mark, driftLine: drift.line }
}

/**
 * What the change of a `red` or `green` run gives, or the refusal that stops it: test code changed since the
 * last red (`green` only), no test file new or changed, an unreadable lot file. A green runs the test files moved with
 * their bytes too (their cases are the base's: a green proves them passing); a red leaves them out.
 */
function admitChange(params: {
	context: TddContext
	subcommand: 'red' | 'green'
}): TddRunAdmission | { refusal: CommandResult; noTestFile?: true } {
	const { context, subcommand } = params
	const { root, ledger } = context
	const testCode = hashChangedTestCode(context)
	/** The file, with the pattern when the build config alone makes it test code. */
	function named(file: string): string {
		const pattern = leftOutOnlyPatternOf({ root, file, declaration: context.declaration })
		return pattern === undefined
			? file
			: fillMessage({ template: LEFT_OUT_BY_NAME, values: { file, pattern } })
	}
	if (subcommand === 'green') {
		const changedHelpers = [...testCode]
			.filter(
				([file, hash]) => !isTestFile({ root, file }) && frozenHashOf({ ledger, file }) !== hash,
			)
			.map(([file]) => file)
		if (changedHelpers.length)
			return {
				refusal: resultOf({
					exitCode: 1,
					lines: [
						`tdd green: test code changed since the last red run: ${changedHelpers.map(named).join(', ')} - ${FROZEN_AFTER_RED}`,
						GREEN_HELPER_ROUTE_POINTER,
					],
				}),
			}
	}
	const changed = listChangedTestFiles(context)
	const moved = subcommand === 'green' ? listMovedTestFiles(context) : []
	const testFilesOfChange = listTestFilesOfChange({ changed, moved })
	const { files, unmatched } = targetFiles({
		changed: testFilesOfChange,
		targets: context.targets,
	})
	if (unmatched.length > 0)
		return {
			refusal: resultOf({
				exitCode: 1,
				lines: unmatchedLinesOf({
					subcommand,
					unmatched,
					candidates: testFilesOfChange.map((file) => file.file),
				}),
			}),
		}
	const noFileLines = [`tdd ${subcommand}: no test file new or changed since the base`]
	const noFileRefusal = {
		refusal: resultOf({ exitCode: 1, lines: noFileLines }),
		noTestFile: true as const,
	}
	if (files.length === 0 && subcommand === 'green') {
		// no file in the change, but a red whose file left it is still owed: refused with its lines
		const moves = readMovedEntries(root)
		if ('failure' in moves)
			return { refusal: resultOf({ exitCode: 1, lines: [`tdd green: ${moves.failure}`] }) }
		// no case of the change runs here, so no acceptance or revision counts a receipt: the books read the ledger alone
		const orphaned = unaccountedRedsOf({
			ledger,
			root,
			base: context.base,
			files: [],
			targets: context.targets,
			cases: [],
			accounted: new Set(),
			moves,
			acceptances: [],
			revisions: [],
			retired: context.retired,
			projectsRunning: () => undefined,
		}).map(unaccountedLine)
		if (orphaned.length === 0) return noFileRefusal
		// a refusal that names reds is no plain no-file refusal: it carries no `noTestFile` mark
		return { refusal: resultOf({ exitCode: 1, lines: [...noFileLines, ...orphaned] }) }
	}
	// the lists read for their shape before any run; their entries are checked against the lot store with the cases
	for (const list of ['accept', 'revised'] as const) {
		const entries = readDeclaredCases({ path: join(root, LOT_FILE), list })
		if ('failure' in entries)
			return {
				refusal: resultOf({ exitCode: 1, lines: [`tdd ${subcommand}: ${entries.failure}`] }),
			}
	}
	const moves = readMovedEntries(root)
	if ('failure' in moves)
		return { refusal: resultOf({ exitCode: 1, lines: [`tdd ${subcommand}: ${moves.failure}`] }) }
	const resolveModule = createModuleResolver({ root })
	if (subcommand === 'red') {
		const helpers = listMisplacedHelpers({
			root,
			base: context.base,
			presence: context.presence,
			declaration: context.declaration,
			syncOutputs: context.syncOutputs,
			resolveModule,
			ledger,
		})
		if (helpers.length > 0)
			return { refusal: resultOf({ exitCode: 1, lines: misplacedHelperLinesOf({ helpers }) }) }
	}
	// a red run with no test file still runs for a changed helper differing from its last freeze: it may freeze it
	if (
		files.length === 0 &&
		!(namesNothing(context.targets) && hasHelperToFreeze({ root, ledger, testCode }))
	)
		return noFileRefusal
	return {
		testCode,
		changed,
		files,
		moved,
		lotFolder: ownLotFolderOf({ cwd: root }),
		moves,
		configs: readVitestConfigs({ root }),
		resolveModule,
	}
}

/**
 * The lot file's `accept` and `revised` entries of a run, each checked against the lot store at the run's cases as they
 * are now (design LEH-SKW A1, A2), and those that count; or why they cannot be read.
 */
function readRunDeclarations(params: {
	root: string
	lotFolder: string | undefined
	ledger: TddLedger
	cases: readonly RunCase[]
	/** The lot's moved entries. */
	moves: readonly LotMovedEntry[]
	/** The cases of the real change (`readChangeCases`), never the run's own cases: a run may read a subset of it. */
	inChange: ReadAcceptancesParams['inChange']
}): RunDeclarations | { failure: string } {
	const { root, lotFolder, ledger } = params
	const acceptances = readAcceptances({
		root,
		lotFolder,
		ledger,
		current: caseHashCurrentsOf(params.cases),
		moves: params.moves,
		bodyOf: bodyOfCases(params.cases),
		inChange: params.inChange,
	})
	if ('failure' in acceptances) return acceptances
	const revisions = readRevisions({ root, lotFolder })
	if ('failure' in revisions) return revisions
	return {
		declared: { acceptances, revisions },
		acceptances: verifiedEntriesOf(acceptances),
		revisions: verifiedEntriesOf(revisions),
	}
}

/**
 * One refusal line per named file matching no test file of the change, in the order named: the word as written (the
 * first word that reads to it), its read form when it differs, and the changed test files closest to it.
 */
function unmatchedLinesOf(params: {
	subcommand: 'red' | 'green'
	unmatched: readonly NamedPath[]
	candidates: readonly string[]
}): string[] {
	const { subcommand, candidates } = params
	return params.unmatched.map(({ written, path }) => {
		const values = {
			subcommand,
			written,
			readAs: filePartOf(written) === path ? '' : ` (read as ${path})`,
			closest: closestNames({
				name: path,
				candidates,
				limit: TDD_UNMATCHED_CLOSEST_LIMIT,
			}).join(', '),
			count: String(candidates.length),
		}
		return fillMessage({
			template: candidates.length === 0 ? TDD_UNMATCHED_NAME_NO_CHANGE : TDD_UNMATCHED_NAME,
			values,
		})
	})
}

/** A changed helper differs from its last freeze: a red run may freeze it (a `revised` entry, or its dependents). */
function hasHelperToFreeze(params: {
	root: string
	ledger: TddLedger
	testCode: ReadonlyMap<string, string>
}): boolean {
	return [...params.testCode].some(
		([file, hash]) =>
			!isTestFile({ root: params.root, file }) &&
			frozenHashOf({ ledger: params.ledger, file }) !== hash,
	)
}

/**
 * A red's run of the files it can run, then its command-line targets resolved against what the run reported: the run's
 * failure or the targets' refusal (nothing is recorded before either), else the context holding the resolved targets,
 * the modules, the cases and how long the head run took.
 */
async function runAndResolveRed(params: {
	admitted: TddContext
	runnable: readonly ChangedTestFile[]
}): Promise<RedRun> {
	const { admitted, runnable } = params
	const { root } = admitted
	const clock = createSystemClock()
	const startedAt = clock.now()
	const modules = runnable.length
		? await announcedRun({
				context: admitted,
				subcommand: 'red',
				files: runnable.map((file) => file.file),
				filter: targetedFilter(admitted.targets),
				baseTexts: pythonBaseTextsOf(runnable),
				ownCode: true,
			})
		: []
	const headRunMs = Math.max(1, clock.now() - startedAt)
	if ('failure' in modules)
		return { result: runFailureResult({ subcommand: 'red', failure: modules }) }
	const listed = readRunCases({
		root,
		declaration: admitted.declaration,
		syncOutputs: admitted.syncOutputs,
		modules,
		files: runnable,
	})
	// a target naming no case refuses the run before anything is recorded
	const targeted = resolveRunTargets({
		context: admitted,
		modules,
		run: listed,
		runFiles: runnable,
		skipStands: createSkippedAsWrittenReader({
			root,
			texts: new Map(runnable.map((file) => [file.file, file.text])),
			modules,
		}),
	})
	if ('refusal' in targeted) return { result: targeted.refusal }
	const context: TddContext = { ...admitted, targets: targeted.targets }
	return { context, modules, listed, headRunMs }
}

async function runRed(params: {
	context: TddContext
	admission: TddRunAdmission
	/** What the lot was started from (`lot start --from`); undefined: it carries nothing. */
	carry: Carry | undefined
	/** The state the run started on; its ledger entries are written only while the tree is still it. */
	startHash: string | null
}): Promise<CommandResult | TddTreeMoved> {
	// `admitted` holds the command line's targets; `context` (after the run) holds the cases the run resolved them to
	const admitted = withSelectionReader({ context: params.context, files: params.admission.files })
	const { root } = admitted
	const { testCode, changed, files, resolveModule } = params.admission
	const lines: string[] = []
	const entries: TddEntry[] = []
	const at = admitted.now().toISOString()
	const production = readProductionState(admitted)
	// a folder among the production paths cannot be hashed: refused before anything runs or is recorded
	if ('refusal' in production) return resultOf({ exitCode: 2, lines: [production.refusal] })
	const productionHash = production.hash
	// a red is never taken on production that went back on the lot's greens (LEH-SKW A3): the whole state first
	// a voided receipt weighs on no rollback
	const judging = withoutRetired(admitted)
	const wholeState = wholeStateReturnOf({ ledger: judging, production })
	if (wholeState)
		return rollbackRefusal({
			context: admitted,
			admission: params.admission,
			production,
			refusal: 'wholeState',
			lines: [
				fillMessage({
					template: ROLLBACK_REFUSALS.wholeState,
					values: { at: wholeState.green.at, case: caseLabel(wholeState.green) },
				}),
			],
		})
	const movedBack = filesMovedBack({ ledger: judging, current: production })
	const focused = files.filter(
		(file) => findOnlyMarkers({ text: file.text, file: file.file }).length > 0,
	)
	for (const file of focused) {
		lines.push(
			statusLine({
				label: 'refused',
				id: file.file,
				detail: ONLY_REFUSAL.replace(
					'{lines}',
					findOnlyMarkers({ text: file.text, file: file.file }).join(', '),
				),
			}),
		)
		entries.push(
			fileRefusal({ file: file.file, reason: 'focus markers', productionHash, testCode, at }),
		)
	}
	// a module mock a project sharing modules between files runs: CI loads the module before the mock
	const mocking = await moduleMockRefusalsOf({
		context: admitted,
		files: files.filter((file) => !focused.includes(file)),
	})
	for (const refusal of mocking) {
		lines.push(moduleMockLine(refusal))
		entries.push(
			fileRefusal({
				file: refusal.file,
				reason: MODULE_MOCK_REASON,
				productionHash,
				testCode,
				at,
			}),
		)
	}
	const runnable = files.filter(
		(file) => !focused.includes(file) && !mocking.some((refusal) => refusal.file === file.file),
	)
	const redRun = await runAndResolveRed({ admitted, runnable })
	if ('result' in redRun) return redRun.result
	const { context, modules, listed, headRunMs } = redRun
	// what the run saw, for the listing of each file's dependencies below (a pytest file's come from its run)
	const reported: readonly ReportedModule[] = modules
	const changedTestCode = [...testCode.keys()]
	// listed once per file, for the run's files and, when a `revised` entry names a helper, every changed one
	const dependenciesOf = testDependenciesReaderOf({
		root,
		changedTestCode,
		resolveModule,
		declaration: admitted.declaration,
		modules: reported,
	})
	// the head run's time bounds every base run of this red (a derived context: the run's own is never changed)
	const baseContext: TddContext = {
		...context,
		headRunMs,
		dependenciesOf: function dependenciesOfFile(file) {
			return dependenciesOf(file).dependencies
		},
	}
	// the greens still green (LEH-SKW A3): a guard case taken at another production failing in the run and again alone refuses it whole (one taken at this production failing alone is judged red)
	const guard = await guardGreens({
		context,
		changed: params.admission.changed,
		cases: listed.cases,
		testCode,
		listDependencies: dependenciesOf,
		productionHash,
	})
	if ('failure' in guard) return runFailureResult({ subcommand: 'red', failure: guard.failure })
	// a guard call of its own runs other code at this production (D11): production read again, the run refused if it moved
	if (guard.ranApart) {
		const after = readProductionState(context)
		if ('refusal' in after) return resultOf({ exitCode: 2, lines: [after.refusal] })
		if (after.hash !== productionHash)
			return wholeRedRefusal({
				context,
				admission: params.admission,
				production,
				lines: [PRODUCTION_MOVED_REFUSAL],
			})
	}
	if (guard.refusals.length)
		return rollbackRefusal({
			context,
			admission: params.admission,
			production,
			refusal: 'guard',
			lines: guard.refusals,
		})
	const run = { ...listed, cases: guard.cases }
	const { unlisted } = run
	const { inChange, notes: changeNotes } = await readChangeCases({
		root,
		moves: params.admission.moves,
	})
	const declarations = readRunDeclarations({
		root,
		lotFolder: params.admission.lotFolder,
		ledger: context.ledger,
		cases: run.cases,
		moves: params.admission.moves,
		inChange,
	})
	if ('failure' in declarations)
		return resultOf({ exitCode: 1, lines: [`tdd red: ${declarations.failure}`] })
	const { acceptances, revisions } = declarations
	const duplicates = findDuplicateCaseIds(run.cases)
	const memberReasons = memberReasonsOf({ duplicates, cases: run.cases, files: runnable })
	// a case moved out of a deleted or shrunk test file is a case of the base: unchanged when it passes; a
	// name two cases share names no single case to move
	const moves = await readMoves({
		root,
		base: context.base,
		presence: context.presence,
		declaration: context.declaration,
		files: runnable,
		cases: run.cases.filter((testCase) => !isDuplicateMember({ testCase, duplicates })),
		...(context.vitestSelection && { vitestSelection: context.vitestSelection }),
	})
	const cases = applyMoves({ cases: run.cases, moves })
	const movedCases = movedCaseLabels(moves)
	for (const file of unlisted) {
		lines.push(
			statusLine({
				label: 'refused',
				id: file.file,
				detail: `cannot list its cases: ${notARed(file.failure)}`,
			}),
		)
		entries.push(
			fileRefusal({ file: file.file, reason: notARed(file.failure), productionHash, testCode, at }),
		)
	}
	const zeroCases = judgeZeroCaseFiles({
		root,
		configs: params.admission.configs,
		modules,
		files: runnable,
		unlisted,
		collectOnly: false,
		selected: (testCase) => isSelectedByRed({ testCase, targets: context.targets }),
	})
	lines.push(...zeroCaseLines(zeroCases))
	for (const refusal of zeroCases.refused)
		entries.push(
			fileRefusal({ file: refusal.file, reason: refusal.reason, productionHash, testCode, at }),
		)
	// a file that ran no case is never judged nor frozen: refused, or no vitest test file at all
	const ranNoCase = new Set([
		...unlisted.map((file) => file.file),
		...zeroCases.refused.map((refusal) => refusal.file),
		...zeroCases.notVitest,
		...zeroCases.pytestIgnored,
	])
	const frozen: Record<string, string> = {}
	// the test files the run leaves with a refused row and no red row, no freeze standing at their bytes
	const open: Record<string, OpenFile> = {}
	const judgedFiles = runnable.filter((candidate) => !ranNoCase.has(candidate.file))
	const {
		carries: movedCarries,
		lotCarries,
		onBase: movedOnBase,
	} = await decideMovedCases({
		context: baseContext,
		modules: reported,
		resolveModule,
		files: judgedFiles,
		cases: cases.filter((testCase) => judgedFiles.some((file) => file.file === testCase.file)),
		moves: params.admission.moves,
		acceptances,
		revisions,
		testCode,
		dependenciesOf: (file) => dependenciesOf(file).dependencies,
		carry: params.carry,
		production,
	})
	// every file judged first, its lines and receipts written after: the cases that ran green are judged on the lot base
	// in one run for all of them
	const judgedRuns: Array<
		| { file: ChangedTestFile; unresolved: string }
		| {
				file: ChangedTestFile
				dependencies: readonly string[]
				judged: RedJudgement[]
				unjudged: RunCase[]
		  }
	> = []
	for (const file of judgedFiles) {
		const { dependencies, unresolved: unresolvedImports } = dependenciesOf(file.file)
		if (unresolvedImports.length) {
			const reason = `cannot resolve the import ${unresolvedImports.map((specifier) => `"${specifier}"`).join(', ')}: ${UNRESOLVED_IMPORT_HINT}`
			judgedRuns.push({ file, unresolved: reason })
			continue
		}
		const changedOfFile = [file.file, ...dependencies].filter(
			(path) =>
				testCode.has(path) &&
				frozenHashOf({ ledger: context.ledger, file: path }) !== testCode.get(path),
		)
		const ofFile = cases.filter((testCase) => testCase.file === file.file)
		// a member of a duplicate group is never judged: refused when the run judges it, else only listed
		const unjudged = ofFile.filter(
			(testCase) => memberReasons.has(caseLabel(testCase)) && !isJudgedByRun({ testCase, context }),
		)
		const judged: RedJudgement[] = []
		// one case at a time: a revised case may run once more on the base
		for (const testCase of ofFile) {
			if (testCase.state === 'skipped' || unjudged.includes(testCase)) continue
			const reason = memberReasons.get(caseLabel(testCase))
			if (reason !== undefined) {
				judged.push({ testCase, kind: 'refused', detail: reason, reason, flags: [] })
				continue
			}
			const judgement = await judgeRed({
				testCase,
				context: baseContext,
				productionHash,
				movedBack: movedBack.length > 0,
				testFileHash: testCode.get(file.file) ?? '',
				changedTestCode: changedOfFile,
				dependencies,
				declarations,
				lot: lotNameOf(params.admission.lotFolder),
				movedCarry: movedCarries.get(caseLabel(testCase)),
				lotCarry: lotCarries.get(caseLabel(testCase)),
				movedOnBase: movedOnBase.get(caseLabel(testCase)),
			})
			judged.push(judgement)
		}
		judgedRuns.push({ file, dependencies, judged, unjudged })
	}
	const judgements = judgedRuns.flatMap((judgedRun) =>
		'judged' in judgedRun ? judgedRun.judged : [],
	)
	// how `notARed` starts the reason of a case refused for a missing export
	const missingExport = notARed({ kind: 'missing-export', message: '' })
	let missingExportRefused = false
	const ranGreenOnBase = await judgeRanGreenOnBase({
		context: baseContext,
		judgements,
		lotFolder: params.admission.lotFolder,
	})
	const covered = await judgeCoveredOnBase({
		context: baseContext,
		judgements,
		lot: lotNameOf(params.admission.lotFolder),
	})
	const onBase = new Map([...ranGreenOnBase, ...covered.judged])
	// a source judged red in this very run is named at this run's red
	const redNow = new Map(
		judgements
			.map((judgement) => onBase.get(judgement) ?? judgement)
			.filter(({ kind, flags }) => kind === 'red' && !flags.includes('rollback'))
			.map(({ testCase }) => [caseLabel(testCase), { at, caseHash: testCase.caseHash }]),
	)
	const movedSources = {
		moves: params.admission.moves,
		revisions,
		cases: run.cases,
		known: chainKnownOf({ ledger: context.ledger, cases: run.cases }),
		latestRedOf: (testCase: TestCaseId) =>
			redNow.get(caseLabel(testCase)) ??
			countingOfCase({ context, testCase, acceptances, revisions })
				.counting.filter((receipt) => receipt.kind === 'red')
				.at(-1),
	}
	let notCounted = 0
	const flagged: Array<{ testCase: TestCaseId; current: ProofCurrent }> = []
	for (const judgedRun of judgedRuns) {
		const { file } = judgedRun
		if ('unresolved' in judgedRun) {
			const reason = judgedRun.unresolved
			lines.push(statusLine({ label: 'refused', id: file.file, detail: reason }))
			entries.push(fileRefusal({ file: file.file, reason, productionHash, testCode, at }))
			continue
		}
		const { dependencies, unjudged } = judgedRun
		const judged = judgedRun.judged.map((judgement) => onBase.get(judgement) ?? judgement)
		const refused = judged.some((judgement) => judgement.kind === 'refused')
		missingExportRefused ||= judged.some(
			(judgement) =>
				judgement.kind === 'refused' && judgement.reason?.startsWith(missingExport) === true,
		)
		const rolledBack = judged.filter((judgement) => judgement.flags.includes('rollback'))
		notCounted += rolledBack.length
		flagged.push(
			...rolledBack.map(({ testCase }) => ({
				testCase: idOf(testCase),
				current: {
					testFileHash: testCode.get(file.file) ?? '',
					caseHash: testCase.caseHash,
					dependencies,
				},
			})),
		)
		for (const judgement of judged) {
			const recordable = judgement.kind !== 'kept' || judgement.flags.length > 0
			// null: the earlier red it is taken from was checked
			const driftUnchecked =
				judgement.driftUnchecked === undefined
					? params.admission.driftUnchecked
					: judgement.driftUnchecked
			const receipt: TddReceipt | undefined = recordable
				? {
						kind: judgement.kind,
						...idOf(judgement.testCase),
						testFileHash: testCode.get(file.file) ?? '',
						caseHash: judgement.testCase.caseHash,
						productionHash: judgement.productionHash ?? productionHash,
						...(judgement.message && { message: judgement.message }),
						...(judgement.reason && { reason: judgement.reason }),
						...(judgement.flags.length && { flags: judgement.flags }),
						...(judgement.carriedFrom && { carriedFrom: judgement.carriedFrom }),
						...movedFromFieldOf({ ...movedSources, judgement }),
						...(judgement.onLotBase && { onLotBase: judgement.onLotBase }),
						...(judgement.onBase && { onBase: { ...judgement.onBase, at } }),
						...overlayFieldsOf(judgement),
						...(judgement.kind === 'red' && driftUnchecked && { driftUnchecked }),
						at,
					}
				: undefined
			// a refusal never drops the other cases' receipts
			if (receipt) entries.push(receipt)
			lines.push(
				statusLine({
					label: judgement.kind,
					id: caseLabel(judgement.testCase),
					detail: [
						judgement.detail,
						judgement.onBase ? answerWordsOf(judgement.onBase) : '',
						flagsDetailOf(judgement.flags),
						...overlayNotesOf(judgement),
						...(judgement.notes ?? []),
					]
						.filter(Boolean)
						.join('  '),
				}),
				...evidenceLinesOf(judgement.evidence),
			)
		}
		// the members the run leaves unjudged: listed, no receipt (they still fail the run)
		lines.push(...unjudged.map((testCase) => duplicateLine({ testCase, memberReasons })))
		// a file with a refused case is frozen for its cases proven red: they need no re-red; the refused case,
		// with no red receipt, stays unproven
		if (refused && !judged.some((judgement) => judgement.kind === 'red')) {
			const hash = testCode.get(file.file) ?? ''
			// a freeze standing at these bytes (a targeted or no-edit re-red) stays: the file is never turned open
			if (frozenHashOf({ ledger: context.ledger, file: file.file }) !== hash)
				open[file.file] = openRecordOf({
					ledger: context.ledger,
					file: file.file,
					hash,
					refused: judged
						.filter((judgement) => judgement.kind === 'refused')
						.map((judgement) => ({
							row: caseLabel(judgement.testCase),
							reason: judgement.reason ?? '',
						})),
					rejudged: judged.map((judgement) => caseLabel(judgement.testCase)),
				})
			continue
		}
		frozen[file.file] = testCode.get(file.file) ?? ''
		// a helper, fixture or snapshot is frozen only by a red it can have shaped, a revision declared, or a
		// moved case (the helper a split registers its cases through); an accepted case freezes the data it reads
		// (a fixture, a document, a snapshot), never a code helper
		const shapesDependencies = judged.some(
			(judgement) =>
				judgement.kind === 'red' ||
				judgement.kind === 'revised' ||
				movedCases.has(caseLabel(judgement.testCase)),
		)
		const hasAcceptedCase = judged.some((judgement) => judgement.kind === 'accepted')
		for (const dependency of dependencies)
			if (
				testCode.has(dependency) &&
				(shapesDependencies || (hasAcceptedCase && isDataDependency(dependency)))
			)
				frozen[dependency] = testCode.get(dependency) ?? ''
	}
	if (missingExportRefused) lines.push(MISSING_EXPORT_ROUTE)
	const revisedHelpers = helpersToRevise({
		context,
		revisions,
		testCode,
		frozen,
		// every changed test file, refused or outside the run too: the entry waits for all the helper's dependents
		dependents: (helper) =>
			changed
				.filter((file) => dependenciesOf(file.file).dependencies.includes(helper))
				.map((file) => file.file),
		inRun: (file) => files.some((runFile) => runFile.file === file),
	})
	for (const { file, entry } of revisedHelpers) {
		frozen[file] = testCode.get(file) ?? ''
		lines.push(statusLine({ label: 'revised', id: file, detail: entry.reason }))
	}
	const { verdicts: helperVerdicts, notes: helperNotes } = await judgeOrphanHelpers({
		context,
		testCode,
		frozen,
		changed,
		dependenciesOf: (file) => dependenciesOf(file).dependencies,
	})
	for (const verdict of helperVerdicts) {
		if (verdict.frozen) frozen[verdict.file] = testCode.get(verdict.file) ?? ''
		lines.push(
			statusLine({
				label: verdict.frozen ? 'frozen' : 'unfrozen',
				id: verdict.file,
				detail: verdict.detail,
			}),
		)
	}
	// after every freeze decision of the run
	const unfrozen = [...testCode.keys()].filter(
		(file) =>
			frozen[file] === undefined &&
			frozenHashOf({ ledger: context.ledger, file }) !== testCode.get(file),
	)
	const outsideRun = helpersOutsideRunOf({
		root,
		unfrozen,
		files: changed.map((file) => file.file),
		inRun: (file) => files.some((runFile) => runFile.file === file),
		dependenciesOf: (file) => dependenciesOf(file).dependencies,
	})
	for (const { file, outside } of outsideRun)
		lines.push(
			statusLine({
				label: 'unfrozen',
				id: file,
				detail: HELPER_DEPENDENT_OUTSIDE_RUN.replace('{files}', outside.join(', ')),
			}),
		)
	lines.push(
		...unfrozenHelperLinesOf({
			root,
			unfrozen,
			changed,
			judgedRuns: judgedRuns.map((judgedRun) =>
				'judged' in judgedRun
					? {
							file: judgedRun.file.file,
							kinds: judgedRun.judged.map((judgement) => (onBase.get(judgement) ?? judgement).kind),
						}
					: { file: judgedRun.file.file, kinds: ['refused'] },
			),
			dependenciesOf: (file) => dependenciesOf(file).dependencies,
		}),
	)
	// a file is frozen or open, never both: a dependent's red, a revision or a helper verdict may freeze one left open
	const openFiles = Object.fromEntries(
		Object.entries(open).filter(([file]) => frozen[file] === undefined),
	)
	const ownCode = ownCodeOfRun({ root, files: runnable, frozen, resolveModule, modules: reported })
	const conftests = conftestsOfRun({ root, files: runnable, frozen, modules: reported })
	if (Object.keys(frozen).length || Object.keys(openFiles).length)
		entries.push({
			kind: 'freeze',
			files: frozen,
			...(revisedHelpers.length && { revised: revisedHelpers.map(({ file }) => file) }),
			...(Object.keys(ownCode).length && { ownCode }),
			...(Object.keys(conftests).length && { conftests }),
			...(Object.keys(openFiles).length && { open: openFiles }),
			...(guard.leftOut && { productionHash }),
			at,
		})
	const redMoved = treeMovedRefusalOf({ root, start: params.startHash, verb: 'tdd red' })
	if (redMoved !== undefined) return treeRefusalAnswerOf({ refusal: redMoved, json: context.json })
	// after the tree check: it reads git, and a git that fails is that refusal's to say
	lines.push(
		...provenElsewhereLines({
			root,
			cases: judgements
				.map((judgement) => onBase.get(judgement) ?? judgement)
				.filter(({ kind, testCase }) => kind === 'refused' && testCase.state === 'passed')
				.map(({ testCase }) => testCase),
			retired: context.retired,
		}),
	)
	const ledgerRefusal = appendEntries({ root, entries, production })
	if (ledgerRefusal) return resultOf({ exitCode: 1, lines: [`tdd red: ${ledgerRefusal.refused}`] })
	const unproven = countUnproven({
		context,
		entries,
		declared: declarations.declared,
		flagged,
		testCode,
	})
	confirmAcceptances({
		root,
		lotFolder: params.admission.lotFolder,
		acceptances,
		current: caseHashCurrentsOf(run.cases),
		bodyOf: bodyOfCases(run.cases),
		known: chainKnownOf({ ledger: context.ledger, cases: run.cases }),
		now: context.now(),
	})
	if (covered.refusedTogether) lines.push(covered.refusedTogether)
	const summary = `tdd red: ${countLines({ lines, label: 'red' })} red, ${countLines({ lines, label: 'unchanged' })} unchanged, ${countLines({ lines, label: 'kept' })} kept, ${countLines({ lines, label: 'accepted' })} accepted, ${countLines({ lines, label: 'revised' })} revised, ${countLines({ lines, label: 'refused' })} refused${duplicateCountOf(lines)}${notCountedOf(notCounted)}; ${
		Object.keys(frozen).length ? `frozen: ${Object.keys(frozen).join(', ')}` : 'nothing frozen'
	}${Object.keys(openFiles).length ? `; open: ${Object.keys(openFiles).join(', ')}` : ''}`
	const refused = countLines({ lines, label: 'refused' })
	const unjudgedMembers = countLines({ lines, label: DUPLICATE_LABEL })
	// counted before: the rollback line is no case line
	lines.push(...rollbackLinesOf({ notCounted, unproven, movedBack, kind: 'red' }))
	// the projects the run selected, said before its lines; a file refused before the run is named by no note
	// read only when a probe ran for this red: a red whose vitest files were all refused before the run probes nothing
	const notes = selectionNotes({
		selection: context.vitestSelection?.peek(),
		refused: [...focused.map((file) => file.file), ...mocking.map((refusal) => refusal.file)],
	})
	return finish({
		context,
		lines: [
			...changeNotes,
			...notes,
			...helperNotes.filter((note) => !notes.includes(note)),
			...guard.flaky,
			...lines,
		],
		summary,
		refused,
		notCounted,
		unproven,
		unjudgedMembers,
		duplicates,
		note: namedRedNoteOf({
			root,
			revisions,
			helpers: outsideRun.map(({ file }) => file),
			inLot: params.admission.lotFolder !== undefined,
		}),
	})
}

/** The note of a named red on the helpers it leaves out, split by whether a counting `revised` entry names each. */
function namedRedNoteOf(params: {
	root: string
	revisions: readonly LotCaseEntry[]
	helpers: readonly string[]
	inLot: boolean
}): string | undefined {
	const { root, revisions, helpers, inLot } = params
	const named = helpers.filter((file) => revisionOfHelper({ root, revisions, file }))
	const unnamed = helpers.filter((file) => !named.includes(file))
	return unfrozenHelpersNoteOf({ named, unnamed, inLot })
}

/** The run's case of a guard when the run holds it and did not skip it; undefined otherwise. */
function runCaseOf(params: { guard: GuardCase; cases: readonly RunCase[] }): RunCase | undefined {
	const testCase = guardRunCaseOf(params)
	return testCase && testCase.state !== 'skipped' ? testCase : undefined
}

/**
 * The guards a red checks (`guardCasesOf`): the refusing ones over their dependent test code (`isGuardAt`), and the
 * own-production ones whose dependent test code is as frozen and the run holds (one the run does not hold is judged by
 * the red that runs its file: not run here). `leftOut`: a refusing one is left out.
 */
function guardsOfRed(params: {
	context: TddContext
	changed: readonly ChangedTestFile[]
	cases: readonly RunCase[]
	testCode: Map<string, string>
	listDependencies: (file: string) => TestDependencies
	productionHash: string
}): { refusing: GuardCase[]; guards: GuardCase[]; leftOut: boolean } {
	const { context, testCode, listDependencies } = params
	const judging = withoutRetired(context)
	const groups = guardCasesOf({
		ledger: judging,
		files: new Set(params.changed.map((file) => file.file)),
		productionHash: params.productionHash,
	})
	function isFrozen(guard: GuardCase): boolean {
		return isFrozenAsListed({ context, testCode, listDependencies, file: guard.testCase.file })
	}
	function isRunning(guard: GuardCase): boolean {
		return runCaseOf({ guard, cases: params.cases }) !== undefined
	}
	function isGuarding(guard: GuardCase): boolean {
		const dependencies = new Map(
			listDependencies(guard.testCase.file).dependencies.flatMap((path) => {
				const hash = testCode.get(path)
				return hash === undefined ? [] : [[path, hash] as const]
			}),
		)
		return isGuardAt({
			ledger: judging,
			guard,
			dependencies,
			productionHash: params.productionHash,
		})
	}
	const refusing = groups.refusing.filter(isGuarding)
	return {
		leftOut: refusing.length < groups.refusing.length,
		refusing,
		guards: [...refusing, ...groups.ownProduction.filter(isFrozen).filter(isRunning)],
	}
}

/**
 * The guard cases of a red (LEH-SKW A3, `guardCasesOf`) checked at this production: each case whose green stands, at the
 * hash that green proved, its dependent test code as `guardsOfRed` asks. Those the red's run ran are read from it;
 * the others run in one call of their own. A guard that failed runs once more alone: passing, a `(flaky?)` line, and
 * the run's case counts as passed (never judged a red); still failing, a refusal line when its last guard receipt was
 * taken at another production, else (own production, only cases the run holds) left failed and judged with the run.
 * Never a receipt.
 */
async function guardGreens(params: {
	context: TddContext
	changed: readonly ChangedTestFile[]
	/** The cases the red's run listed. */
	cases: readonly RunCase[]
	testCode: Map<string, string>
	/** The test code a file depends on, as the red's run lists it. */
	listDependencies: (file: string) => TestDependencies
	/** The production the red runs at: a guard whose last receipt was taken at it is never a refusal. */
	productionHash: string
}): Promise<
	| {
			refusals: string[]
			flaky: string[]
			cases: RunCase[]
			ranApart: boolean
			leftOut: boolean
	  }
	| { failure: TestRunFailure }
> {
	const { context, changed } = params
	const { refusing, guards, leftOut } = guardsOfRed(params)
	const refusingLabels = new Set(refusing.map((guard) => caseLabel(guard.testCase)))
	const inRun = new Map(
		guards.flatMap((guard) => {
			const testCase = runCaseOf({ guard, cases: params.cases })
			return testCase ? [[caseLabel(guard.testCase), testCase]] : []
		}),
	)
	const outside = guards.filter((guard) => !inRun.has(caseLabel(guard.testCase)))
	const ranOutside = await runGuardCases({ context, changed, guards: outside })
	if ('failure' in ranOutside) return ranOutside
	// a guard whose file the guard run cannot list is failing as one whose case failed (BRK-1)
	const unlistedFiles = new Set(ranOutside.unlisted.map(({ file }) => file))
	const failing = guards.filter((guard) => {
		if (unlistedFiles.has(guard.testCase.file)) return true
		const testCase =
			inRun.get(caseLabel(guard.testCase)) ?? guardRunCaseOf({ guard, cases: ranOutside.cases })
		return testCase?.state === 'failed'
	})
	const alone = await runGuardCases({ context, changed, guards: failing })
	if ('failure' in alone) return alone
	const passedAlone = failing.filter(
		(guard) => guardRunCaseOf({ guard, cases: alone.cases })?.state === 'passed',
	)
	const flakyLabels = new Set(passedAlone.map((guard) => caseLabel(guard.testCase)))
	return {
		refusals: failing
			.filter(
				(guard) =>
					refusingLabels.has(caseLabel(guard.testCase)) &&
					!flakyLabels.has(caseLabel(guard.testCase)),
			)
			.map((guard) =>
				fillMessage({
					template: ROLLBACK_REFUSALS.guard,
					values: { case: caseLabel(guard.testCase), at: guard.greenAt },
				}),
			),
		flaky: passedAlone.map((guard) =>
			fillMessage({ template: GUARD_FLAKY_LINE, values: { case: caseLabel(guard.testCase) } }),
		),
		cases: params.cases.map((testCase) =>
			flakyLabels.has(caseLabel(testCase)) && inRun.get(caseLabel(testCase)) === testCase
				? { ...testCase, state: 'passed', failure: undefined }
				: testCase,
		),
		ranApart: outside.length > 0 || failing.length > 0,
		leftOut,
	}
}

/** Whether every changed test code `file` depends on is as its last freeze left it (`frozenHashOf`). */
function isFrozenAsListed(params: {
	context: TddContext
	testCode: Map<string, string>
	listDependencies: (file: string) => TestDependencies
	file: string
}): boolean {
	const { context, testCode } = params
	return params
		.listDependencies(params.file)
		.dependencies.every(
			(path) =>
				!testCode.has(path) ||
				frozenHashOf({ ledger: context.ledger, file: path }) === testCode.get(path),
		)
}

/** The guard cases run in one runner call of their files, asked by name; none to run: no call. */
async function runGuardCases(params: {
	context: TddContext
	changed: readonly ChangedTestFile[]
	guards: readonly GuardCase[]
}): Promise<{ cases: RunCase[]; unlisted: UnlistedFile[] } | { failure: TestRunFailure }> {
	const { context, guards } = params
	if (guards.length === 0) return { cases: [], unlisted: [] }
	const files = [...new Set(guards.map((guard) => guard.testCase.file))]
	const vitestSelection = await readerCovering({ context, files })
	const modules = await announcedRun({
		context: { ...context, vitestSelection },
		subcommand: 'red',
		files,
		filter: { names: [...new Set(guards.map((guard) => guard.testCase.name))] },
	})
	if ('failure' in modules) return { failure: modules }
	return readRunCases({
		root: context.root,
		declaration: context.declaration,
		syncOutputs: context.syncOutputs,
		modules,
		files: params.changed.filter((file) => files.includes(file.file)),
	})
}

/**
 * A red refused whole for a rollback (LEH-SKW A3): its lines, then the route (`wholeRedRefusal`).
 */
function rollbackRefusal(params: {
	context: TddContext
	admission: TddRunAdmission
	production: ProductionState
	/** The refusal kind: which route follows its lines. */
	refusal: keyof typeof ROLLBACK_ROUTE
	lines: readonly string[]
}): CommandResult {
	const lot = lotNameOf(params.admission.lotFolder) ?? ROLLBACK_ROUTE_NO_LOT
	const refused = wholeRedRefusal(params)
	return resultOf({
		exitCode: refused.exitCode,
		lines: [
			...linesOf(refused.output),
			fillMessage({ template: ROLLBACK_ROUTE[params.refusal], values: { lot } }),
		],
	})
}

/**
 * A red refused whole (a rollback, production moved while the guard cases ran): its lines, exit 1; one `refused` entry
 * at the production the run read at its start, nothing else recorded (the state stays in the ledger's production
 * states).
 */
function wholeRedRefusal(params: {
	context: TddContext
	admission: TddRunAdmission
	production: ProductionState
	lines: readonly string[]
}): CommandResult {
	const { context, admission, production } = params
	const [first] = params.lines
	const ledgerRefusal = appendEntries({
		root: context.root,
		entries: [
			fileRefusal({
				file: admission.files[0]?.file ?? '',
				reason: first.replace(ROLLBACK_REFUSAL_PREFIX, ''),
				productionHash: production.hash,
				testCode: admission.testCode,
				at: context.now().toISOString(),
			}),
		],
		production,
	})
	if (ledgerRefusal)
		return resultOf({
			exitCode: 1,
			lines: [...params.lines, `tdd red: ${ledgerRefusal.refused}`],
		})
	return resultOf({ exitCode: 1, lines: params.lines })
}

/**
 * The changed helpers a `revised` entry of the lot file lets this red run freeze: changed since their last
 * freeze, not frozen by a red or a revised case of the run, and either with no changed test file depending
 * on them (whatever files the run names) or with every changed dependent in the run and frozen by it (none
 * refused, none with a red: a red freezes its helpers itself). The entry never excuses a red.
 */
function helpersToRevise(params: {
	context: TddContext
	revisions: readonly LotCaseEntry[]
	testCode: ReadonlyMap<string, string>
	/** The test code this run freezes so far. */
	frozen: Readonly<Record<string, string>>
	/** The changed test files depending on the helper. */
	dependents: (helper: string) => string[]
	/** The test file is one of the run's. */
	inRun: (file: string) => boolean
}): RevisedHelper[] {
	const { frozen } = params
	const revised: RevisedHelper[] = []
	for (const [file, hash] of params.testCode) {
		const entry = revisionOfHelper({
			root: params.context.root,
			revisions: params.revisions,
			file,
		})
		if (!entry || file in frozen) continue
		if (frozenHashOf({ ledger: params.context.ledger, file }) === hash) continue
		const dependents = params.dependents(file)
		// no changed dependent: nothing else can ever freeze the helper, the entry does
		if (dependents.every((dependent) => params.inRun(dependent) && dependent in frozen))
			revised.push({ file, entry })
	}
	return revised
}

/**
 * The changed helpers no changed test file depends on and nothing froze yet, judged by a run of the unchanged test files
 * importing them (`helper-dependents.ts`): none such, no run.
 */
async function judgeOrphanHelpers(params: {
	context: TddContext
	testCode: ReadonlyMap<string, string>
	frozen: Readonly<Record<string, string>>
	changed: readonly ChangedTestFile[]
	dependenciesOf: (file: string) => readonly string[]
}): Promise<{ verdicts: HelperVerdict[]; notes: string[] }> {
	const { context, changed } = params
	const helpers = listOrphanHelpers({
		root: context.root,
		ledger: context.ledger,
		testCode: params.testCode,
		frozen: params.frozen,
		changedDependents: (helper) =>
			changed
				.filter((file) => params.dependenciesOf(file.file).includes(helper))
				.map((file) => file.file),
	})
	if (helpers.length === 0) return { verdicts: [], notes: [] }
	const dependents = listUnchangedDependents({
		root: context.root,
		helpers,
		changed: new Set(changed.map((file) => file.file)),
		presence: context.presence,
		dependenciesOf: params.dependenciesOf,
	})
	// a refactor of a widely shared helper never runs most of the suite here: the helpers run in order while their
	// dependents fit the budget; each one past it is named with its own count, the revised entry standing instead
	const { within, over } = budgetDependents({ dependents, limit: HELPER_DEPENDENTS_LIMIT })
	const files = [...new Set([...within.values()].flat())].sort()
	// the dependents run in the command's projects: probed again only when the command's probe did not ask them
	const vitestSelection = files.length ? await readerCovering({ context, files }) : undefined
	const ownSelection =
		vitestSelection && vitestSelection !== context.vitestSelection
			? await vitestSelection.select({ announced: true })
			: undefined
	const notes = selectionNotes({ selection: ownSelection, refused: [] })
	const modules = files.length
		? await runTestCases({
				root: context.root,
				files,
				filter: 'all',
				observer: runnerObserverOf({ context, name: HELPER_DEPENDENTS_STEP }),
				...(vitestSelection && { vitestSelection }),
			})
		: []
	const overVerdicts: HelperVerdict[] = [...over].map(([file, of]) => ({
		file,
		frozen: false,
		detail: HELPER_DEPENDENTS_OVER_LIMIT.replace('{count}', String(of.length)).replace(
			'{limit}',
			String(HELPER_DEPENDENTS_LIMIT),
		),
	}))
	if ('failure' in modules)
		return {
			verdicts: [
				...[...within.keys()].map((file) => ({ file, frozen: false, detail: modules.failure })),
				...overVerdicts,
			],
			notes,
		}
	return {
		verdicts: [
			...judgeHelpers({ root: context.root, dependents: within, modules }),
			...overVerdicts,
		],
		notes,
	}
}

/** What a red run makes of one case. */
async function judgeRed(params: {
	testCase: RunCase
	context: TddContext
	productionHash: string
	/** A production file moved back from the newest content the lot reached to an earlier one. */
	movedBack: boolean
	/** The case's test file now, as its receipts record it. */
	testFileHash: string
	/** The case's test file and the test code it depends on that differ from their last freeze, the file first. */
	changedTestCode: readonly string[]
	/** The test code the case's file depends on (an outdating freeze of it outdates the case's red). */
	dependencies: readonly string[]
	/** The lot file's `accept` and `revised` entries: those that count, and every one for the lines. */
	declarations: RunDeclarations
	/** The run's lot, named by its folder; undefined when no lot store is reachable. */
	lot: string | undefined
	/** What the lot's `moved` entries make of the case (`readMovedCarries`); none name it: undefined. */
	movedCarry: MovedCarry | undefined
	/**
	 * What the lot it was rebuilt from makes of the case (`lotCarryOf`); only a case nothing else would prove (a red run
	 * would answer it `PROVES_NOTHING`) has one, else undefined.
	 */
	lotCarry: MovedCarry | undefined
	/** How the case ran on the base's production, when it may carry a red. */
	movedOnBase: BaseRedVerdict | undefined
}): Promise<RedJudgement> {
	const { testCase, productionHash } = params
	const { ledger } = params.context
	const { acceptances, revisions, declared } = params.declarations
	const receipts = receiptsOf({ ledger, testCase: idOf(testCase) }).filter(
		(receipt) => receipt.kind !== 'refused',
	)
	// the receipts the read rule counts: a stale acceptance or revision is no prior proof, a flagged receipt no proof
	const { root, retired } = params.context
	const reading = caseProofOf({
		root,
		ledger,
		testCase: idOf(testCase),
		current: {
			testFileHash: params.testFileHash,
			caseHash: testCase.caseHash,
			dependencies: params.dependencies,
		},
		declared: { ...declared, retired },
	})
	const counted = reading.counting.filter((receipt) => receipt.kind !== 'refused')
	// the green a bent test follows: the last receipt that counts or is skipped only as a rollback (a flagged green
	// is still a green taken at that production)
	const skippedOtherwise = new Set(
		reading.skipped
			.filter(({ reason }) => reason !== SKIPPED_RECEIPT_REASONS.rollback)
			.map(({ receipt }) => receipt),
	)
	const prior = receipts.filter((receipt) => !skippedOtherwise.has(receipt)).at(-1)
	if (testCase.state === 'failed' && testCase.failure) {
		const { failure } = testCase
		if (!RED_KINDS.includes(failure.kind)) {
			const reason = notARed(failure)
			return { testCase, kind: 'refused', detail: reason, reason, flags: [] }
		}
		const flags: ReceiptFlag[] = []
		if (params.movedBack) flags.push('rollback')
		// a case the lot names revised at review is made red again on purpose; a file or glob entry
		// records only passing cases revised, so it never excuses a red
		const revised = findCaseEntry({ entries: revisions, testCase, list: 'revised' })
		const namedRevised = revised !== undefined && isCaseForm(revised.case)
		const guarded = prior !== undefined && GUARD_RECEIPT_KINDS.includes(prior.kind)
		if (guarded && prior.productionHash === productionHash && !namedRevised)
			flags.push('red after green')
		return {
			testCase,
			kind: 'red',
			detail: `${failure.kind}: ${firstLine(failure.message)}`,
			message: failure.message,
			flags,
		}
	}
	if (testCase.state === 'failed')
		return {
			testCase,
			kind: 'refused',
			detail: 'failed without an error',
			reason: 'failed',
			flags: [],
		}
	// a case moved after its red, with no proof of its own yet: its red is carried from its earlier label
	if (params.movedCarry)
		return judgeMoved({ testCase, carry: params.movedCarry, onBase: params.movedOnBase })
	// a case the lot rebuilt from proved as it stands now: its red is carried from that lot
	if (params.lotCarry)
		return judgeMoved({ testCase, carry: params.lotCarry, onBase: params.movedOnBase })
	const acceptance = findCaseEntry({ entries: acceptances, testCase, list: 'accept' })
	const proven = isProvenRedThenGreen({ receipts: counted, caseHash: testCase.caseHash })
	// an acceptance never overrides a proof: a case proven red → green goes the normal path, the line says so
	if (acceptance && !proven)
		return {
			testCase,
			kind: 'accepted',
			detail: acceptance.reason,
			reason: acceptance.reason,
			flags: [],
		}
	const { outdatedBy } = reading
	const judged = await judgePass({ ...params, revisions, counted, outdatedBy })
	// a case its own red and green prove is judged by its receipts: its accept entry, checked or not, is not needed
	if (proven && findCaseEntry({ entries: declared.acceptances, testCase, list: 'accept' }))
		return { ...judged, detail: joinParts([judged.detail, ACCEPTANCE_NOT_NEEDED]) }
	const notes = unverifiedNotesOf({
		declared,
		testCase,
		caseHash: testCase.caseHash,
		counting: reading.counting,
		lot: params.lot,
	})
	return notes.length ? { ...judged, notes } : judged
}

/**
 * The lines a case shows of the unverified entries of the lot file naming it: shown, never counted. A case its own red
 * and green prove is judged by its receipts: its accept entry is not checked.
 */
function unverifiedNotesOf(params: {
	declared: { acceptances: readonly DeclaredCaseEntry[]; revisions: readonly DeclaredCaseEntry[] }
	testCase: TestCaseId
	caseHash: string
	/** The receipts of the case that count (`countingReceipts`). */
	counting: readonly TddReceipt[]
	lot: string | undefined
	proven?: boolean
}): string[] {
	const { declared, testCase } = params
	return [
		acceptNoteOf({
			acceptances: declared.acceptances,
			testCase,
			caseHash: params.caseHash,
			counting: params.counting,
			proven: params.proven,
			lot: params.lot,
		}),
		unverifiedNoteOf({ entries: declared.revisions, testCase, list: 'revised' }),
	].filter((note): note is string => note !== undefined)
}

/** The lot a run belongs to, named by its lot folder; undefined without one. */
function lotNameOf(lotFolder: string | undefined): string | undefined {
	return lotFolder === undefined ? undefined : basename(lotFolder)
}

/**
 * The cases of a red run that ran green, judged on the lot base in one run for all of them: the
 * head's test code laid over the base's production. Each refusal records the verdict: passes there (existing
 * behaviour), fails there on an assertion or a stub's error (written after the code), or fails before its assertion
 * (the base cannot judge it, with how; in a lot, a case it cannot run also names the exact-entry route). Only at the
 * lot base: a run measured from another base (`--base <ref>` off
 * the lot base, HEAD without a base branch) may already hold the code, so its cases keep the refusal they ran green
 * with. The new judgement of each case that ran green, by the judgement it replaces.
 */
async function judgeRanGreenOnBase(params: {
	context: TddContext
	judgements: readonly RedJudgement[]
	lotFolder: string | undefined
}): Promise<Map<RedJudgement, RedJudgement>> {
	const { context, lotFolder } = params
	const lot = lotNameOf(lotFolder)
	// the lot's state is read at most once a run, and only for a line that needs it
	let stationRoute: { words: string | undefined } | undefined
	function stationWords(folder: string): string | undefined {
		stationRoute ??= { words: stationWordsOf({ lotFolder: folder }) }
		return stationRoute.words
	}
	const ranGreen = params.judgements.filter((judgement) => judgement.ranGreen)
	if (ranGreen.length === 0) return new Map()
	if (!context.atLotBase)
		return new Map(ranGreen.map((judgement) => [judgement, withoutRanGreen(judgement)]))
	const verdicts = await runOnBase({
		context,
		testCases: ranGreen.map((judgement) => judgement.testCase),
		name: 'tdd red on the lot base',
	})
	return new Map(
		ranGreen.map(function judgedOnBase(judgement) {
			const verdict = verdicts.get(caseLabel(judgement.testCase))
			const fields = ranGreenVerdictFieldsOf({ verdict })
			// the route records a revision, which only a lot takes
			const reason =
				verdict?.kind === 'refused' && verdict.cannotJudge && lot !== undefined
					? cannotJudgeReasonOf({ reason: fields.reason, testCase: judgement.testCase, lot })
					: fields.reason
			return [
				judgement,
				{
					...withoutRanGreen(judgement),
					...fields,
					reason,
					detail: reason,
					...(verdict?.kind === 'refused' && verdict.evidence && { evidence: verdict.evidence }),
					// on the line only: the recorded reason is compared whole by its readers
					...(reason === WRITTEN_AFTER_CODE &&
						lotFolder !== undefined && {
							notes: personNotesOf({ context, judgement, lotFolder, stationWords }),
						}),
				},
			]
		}),
	)
}

/**
 * The notes of a case written after the code, with the test-writer station route the lot's state takes, then the
 * accept a person signs. Not for a case holding a standing red, whose accept is refused, nor when a note of the line
 * already names that route.
 */
function personNotesOf(params: {
	context: TddContext
	judgement: RedJudgement
	lotFolder: string
	stationWords: (lotFolder: string) => string | undefined
}): string[] {
	const { context, judgement, lotFolder } = params
	const lot = basename(lotFolder)
	const notes = judgement.notes ?? []
	const testCase = idOf(judgement.testCase)
	const red = lastRedReceiptOf({ ledger: context.ledger, testCase, retired: context.retired })
	const personRoute = fillMessage({
		template: ACCEPT_PERSON_ROUTE,
		values: { case: shellWord(caseLabel(testCase)), lot },
	})
	if (red !== undefined || notes.some((note) => note.includes(personRoute))) return notes
	const personNote = fillMessage({
		template: WRITTEN_AFTER_CODE_PERSON_NOTE,
		values: { personRoute },
	})
	const where = params.stationWords(lotFolder)
	if (where === undefined) return [...notes, personNote]
	const stationNote = fillMessage({
		template: WRITTEN_AFTER_CODE_STATION_NOTE,
		values: { where, case: shellWord(caseLabel(testCase)) },
	})
	return [...notes, `${stationNote}${personNote}`]
}

/** Where the lot's tests are revised, as `{where}` words it; undefined when no station takes them or it does not read. */
function stationWordsOf(params: { lotFolder: string }): string | undefined {
	const { lotFolder } = params
	const input = readLotStateInput({ lotFolder, registry: registryOfLotFolder(lotFolder) })
	if (input === undefined) return undefined
	const lot = input.identity.name
	const route = testStationRouteOf({ lotFolder, input })
	if (route.kind === 'fresh' || route.kind === 'closed') return undefined
	const answered = route.kind === 'answer' ? route.answered : route
	const answers =
		route.kind === 'answer'
			? fillMessage({
					template: ANSWERS_RECORDED_FIRST,
					values: {
						answers: route.questions
							.map((question) => answerNextOf({ name: lot, question }))
							.join(ANSWERS_SEPARATOR),
					},
				})
			: ''
	const waits =
		answered.kind !== 'running' && answered.station !== undefined
			? fillMessage({ template: STATION_ENDED_FIRST, values: { station: answered.station } })
			: ''
	const where = fillMessage({ template: WRITTEN_AFTER_CODE_WHERE[answered.kind], values: { lot } })
	return `${answers}${waits}${where}`
}

/** One run of the cases on the base's production with the lot's test code (`runCasesOnBase`), shown as the step `name`. */
async function runOnBase(params: {
	context: TddContext
	testCases: readonly RunCase[]
	name: string
}): Promise<Map<string, BaseRedVerdict>> {
	const { context } = params
	return await runCasesOnBase({
		root: context.root,
		base: context.base,
		presence: context.presence,
		declaration: context.declaration,
		testCases: params.testCases,
		observer: runnerObserverOf({ context, name: params.name }),
		...(context.headRunMs !== undefined && { headRunMs: context.headRunMs }),
		...(context.vitestSelection && { vitestSelection: context.vitestSelection }),
		...(context.dependenciesOf && { dependenciesOf: context.dependenciesOf }),
	})
}

/**
 * The covered cases of a red run (`coveredBy`), judged on the lot base in one run for all of them, apart from the cases
 * that ran green: the head's test code laid over the base's production. Also off the lot base (the verdict there is
 * never a red proof: a case passing there proves nothing). A run that fails as a whole refuses every covered case with
 * its reason, and `refusedTogether` names the files to run apart. The revised cases still to be asked (`asksBase`) get
 * the base's answer from a run of their own (`askRevisedOnBase`). The new judgement of each covered or revised case,
 * by the one it replaces.
 */
async function judgeCoveredOnBase(params: {
	context: TddContext
	judgements: readonly RedJudgement[]
	lot: string | undefined
}): Promise<{ judged: Map<RedJudgement, RedJudgement>; refusedTogether?: string }> {
	const { context } = params
	const covered = params.judgements.filter((judgement) => judgement.coveredBy)
	const revised = params.judgements.filter((judgement) => judgement.asksBase)
	if (covered.length === 0 && revised.length === 0) return { judged: new Map() }
	const verdicts = await runOnBase({
		context,
		testCases: covered.map((judgement) => judgement.testCase),
		name: 'tdd red on the lot base (covered)',
	})
	const answered = await askRevisedOnBase({ context, revised })
	const answers = covered.map(
		(judgement) =>
			verdicts.get(caseLabel(judgement.testCase)) ?? {
				kind: 'refused' as const,
				reason: DID_NOT_RUN_ON_BASE,
			},
	)
	const judged = new Map<RedJudgement, RedJudgement>(
		covered.map((judgement, index) => [
			judgement,
			{
				...coveredVerdictOf({
					testCase: judgement.testCase,
					verdict: answers[index],
					context,
					...(judgement.coveredBy && { covering: { entry: judgement.coveredBy, lot: params.lot } }),
				}),
				...(judgement.notes && { notes: judgement.notes }),
			},
		]),
	)
	const failure = wholeRunFailureOf(answers)
	return {
		judged: new Map([...judged, ...answered]),
		...(failure !== undefined && {
			refusedTogether: fillMessage({
				template: COVERED_BASE_RUN_REFUSED,
				values: {
					count: String(covered.length),
					reason: failure,
					commands: [...new Set(covered.map((judgement) => judgement.testCase.file))]
						.sort()
						.map((file) => `dialecte tdd red ${file}`)
						.join('; '),
				},
			}),
		}),
	}
}

/**
 * The revised cases of a red run, each with what the lot base answers for it; their verdict stays `revised`. One run of
 * their own, so a revised case that never ends on the base takes no covered case with it; none off the lot base.
 */
async function askRevisedOnBase(params: {
	context: TddContext
	revised: readonly RedJudgement[]
}): Promise<Map<RedJudgement, RedJudgement>> {
	const { context, revised } = params
	const verdicts = await runOnBase({
		context,
		testCases: context.atLotBase ? revised.map((judgement) => judgement.testCase) : [],
		name: 'tdd red on the lot base (revised)',
	})
	return new Map(
		revised.map(function answeredOnBase(judgement) {
			const { asksBase: _asksBase, ...asked } = judgement
			const verdict = verdicts.get(caseLabel(judgement.testCase)) ?? {
				kind: 'refused' as const,
				reason: DID_NOT_RUN_ON_BASE,
			}
			const onBase = lotAnswerOf({ verdict, base: context.base, atLotBase: context.atLotBase })
			return [judgement, { ...asked, onBase }]
		}),
	)
}

/** The reason every verdict of a base run shares when the run failed as a whole (a timeout, a runner, copy or production failure); undefined otherwise. */
function wholeRunFailureOf(verdicts: readonly BaseRedVerdict[]): string | undefined {
	const [first] = verdicts
	return first?.kind === 'refused' &&
		verdicts.every(
			(verdict) =>
				verdict.kind === 'refused' &&
				(verdict.timedOut || verdict.wholeRun) &&
				verdict.reason === first.reason,
		)
		? first.reason
		: undefined
}

/** A judgement without its `ranGreen` mark: its base run is done, or none is taken. */
function withoutRanGreen(judgement: RedJudgement): RedJudgement {
	const { ranGreen: _ranGreen, ...judged } = judgement
	return judged
}

/**
 * The moved and carried cases of a red run decided before their judgement: what the lot's `moved` entries make of each
 * case (`readMovedCarries`), then what the lot it was rebuilt from makes of each case nothing else decides
 * (`readLotCarries`), then one run on the base's production of every case that may carry a red.
 */
async function decideMovedCases(params: {
	context: TddContext
	/** What the run reported: a pytest file's own code comes from it. */
	modules: readonly ReportedModule[]
	resolveModule: ModuleResolver
	files: readonly ChangedTestFile[]
	cases: readonly RunCase[]
	moves: readonly LotMovedEntry[]
	acceptances: readonly DeclaredCaseEntry[]
	revisions: readonly LotCaseEntry[]
	testCode: ReadonlyMap<string, string>
	dependenciesOf: (file: string) => readonly string[]
	/** What the lot was started from (`lot start --from`); undefined: it carries nothing. */
	carry: Carry | undefined
	/** The production state of the package now, read once by the run. */
	production: ProductionState
}): Promise<{
	carries: Map<string, MovedCarry>
	lotCarries: Map<string, MovedCarry>
	onBase: Map<string, BaseRedVerdict>
}> {
	const { context } = params
	const files = new Map(params.files.map((file) => [file.file, file]))
	const carries = readMovedCarries({ ...params, files })
	const lotCarries =
		params.carry === undefined
			? new Map<string, MovedCarry>()
			: readLotCarries({ ...params, carry: params.carry, files, moved: carries })
	const onBase = await runOnBase({
		context,
		testCases: params.cases.filter(
			(testCase) =>
				carries.get(caseLabel(testCase))?.kind === 'carry' ||
				lotCarries.get(caseLabel(testCase))?.kind === 'carry',
		),
		name: MOVED_BASE_RUN_STEP,
	})
	return { carries, lotCarries, onBase }
}

/**
 * What the lot this one was rebuilt from makes of each case a red run would answer `PROVES_NOTHING` for, by its label
 * (`lotCarryOf`): a passing case of the change with no counted receipt but refusals, no `accept` or `revised` entry
 * naming it and no `moved` decision (FIX-receipt-carry-over D3). Every other case is judged as without a source. The
 * base's blobs and commits are read through git once per run.
 */
function readLotCarries(params: {
	context: TddContext
	modules: readonly ReportedModule[]
	files: ReadonlyMap<string, ChangedTestFile>
	cases: readonly RunCase[]
	acceptances: readonly LotCaseEntry[]
	revisions: readonly LotCaseEntry[]
	testCode: ReadonlyMap<string, string>
	dependenciesOf: (file: string) => readonly string[]
	carry: Carry
	production: ProductionState
	/** The cases the lot's `moved` entries decided: an explicit entry wins. */
	moved: ReadonlyMap<string, MovedCarry>
}): Map<string, MovedCarry> {
	const { context, testCode } = params
	const { root } = context
	const readers = baseReadersOf(root)
	/** The hash of a test-code file now: the change's, else the file as it stands (unchanged since the base). */
	function hashNow(file: string): string | undefined {
		const changed = testCode.get(file)
		if (changed !== undefined) return changed
		return existsSync(join(root, file)) ? hashTestCode({ root, file }) : undefined
	}
	const carries = new Map<string, MovedCarry>()
	for (const testCase of params.cases.filter(function isProvenByNothing(candidate) {
		return isLotCarryCandidate({ ...params, testCase: candidate })
	})) {
		const file = params.files.get(testCase.file)
		const testFileHash =
			testCode.get(testCase.file) ??
			hashTestCodeText({ file: testCase.file, text: file?.text ?? '' })
		const conftests = PYTHON_FILE_PATTERN.test(testCase.file)
			? conftestsOf({ root, file: testCase.file, modules: params.modules })
			: []
		carries.set(
			caseLabel(testCase),
			lotCarryOf({
				carry: params.carry,
				root,
				testCase: idOf(testCase),
				caseHash: testCase.caseHash,
				testFileHash,
				dependencies: params.dependenciesOf(testCase.file),
				conftests,
				hashNow,
				production: params.production,
				...readers,
			}),
		)
	}
	return carries
}

/**
 * A case only the lot carry can prove: passing, of the change, with no counted receipt but refusals, no `accept` or
 * `revised` entry naming it, no `moved` decision, no retirement of its red in this lot (a case put back after one
 * starts without proof). `judgePass` answers such a case `PROVES_NOTHING`.
 */
function isLotCarryCandidate(params: {
	context: TddContext
	testCase: RunCase
	acceptances: readonly LotCaseEntry[]
	revisions: readonly LotCaseEntry[]
	moved: ReadonlyMap<string, MovedCarry>
}): boolean {
	const { testCase } = params
	if (testCase.state !== 'passed' || !testCase.ofChange) return false
	if (params.moved.has(caseLabel(testCase))) return false
	if (findCaseEntry({ entries: params.acceptances, testCase, list: 'accept' })) return false
	if (findCaseEntry({ entries: params.revisions, testCase, list: 'revised' })) return false
	if (retiredCutOf({ retired: params.context.retired, testCase: idOf(testCase) })) return false
	return countingOfCase({
		context: params.context,
		testCase: idOf(testCase),
		acceptances: params.acceptances,
		revisions: params.revisions,
	}).counting.every((receipt) => receipt.kind === 'refused')
}

/** The git readers `lotCarryOf` takes, each answer kept for the run: a blob of a commit, and whether a commit reads. */
function baseReadersOf(root: string): Pick<LotCarryParams, 'readBaseBlob' | 'isBaseReadable'> {
	const blobs = new Map<string, string | undefined>()
	const commits = new Map<string, boolean>()
	return {
		readBaseBlob: function readBaseBlob({ base, path }) {
			const key = `${base}:${path}`
			if (blobs.has(key)) return blobs.get(key)
			const text = tryReadGit({ root, args: ['show', `${base}:./${path}`] })
			blobs.set(key, text)
			return text
		},
		isBaseReadable: function isBaseReadable({ base }) {
			const known = commits.get(base)
			if (known !== undefined) return known
			const readable =
				tryReadGit({ root, args: ['cat-file', '-e', `${base}^{commit}`] }) !== undefined
			commits.set(base, readable)
			return readable
		},
	}
}

/** The conftests each frozen pytest file of the run ran under (`conftestsOf`): a moved case keeps them. */
function conftestsOfRun(params: {
	root: string
	files: readonly ChangedTestFile[]
	frozen: Readonly<Record<string, string>>
	modules: readonly ReportedModule[]
}): Record<string, string[]> {
	return Object.fromEntries(
		params.files
			.filter((file) => file.file in params.frozen && PYTHON_FILE_PATTERN.test(file.file))
			.map((file) => [file.file, conftestsOf({ ...params, file: file.file })]),
	)
}

/** The conftests a pytest file ran under, as its run reported its dependencies: relative to the root, sorted. */
function conftestsOf(params: {
	root: string
	file: string
	modules: readonly ReportedModule[]
}): string[] {
	const realRoot = realPathOf(params.root)
	const [reported] = modulesOf({ root: params.root, modules: params.modules, file: params.file })
	return (reported?.dependencies ?? [])
		.filter((dependency) => CONFTEST_FILE_PATTERN.test(dependency))
		.map((dependency) => relative(realRoot, realPathOf(dependency)).split(sep).join(posix.sep))
		.sort()
}

/** What a moved case may keep of each frozen test file of the run: its own code by hash (`ownCodeOf`). */
function ownCodeOfRun(params: {
	root: string
	files: readonly ChangedTestFile[]
	frozen: Readonly<Record<string, string>>
	resolveModule: ModuleResolver
	modules: readonly ReportedModule[]
}): Record<string, string[]> {
	return Object.fromEntries(
		params.files
			.filter((file) => file.file in params.frozen)
			.flatMap((file) => {
				const statements = ownCodeOf({ ...params, file, side: 'now' })
				return statements === undefined
					? []
					: [[file.file, statements.map((statement) => statement.hash)]]
			}),
	)
}

/**
 * A test file's own code, now or at the base: read here for a JS/TS file (`own-code.ts`), from the cli's pytest
 * plugin's report for a pytest file (its `ownCode`, or `baseOwnCode` when the run was given the base text); undefined
 * when the report holds none (the file did not run, or its base text was not given).
 */
function ownCodeOf(params: {
	root: string
	file: ChangedTestFile
	side: 'now' | 'base'
	resolveModule: ModuleResolver
	modules: readonly ReportedModule[]
}): OwnCodeStatement[] | undefined {
	const { file, side } = params
	const text = side === 'now' ? file.text : file.baseText
	if (text === undefined) return side === 'base' ? [] : undefined
	if (!PYTHON_FILE_PATTERN.test(file.file))
		return listOwnCode({
			text,
			file: file.file,
			resolveTarget: targetResolverOf({ resolveModule: params.resolveModule, from: file.file }),
		})
	const [reported] = modulesOf({ root: params.root, modules: params.modules, file: file.file })
	return side === 'now' ? reported?.ownCode : reported?.baseOwnCode
}

/**
 * What the lot's `moved` entries make of each passing case of the run with no proof of its own, by its label: the first
 * earlier case (`findMovedFroms`; a file entry speaks only for the cases of the change) whose last counted red froze the
 * case's test call under its earlier name and every changed test code it depends on as it is now carries; none: a
 * refusal naming why (a case entry's earlier case holds no red, an earlier red froze another call or other test code),
 * or nothing when only file entries whose earlier files hold no red of it name the case (the normal path). A case the
 * lot retired carries nothing, nor does a title behind a retired one (`sourcesUpToRetired`).
 */
function readMovedCarries(params: {
	context: TddContext
	/** What the run reported: a pytest file's own code comes from it. */
	modules: readonly ReportedModule[]
	resolveModule: ModuleResolver
	/** Each test file of the run, its text now and at the base. */
	files: ReadonlyMap<string, ChangedTestFile>
	cases: readonly RunCase[]
	moves: readonly LotMovedEntry[]
	acceptances: readonly DeclaredCaseEntry[]
	revisions: readonly LotCaseEntry[]
	testCode: ReadonlyMap<string, string>
	dependenciesOf: (file: string) => readonly string[]
}): Map<string, MovedCarry> {
	const { context } = params
	const carries = new Map<string, MovedCarry>()
	if (params.moves.length === 0) return carries
	const known = chainKnownOf({ ledger: context.ledger, cases: params.cases })
	/** The receipts of a case the read rule counts. */
	function countedOf(testCase: TestCaseId): TddReceipt[] {
		return countingOfCase({
			context,
			testCase,
			acceptances: params.acceptances,
			revisions: params.revisions,
		}).counting
	}
	for (const testCase of params.cases) {
		if (testCase.state !== 'passed') continue
		if (countedOf(idOf(testCase)).some((receipt) => PROOF_KINDS.includes(receipt.kind))) continue
		// a case the lot retired carries nothing: its own red is not brought back from an earlier title
		if (retiredCutOf({ retired: context.retired, testCase: idOf(testCase) })) continue
		const froms = sourcesUpToRetired({
			sources: findMovedFroms({ entries: params.moves, testCase, known }),
			retired: context.retired,
		}).filter(({ entry }) => isCaseForm(entry.to) || testCase.ofChange)
		const carry = movedCarryOf({ ...params, testCase, froms, countedOf })
		if (carry) carries.set(caseLabel(testCase), carry)
	}
	return carries
}

/** The carry or the refusal of one case `froms` name (see `readMovedCarries`). */
function movedCarryOf(params: {
	context: TddContext
	/** What the run reported: a pytest file's own code comes from it. */
	modules: readonly ReportedModule[]
	resolveModule: ModuleResolver
	files: ReadonlyMap<string, ChangedTestFile>
	testCase: RunCase
	froms: readonly MovedFrom[]
	testCode: ReadonlyMap<string, string>
	dependenciesOf: (file: string) => readonly string[]
	countedOf: (testCase: TestCaseId) => TddReceipt[]
	/** The accept entries that count: one carried to the case from a source of its chain stands in for a red. */
	acceptances: readonly DeclaredCaseEntry[]
	/** The `revised` entries that count: a case edited under one falls through to the ordinary revised path. */
	revisions: readonly LotCaseEntry[]
}): MovedCarry | undefined {
	const { testCase } = params
	const refusals: string[] = []
	const targetRevised =
		findCaseEntry({ entries: params.revisions, testCase, list: 'revised' }) !== undefined
	const accept = findCaseEntry({ entries: params.acceptances, testCase, list: 'accept' })
	const targetAccepted =
		accept !== undefined && accept.carriedFrom === undefined && accept.unverified === undefined
	for (const { entry, from } of params.froms) {
		const fromLabel = caseLabel(from)
		const red = params
			.countedOf(from)
			.filter((receipt) => receipt.kind === 'red')
			.at(-1)
		const sameCall =
			red !== undefined && caseHashOfBody({ name: from.name, body: testCase.body }) === red.caseHash
		const differing = sameCall
			? dependenciesUnlikeRed({
					...params,
					red,
					dependencies: params.dependenciesOf(testCase.file),
				})
			: []
		const ownCode =
			red !== undefined && sameCall && differing.length === 0
				? ownCodeUnlikeRed({ ...params, root: params.context.root, red, from })
				: undefined
		const verdict = sourceVerdictOf({
			red: red !== undefined,
			sameCall,
			kept: ownCode?.kind === 'kept',
			caseEntry: isCaseForm(entry.to),
			targetRevised,
			targetAccepted,
		})
		if (verdict === 'carry' && red !== undefined) return { kind: 'carry', from, red }
		// a skipped source is judged by the case's own path (revised, its own accept, or a new case)
		if (verdict === 'skip') continue
		// each source tried is named, nearest first
		refusals.push(
			movedRefusalOf({ red, sameCall, differing, ownCode }).replace('{from}', () => fromLabel),
		)
	}
	// a source's accept that verifies for the case needs no red of its source: the case is accepted, not refused
	if (accept?.carriedFrom !== undefined) return undefined
	return refusals.length === 0 ? undefined : { kind: 'refused', reason: refusals.join('; ') }
}

/** Why a moved case carries no red from one earlier case, its earlier label left as `{from}`. */
function movedRefusalOf(params: {
	red: TddReceipt | undefined
	sameCall: boolean
	differing: readonly string[]
	ownCode: OwnCodeVerdict | undefined
}): string {
	const { ownCode } = params
	if (params.red === undefined) return MOVED_NO_RED
	if (!params.sameCall) return MOVED_CALL_DIFFERS
	if (params.differing.length > 0)
		return MOVED_DEPENDENCY_DIFFERS.replace('{files}', () => params.differing.join(', '))
	if (ownCode?.kind === 'added')
		return MOVED_OWN_CODE_DIFFERS.replace('{statement}', () => firstLine(ownCode.statement))
	if (ownCode?.kind === 'conftests')
		return MOVED_CONFTESTS_DIFFER.replace('{files}', () => ownCode.files.join(', '))
	return MOVED_NO_OWN_CODE
}

/**
 * Whether a moved case's file keeps only own code its earlier file held at the red it would carry (`own-code.ts`), or
 * that the file itself held at the base (a move into an existing file): the freeze of that red run recorded the earlier
 * file's statements; one statement of the new file in neither is named; a red that recorded none (a pytest file, an
 * older ledger) leaves nothing to compare.
 */
function ownCodeUnlikeRed(params: {
	context: TddContext
	root: string
	resolveModule: ModuleResolver
	modules: readonly ReportedModule[]
	testCase: RunCase
	from: TestCaseId
	red: TddReceipt
	files: ReadonlyMap<string, ChangedTestFile>
}): OwnCodeVerdict {
	const freeze = params.context.ledger.entries.find(
		(entry): entry is TddFreeze => entry.kind === 'freeze' && entry.at === params.red.at,
	)
	const recorded = freeze?.ownCode?.[params.from.file]
	const target = params.files.get(params.testCase.file)
	if (recorded === undefined || target === undefined) return { kind: 'unrecorded' }
	const now = ownCodeOf({ ...params, file: target, side: 'now' })
	const atBase = ownCodeOf({ ...params, file: target, side: 'base' })
	if (now === undefined || atBase === undefined) return { kind: 'unrecorded' }
	// what the earlier file held at that red, and what the target file held at the base (a move into an existing file)
	const held = new Set([...recorded, ...atBase.map((statement) => statement.hash)])
	const added = now.find((statement) => !held.has(statement.hash))
	if (added === undefined && PYTHON_FILE_PATTERN.test(target.file)) {
		// a pytest case runs under its folder's conftests: moved under others, its fixtures may be others
		const recordedConftests = freeze?.conftests?.[params.from.file]
		if (recordedConftests === undefined) return { kind: 'unrecorded' }
		const nowConftests = conftestsOf({ ...params, file: target.file })
		const differing = [
			...nowConftests.filter((file) => !recordedConftests.includes(file)),
			...recordedConftests.filter((file) => !nowConftests.includes(file)),
		]
		if (differing.length > 0) return { kind: 'conftests', files: differing }
	}
	return added === undefined ? { kind: 'kept' } : { kind: 'added', statement: added.text }
}

/**
 * The changed test code a moved case depends on now that differs from what the red it would carry froze: the freeze
 * that red run recorded (same moment) holds another hash, or none for a file changed since the base.
 */
function dependenciesUnlikeRed(params: {
	context: TddContext
	red: TddReceipt
	dependencies: readonly string[]
	testCode: ReadonlyMap<string, string>
}): string[] {
	const freeze = params.context.ledger.entries.find(
		(entry): entry is TddFreeze => entry.kind === 'freeze' && entry.at === params.red.at,
	)
	return params.dependencies.filter((file) => {
		const now = params.testCode.get(file)
		return now !== undefined && freeze?.files[file] !== now
	})
}

/**
 * A passing case its `moved` entries, or the lot it was rebuilt from (`lot` set), decided before the run (`carry`):
 * refused for the reason given; carrying, refused when it passes on the base's production as written now (its file
 * may assert nothing of the lot's code), else the earlier red under its label at that red's production state: a
 * moved one flagged `moved`, a carried one with the source red's flags and `carried`, naming the source lot.
 */
function judgeMoved(params: {
	testCase: RunCase
	carry: MovedCarry
	onBase: BaseRedVerdict | undefined
}): RedJudgement {
	const { testCase, carry } = params
	if (carry.kind === 'refused')
		return { testCase, kind: 'refused', detail: carry.reason, reason: carry.reason, flags: [] }
	if (carry.lot !== undefined) return judgeCarried({ ...params, carry, lot: carry.lot })
	const fromLabel = caseLabel(carry.from)
	if (params.onBase?.kind === 'passes') {
		const reason = MOVED_PASSES_ON_BASE.replace('{from}', () => fromLabel)
		return {
			testCase,
			kind: 'refused',
			detail: reason,
			reason,
			flags: [],
			...overlayFieldsOf(params.onBase),
		}
	}
	return {
		testCase,
		kind: 'red',
		detail: MOVED_FROM.replace('{from}', () => fromLabel),
		...(carry.red.message !== undefined && { message: carry.red.message }),
		flags: ['moved'],
		// the case it is carried from, then those that case's own red answers for
		movedFrom: [{ case: fromLabel, at: carry.red.at }, ...(carry.red.movedFrom ?? [])],
		driftUnchecked: carry.red.driftUnchecked ?? null,
		productionHash: carry.red.productionHash,
		...overlayFieldsOf(params.onBase),
	}
}

/**
 * The `movedFrom` of a red's receipt: what a carried red names, else the latest red of each earlier case the lot's
 * `moved` entries name, when this case holds that red's call and the earlier case is no other row of it
 * (`standsBesideOf`), or a case-form `revised` entry names this case; no field on another kind, or with none.
 */
function movedFromFieldOf(params: {
	judgement: RedJudgement
	moves: readonly LotMovedEntry[]
	revisions: readonly LotCaseEntry[]
	/** The cases of the run. */
	cases: readonly RunCase[]
	/** The cases the entries are read among (`chainKnownOf`). */
	known: readonly TestCaseId[]
	/** A case's latest counting red, this run's included. */
	latestRedOf: (testCase: TestCaseId) => Pick<TddReceipt, 'at' | 'caseHash'> | undefined
}): Pick<TddReceipt, 'movedFrom'> {
	const { judgement, moves, revisions, cases, known } = params
	const { testCase } = judgement
	if (judgement.kind !== 'red') return {}
	const movedFrom =
		judgement.movedFrom ??
		findMovedFroms({ entries: moves, testCase: idOf(testCase), known }).flatMap(({ from }) => {
			const red = params.latestRedOf(from)
			if (red === undefined) return []
			const named =
				isRevisedCase({ revisions, testCase }) ||
				(holdsCallOf({ from, red, target: testCase }) &&
					!standsBesideOf({ from, target: testCase, cases }))
			return named ? [{ case: caseLabel(from), at: red.at }] : []
		})
	return movedFrom.length > 0 ? { movedFrom } : {}
}

/**
 * Whether the run still holds the source in the target's file with the same call: two cases of one test call (a loop, a
 * table) share its text, never what each asserts, so neither is a move of the other.
 */
function standsBesideOf(params: {
	from: TestCaseId
	target: RunCase
	cases: readonly RunCase[]
}): boolean {
	const { from, target, cases } = params
	return (
		from.file === target.file &&
		cases.some((one) => caseLabel(one) === caseLabel(from) && one.body === target.body)
	)
}

/** The status notes naming the files laid over the base and which of them the lot modifies. */
function overlayNotesOf(judgement: RedJudgement): string[] {
	if (!judgement.overlaid) return []
	return [
		OVERLAID_NOTE.replace('{files}', () => judgement.overlaid?.join(', ') ?? ''),
		...(judgement.overlaidAdditive
			? [
					OVERLAID_ADDITIVE_NOTE.replace(
						'{files}',
						() => judgement.overlaidAdditive?.join(', ') ?? '',
					),
				]
			: []),
	]
}

/**
 * A case carrying the red of the lot it was rebuilt from (`judgeMoved`): refused when it passes on the base's
 * production; else that red, its flags kept and `carried` added, its production state and its time named.
 */
function judgeCarried(params: {
	testCase: RunCase
	carry: Extract<MovedCarry, { kind: 'carry' }>
	lot: string
	onBase: BaseRedVerdict | undefined
}): RedJudgement {
	const { testCase, lot } = params
	const { red } = params.carry
	if (params.onBase?.kind === 'passes') {
		const reason = fillMessage({ template: CARRIED_PASSES_ON_BASE, values: { lot } })
		return {
			testCase,
			kind: 'refused',
			detail: reason,
			reason,
			flags: [],
			...overlayFieldsOf(params.onBase),
		}
	}
	return {
		testCase,
		kind: 'red',
		detail: fillMessage({ template: CARRIED_FROM, values: { lot, at: red.at } }),
		...(red.message !== undefined && { message: red.message }),
		flags: [...new Set<ReceiptFlag>([...(red.flags ?? []), CARRIED_FLAG])],
		productionHash: red.productionHash,
		carriedFrom: { lot, at: red.at },
		driftUnchecked: red.driftUnchecked ?? null,
		...overlayFieldsOf(params.onBase),
	}
}

/**
 * What a red run makes of a passing case no acceptance decides, from the receipts of it that count. A revised
 * case nothing else can prove runs once more on the base's production (`judgeOnBase`): one not of the base, and
 * one whose own test call changed since its red that still awaits its green. A proven case or a case of the base
 * is `revised` whatever the base says, and is marked to be asked there (`asksBase`).
 */
async function judgePass(params: {
	testCase: RunCase
	context: TddContext
	changedTestCode: readonly string[]
	/** The freeze that outdated the case's red (`CaseProof.outdatedBy`). */
	outdatedBy: OutdatingFreeze | undefined
	/** The run's lot, named by its folder; undefined when no lot store is reachable. */
	lot: string | undefined
	revisions: readonly LotCaseEntry[]
	/** The receipts of the case the read rule counts, refusals left out. */
	counted: readonly TddReceipt[]
	/** The test code the case's file depends on. */
	dependencies: readonly string[]
}): Promise<RedJudgement> {
	const { testCase, counted } = params
	// as frozen but outdated by a sibling's freeze after its red: judged like test code changed around it (J14b/J14c)
	const changedTestCode =
		params.changedTestCode.length > 0 ? params.changedTestCode : (params.outdatedBy?.files ?? [])
	const testCodeChanged = changedTestCode.length > 0
	const prior = counted.at(-1)
	const revision = findCaseEntry({ entries: params.revisions, testCase, list: 'revised' })
	// its test corrected before its green: only the base can still show it red
	if (revision && prior && prior.caseHash !== testCase.caseHash && awaitsGreen(counted))
		return await judgeOnBase({
			testCase,
			context: params.context,
			covering: { entry: revision, lot: params.lot },
		})
	// a red still awaiting its green, its test code changed around it: a covering entry (the exact entry, or a file or
	// glob naming its file or the changed code) sends it to the lot base, which says whether it is still red there
	const covering =
		prior && prior.caseHash === testCase.caseHash && testCodeChanged && awaitsGreen(counted)
			? coveringEntryOf({
					testCase,
					revisions: params.revisions,
					changedTestCode,
				})
			: undefined
	// after a green only the entry naming the case sends it there: a file, glob or helper entry is refused
	const isAfterGreen = lastIndexOfKind({ receipts: counted, kind: 'green' }) >= 0
	if (covering && (!isAfterGreen || isCaseForm(covering.case)))
		return {
			testCase,
			kind: 'refused',
			detail: PROVES_NOTHING,
			reason: PROVES_NOTHING,
			flags: [],
			coveredBy: covering,
		}
	// a file or glob entry never stands for the green a red case still owes; an exact entry may
	const covers = revision !== undefined && (isCaseForm(revision.case) || !awaitsGreen(counted))
	// what the lot base has not answered as the case stands is asked again, by a run measured from it only
	const isUnanswered =
		params.context.atLotBase &&
		owesAnswer({
			root: params.context.root,
			ledger: params.context.ledger,
			testCase: idOf(testCase),
			dependencies: params.dependencies,
			lotBase: params.context.base,
			counted,
		})
	const isToAsk = prior?.caseHash !== testCase.caseHash || testCodeChanged || isUnanswered
	// a proven case edited at review passes: the lot's reason stands for a new red
	if (revision && covers && prior && isToAsk)
		return {
			testCase,
			kind: 'revised',
			detail: revision.reason,
			reason: revision.reason,
			flags: [],
			asksBase: true,
		}
	if (prior && prior.caseHash === testCase.caseHash) {
		// a revision declared on a case nothing changed since its proof: acknowledged, never a new proof
		if (!testCodeChanged)
			return {
				testCase,
				kind: 'kept',
				detail: joinParts([
					`proven before (${prior.kind})`,
					revision && covers ? REVISION_NOT_NEEDED.replace('{reason}', () => revision.reason) : '',
				]),
				flags: [],
			}
		const lastRed = lastIndexOfKind({ receipts: counted, kind: 'red' })
		const lastGreen = lastIndexOfKind({ receipts: counted, kind: 'green' })
		if (lastRed > lastGreen)
			return testCodeChangedRefusal({
				testCase,
				files: changedTestCode,
				lot: params.lot,
				afterGreen: lastGreen >= 0,
			})
		// only a green can have been weakened by the code around it; a case never proven green is kept as is
		if (lastGreen < 0)
			return { testCase, kind: 'kept', detail: `proven before (${prior.kind})`, flags: [] }
		return {
			testCase,
			kind: 'kept',
			detail: 'proven before (green)',
			flags: ['test code changed around it'],
		}
	}
	if (prior)
		return {
			testCase,
			kind: 'refused',
			detail: CHANGED_AND_PASSES,
			reason: CHANGED_AND_PASSES,
			flags: [],
		}
	// a case of the base edited at review: the base proves it as a receipt would; a new one needs a red
	if (revision && testCase.ofChange) {
		if (testCase.ofBase)
			return {
				testCase,
				kind: 'revised',
				detail: revision.reason,
				reason: revision.reason,
				flags: [],
				asksBase: true,
			}
		return await judgeOnBase({
			testCase,
			context: params.context,
			covering: { entry: revision, lot: params.lot },
		})
	}
	// a new or changed case that ran green: the lot base's run says whether it existed or was written after the code
	if (testCase.ofChange)
		return {
			testCase,
			kind: 'refused',
			detail: PROVES_NOTHING,
			reason: PROVES_NOTHING,
			flags: [],
			ranGreen: true,
		}
	return { testCase, kind: 'unchanged', detail: '', flags: [] }
}

/**
 * A revised case passing now, run on the base's production with the lot's current test code: red there is a real
 * red flagged `red on base` at the base's production state; passing there, or failing for no real reason, is
 * refused.
 */
async function judgeOnBase(params: {
	testCase: RunCase
	context: TddContext
	covering?: { entry: LotCaseEntry; lot: string | undefined }
}): Promise<RedJudgement> {
	const { testCase, context, covering } = params
	const verdict = await runCaseOnBase({
		root: context.root,
		base: context.base,
		presence: context.presence,
		declaration: context.declaration,
		testCase,
		observer: runnerObserverOf({ context, name: 'tdd red on the base' }),
		...(context.headRunMs !== undefined && { headRunMs: context.headRunMs }),
		...(context.vitestSelection && { vitestSelection: context.vitestSelection }),
		...(context.dependenciesOf && { dependenciesOf: context.dependenciesOf }),
	})
	return coveredVerdictOf({ testCase, verdict, context, ...(covering && { covering }) })
}

/** The case's last proof is a red with no green after it: its green is still owed. */
function awaitsGreen(receipts: readonly TddReceipt[]): boolean {
	const lastProof = receipts.map((receipt) => PROOF_KINDS.includes(receipt.kind)).lastIndexOf(true)
	return (
		receipts[lastProof]?.kind === 'red' && lastIndexOfKind({ receipts, kind: 'green' }) < lastProof
	)
}

function lastIndexOfKind(params: {
	receipts: readonly TddReceipt[]
	kind: TddReceipt['kind']
}): number {
	return params.receipts.map((receipt) => receipt.kind).lastIndexOf(params.kind)
}

/**
 * A green's run of the files, then its command-line targets resolved against what the run reported: the run's failure
 * or the targets' refusal (nothing is recorded before either), else the context holding the resolved targets, the
 * modules, the cases, and the reader of a skip this run judges (a case of a moved file skipped though its source is not).
 */
async function runAndResolveGreen(params: {
	admitted: TddContext
	files: readonly ChangedTestFile[]
	movedFiles: ReadonlySet<string>
}): Promise<GreenRun> {
	const { admitted, files, movedFiles } = params
	const { root } = admitted
	const texts = new Map(files.map((file) => [file.file, file.text]))
	const ends: RunnerEnd[] = []
	const modules = await announcedRun({
		context: admitted,
		subcommand: 'green',
		baseTexts: pythonBaseTextsOf(files),
		files: files.map((file) => file.file),
		// a green records case by case: a hook's error beside another case's failure must not pass
		refusesOutsideErrors: true,
		onRunnerEnd: (end) => ends.push(end),
	})
	if ('failure' in modules)
		return { result: failedGreenResult({ ...params, texts, ends, failure: modules }) }
	const { cases, unlisted } = readRunCases({
		root,
		declaration: admitted.declaration,
		syncOutputs: admitted.syncOutputs,
		modules,
		files,
	})
	// each file's source parsed once; a pytest case's skip mark from what the run reported
	const isSkippedAsWritten = createSkippedAsWrittenReader({ root, texts, modules })
	/** A case of a file moved with its bytes that the run skipped though its source does not (`skipIf(<env>)`). */
	function isSkippedAtThisRun(testCase: RunCase): boolean {
		return (
			movedFiles.has(testCase.file) &&
			NOT_RUN_CASE_STATES.includes(testCase.state) &&
			!isSkippedAsWritten(testCase)
		)
	}
	// a target naming no case refuses the run before anything is recorded; a skip this green judges is no refusal
	const targeted = resolveRunTargets({
		context: admitted,
		modules,
		run: { cases, unlisted },
		runFiles: files,
		skipStands: (testCase) => isSkippedAsWritten(testCase) || isSkippedAtThisRun(testCase),
	})
	if ('refusal' in targeted) return { result: targeted.refusal }
	const context: TddContext = { ...admitted, targets: targeted.targets }
	return { context, modules, cases, unlisted, isSkippedAtThisRun }
}

/**
 * A green whose run failed: the failure as printed, then its closed cases recorded as refused and counted, or why the
 * ledger refused them. A production that cannot be read records nothing.
 */
function failedGreenResult(params: {
	admitted: TddContext
	files: readonly ChangedTestFile[]
	movedFiles: ReadonlySet<string>
	texts: ReadonlyMap<string, string>
	ends: readonly RunnerEnd[]
	failure: TestRunFailure
}): CommandResult {
	const { admitted, files, movedFiles, texts, ends } = params
	const { root, ledger, declaration, syncOutputs } = admitted
	const result = runFailureResult({ subcommand: 'green', failure: params.failure })
	const read = readTreeOrUnreadable({
		verb: 'tdd green',
		read: () => readProductionState(admitted),
	})
	if ('unreadable' in read || 'refusal' in read.value) return result
	const { cases: movedCases } = readRunCases({
		root,
		declaration,
		syncOutputs,
		modules: ends.flatMap((end) => end.modules),
		files: files.filter((file) => movedFiles.has(file.file)),
	})
	const { entries, line } = refusedByFailedRun({
		root,
		// a voided receipt closes no case
		ledger: withoutRetired({ ledger, retired: admitted.retired }),
		ends,
		texts,
		movedCases,
		productionHash: read.value.hash,
		at: admitted.now().toISOString(),
	})
	// no `production`: a failed run's state would become the newest, and undoing the try would read as a rollback
	const ledgerRefusal = appendEntries({ root, entries })
	const added = ledgerRefusal ? `tdd green: ${ledgerRefusal.refused}` : line
	if (added === undefined) return result
	return { ...result, output: joinedOf([result.output, textOf([added])]) }
}

async function runGreen(params: {
	context: TddContext
	admission: TddRunAdmission
	/** The state the run started on; its ledger entries are written only while the tree is still it. */
	startHash: string | null
}): Promise<CommandResult | TddTreeMoved> {
	// `admitted` holds the command line's targets; `context` (after the run) holds the cases the run resolved them to
	const admitted = withSelectionReader({ context: params.context, files: params.admission.files })
	const { root, ledger } = admitted
	const { files } = params.admission
	const movedFiles = new Set(params.admission.moved.map((file) => file.file))
	// green's own map: a moved file's hash read from its text, as the hook reads it; red's map stays as admitted
	const testCode = new Map(params.admission.testCode)
	for (const file of params.admission.moved)
		testCode.set(file.file, hashTestCodeText({ file: file.file, text: file.text }))
	const greenRun = await runAndResolveGreen({ admitted, files, movedFiles })
	if ('result' in greenRun) return greenRun.result
	const { context, modules, cases, unlisted, isSkippedAtThisRun } = greenRun
	const { inChange, notes: changeNotes } = await readChangeCases({
		root,
		moves: params.admission.moves,
	})
	const declarations = readRunDeclarations({
		root,
		lotFolder: params.admission.lotFolder,
		ledger,
		cases,
		moves: params.admission.moves,
		inChange,
	})
	if ('failure' in declarations)
		return resultOf({ exitCode: 1, lines: [`tdd green: ${declarations.failure}`] })
	const { acceptances, revisions, declared } = declarations
	// git failing on this read is a tree that cannot be read: refused with its route, nothing recorded
	const read = readTreeOrUnreadable({ verb: 'tdd green', read: () => readProductionState(context) })
	if ('unreadable' in read) return lotFailureExit({ lines: [read.unreadable], json: context.json })
	const production = read.value
	// a folder among the production paths cannot be hashed: refused, nothing recorded
	if ('refusal' in production) return resultOf({ exitCode: 2, lines: [production.refusal] })
	const productionHash = production.hash
	// a voided receipt weighs on no rollback
	const judging = withoutRetired({ ledger, retired: context.retired })
	const movedBack = filesMovedBack({ ledger: judging, current: production })
	// red's reader over green's modules and resolver: both judge one dependency list
	const listDependencies = testDependenciesReaderOf({
		root,
		changedTestCode: [...testCode.keys()],
		resolveModule: params.admission.resolveModule,
		declaration: context.declaration,
		modules,
	})
	const lotBase = lotBaseToCompareOf({ root, packageJson: context.packageJson, ledger })
	const at = context.now().toISOString()
	const lines: string[] = []
	const entries: TddEntry[] = []
	// a file mocking a module a project sharing modules runs: every case of it refused, the cause named once
	const mocking = await moduleMockRefusalsOf({ context, files })
	lines.push(...unlisted.map(unlistedLineOf))
	const zeroCases = judgeZeroCaseFiles({
		root,
		configs: params.admission.configs,
		modules,
		// a file moved with its bytes holds the base's cases: never a file of the change that ran none
		files: files.filter((file) => !movedFiles.has(file.file)),
		unlisted,
		collectOnly: false,
		selected: everyCaseSelected,
	})
	lines.push(...zeroCaseLines(zeroCases))
	const duplicates = findDuplicateCaseIds(cases)
	const memberReasons = memberReasonsOf({ duplicates, cases, files })
	// one scan of the ledger per test file, read by each of its rows and by its open block
	const freezeOf = freezeReaderOf({ ledger, testCode })
	/** The case is one this green judges: run and targeted; of a moved file, run or skipped only at this run. */
	function isJudgedByGreen(testCase: RunCase): boolean {
		return isCaseJudgedByGreen({
			testCase,
			targets: context.targets,
			movedFiles,
			isSkippedAtThisRun,
		})
	}
	// the ledger's red cases, read once: the cut-title orphans of a case with no proof are among them
	const redCases = ledgerCasesOf({ ledger: context.ledger, kind: 'red' })
	const verdicts = cases.filter(isJudgedByGreen).map(function judgeCase(testCase) {
		const movedFile = movedFiles.has(testCase.file)
		const testFileHash = testCode.get(testCase.file) ?? ''
		// the last proof the read rule counts: a stale acceptance or revision never stands in for the red
		const reading = caseProofOf({
			root,
			ledger,
			testCase: idOf(testCase),
			current: {
				testFileHash,
				caseHash: testCase.caseHash,
				dependencies: listDependencies(testCase.file).dependencies,
			},
			declared: { ...declared, retired: context.retired },
		})
		const counted = reading.proof
		// a case of a file moved with its bytes holds the base's proof, unless its own stands at the file's bytes now
		const proof =
			movedFile && counted?.testFileHash !== testFileHash
				? movedFileProofOf({ testCase, testFileHash, productionHash })
				: counted
		// a module mock CI cannot apply wins: the cause to fix; a member of a duplicate group is refused whatever its
		// receipts: they name no single case
		const refusal = mocking.some((refused) => refused.file === testCase.file)
			? MODULE_MOCK_REASON
			: (memberReasons.get(caseLabel(testCase)) ??
				greenRefusal({
					testCase,
					proof,
					freeze: freezeOf(testCase.file),
					cutPairs: proof
						? []
						: cutTitlePairsOf({
								context,
								testCase: idOf(testCase),
								redCases,
								acceptances,
								revisions,
							}),
					testCode,
					productionHash,
					movedFile,
					outdated: (red) =>
						!reading.counting.includes(red)
							? undefined
							: redOutdatedRefusalOf({
									testCase,
									outdating: reading.outdatedBy,
									lot: lotNameOf(params.admission.lotFolder),
								}),
				}))
		return { testCase, proof, refusal, reading }
	})
	const proven = verdicts
		.filter(({ proof, refusal }) => refusal === undefined && !isTestOnlyProof(proof))
		.map(({ testCase }) => ({ ...idOf(testCase), caseHash: testCase.caseHash }))
	// a green at code put back is flagged for each case it proves with no advancing green before
	const rollbackLabels = new Set(
		rollbackCasesOf({ ledger: judging, cases: proven, movedBack }).map(caseLabel),
	)
	for (const { testCase, proof, refusal, reading } of verdicts) {
		const base = {
			...idOf(testCase),
			testFileHash: testCode.get(testCase.file) ?? '',
			caseHash: testCase.caseHash,
			productionHash,
			at,
		}
		// an entry of the lot file the store does not back: shown on the case's line, never counted
		const notes = unverifiedNotesOf({
			declared,
			testCase,
			caseHash: testCase.caseHash,
			counting: reading.counting,
			lot: lotNameOf(params.admission.lotFolder),
			proven: refusal === undefined && !isTestOnlyProof(proof),
		})
		if (refusal) {
			// a refusal of several lines (one per cut-title pair): the first on the case's line, the others beneath it
			const [first, ...more] = refusal.split('\n')
			entries.push({ ...base, kind: 'refused', reason: joinParts([first, ...more]) })
			lines.push(
				statusLine({
					label: 'refused',
					id: caseLabel(testCase),
					detail: joinParts([first, ...notes]),
				}),
				...more,
			)
		} else if (proof && isTestOnlyProof(proof)) {
			// a pass needing no red: recorded again when the production or the test file moved on since its last run
			if (!isProvenAt({ proof: reading, productionHash }))
				entries.push({
					...base,
					kind: proof.kind,
					...(proof.reason && { reason: proof.reason }),
					...(proof.onBase && { onBase: proof.onBase }),
				})
			lines.push(
				statusLine({
					label: proof.kind,
					id: caseLabel(testCase),
					detail: joinParts([
						NOT_RUN_CASE_STATES.includes(testCase.state) ? SKIPPED_AT_THIS_RUN : '',
						proof.kind === 'revised'
							? (revisedWordsOf({
									root,
									ledger,
									testCase: idOf(testCase),
									dependencies: listDependencies(testCase.file).dependencies,
									lotBase,
								}) ?? '')
							: '',
						...notes,
					]),
				}),
			)
		} else {
			const flags: ReceiptFlag[] = rollbackLabels.has(caseLabel(testCase)) ? ['rollback'] : []
			entries.push({ ...base, kind: 'green', ...(flags.length && { flags }) })
			lines.push(
				statusLine({
					label: 'green',
					id: caseLabel(testCase),
					detail: joinParts([flagsDetailOf(flags), ...notes]),
				}),
			)
		}
	}
	// the members the run leaves unjudged (skipped, not targeted): listed, no receipt (they still fail the run)
	const listedMembers = cases.filter(
		(testCase) => memberReasons.has(caseLabel(testCase)) && !isJudgedByGreen(testCase),
	)
	lines.push(...listedMembers.map((testCase) => duplicateLine({ testCase, memberReasons })))
	// each file a red left open: its block once, after its refusal lines
	lines.push(
		...openBlocksOfGreen({
			freezeOf,
			files: files.filter((file) => !movedFiles.has(file.file)).map((file) => file.file),
			lot: lotNameOf(params.admission.lotFolder),
		}),
	)
	// a red-receipted case the run gave no verdict in its project: refused, no receipt (no verdict exists to record)
	lines.push(
		...unaccountedRedsOf({
			ledger,
			root,
			base: context.base,
			files: booksFilesOf({
				files,
				notVitest: zeroCases.notVitest,
				hashOf: (file) => testCode.get(file) ?? '',
				movedFiles,
			}),
			targets: context.targets,
			cases,
			judged: judgedAmong(verdicts.map(({ testCase }) => testCase)),
			accounted: new Set(
				[...verdicts.map(({ testCase }) => testCase), ...listedMembers].map(caseLabel),
			),
			moves: params.admission.moves,
			acceptances,
			revisions,
			retired: context.retired,
			projectsRunning: (file) =>
				projectsRunningFile({ selection: context.vitestSelection?.peek(), file }),
		}).map(unaccountedLine),
	)
	const greenMoved = treeMovedRefusalOf({ root, start: params.startHash, verb: 'tdd green' })
	if (greenMoved !== undefined)
		return treeRefusalAnswerOf({ refusal: greenMoved, json: params.context.json })
	// after the tree check: it reads git, and a git that fails is that refusal's to say
	lines.push(
		...provenElsewhereLines({
			root,
			cases: verdicts
				.filter(({ refusal, testCase }) => refusal !== undefined && testCase.state === 'passed')
				.map(({ testCase }) => testCase),
			retired: context.retired,
		}),
	)
	const ledgerRefusal = appendEntries({ root, entries, production })
	if (ledgerRefusal)
		return resultOf({ exitCode: 1, lines: [`tdd green: ${ledgerRefusal.refused}`] })
	confirmAcceptances({
		root,
		lotFolder: params.admission.lotFolder,
		acceptances,
		current: caseHashCurrentsOf(cases),
		bodyOf: bodyOfCases(cases),
		known: chainKnownOf({ ledger: context.ledger, cases }),
		now: context.now(),
	})
	// after the ledger write: the lot's receipts stand whatever the arrived files answer
	const arrived = await arrivedPartOf({
		context: params.context,
		lotFolder: params.admission.lotFolder,
	})
	lines.push(...arrived.lines)
	const summary = `tdd green: ${countLines({ lines, label: 'green' })} green, ${countLines({ lines, label: 'unchanged' })} unchanged, ${countLines({ lines, label: 'refused' })} refused${duplicateCountOf(lines)}${notCountedOf(rollbackLabels.size)}${arrived.suffix}`
	const refused = countLines({ lines, label: 'refused' })
	const unjudgedMembers = countLines({ lines, label: DUPLICATE_LABEL })
	// counted before: the rollback line is no case line
	// a flagged green has no earlier proof to stand on
	lines.push(
		...rollbackLinesOf({
			notCounted: rollbackLabels.size,
			unproven: rollbackLabels.size,
			movedBack,
			kind: 'green',
		}),
	)
	// counted before: the module mock's line names the cause of its cases' refusals, once per file
	lines.push(...mocking.map(moduleMockLine))
	const warning = await recordTddPart({ context, at, judged: params.startHash })
	// the projects the run selected, said before its lines
	const notes = selectionNotes({ selection: context.vitestSelection?.peek(), refused: [] })
	// read at the run's end: a station can end while the cases run
	const note = namedGreenNoteOf({ context: params.context, lotFolder: params.admission.lotFolder })
	return finish({
		context,
		lines: [...changeNotes, ...notes, ...lines],
		summary,
		refused,
		notCounted: rollbackLabels.size,
		unproven: rollbackLabels.size,
		unjudgedMembers,
		duplicates,
		warning,
		note,
	})
}

/**
 * The lines and the summary's suffix of the test files that arrived with the base since the lot's cut
 * (`arrivedTestFilesOf`, `judgeArrived`); empty for a run that has none to judge.
 */
async function arrivedPartOf(params: {
	context: TddContext
	lotFolder: string | undefined
}): Promise<{ lines: string[]; suffix: string }> {
	const { context } = params
	const { root, base, presence, declaration } = context
	const arrived = arrivedTestFilesOf({
		root,
		base,
		atLotBase: context.atLotBase,
		targets: context.targets,
		presence,
		lotFolder: params.lotFolder,
	})
	if ('skip' in arrived) return { lines: [], suffix: '' }
	const files = 'files' in arrived ? arrived.files.map((file) => testFileOf({ root, file })) : []
	const reading = withSelectionReader({ context, files })
	const { statuses, routes, suffix } = await judgeArrived({
		arrived,
		runFiles: () => runArrivedFiles({ context: reading, files }),
		runOnBase: (testCases) =>
			runCasesOnBase({
				root,
				base,
				presence,
				declaration,
				testCases,
				overlay: false,
				observer: runnerObserverOf({ context, name: 'tdd green on the base' }),
				...(reading.vitestSelection && { vitestSelection: reading.vitestSelection }),
			}),
	})
	return { lines: [...statuses.map(statusLine), ...routes], suffix }
}

/**
 * The answer of a whole green whose hook parts passed with no test file of the change: the files that arrived with the
 * base are still judged, their lines before the one summary line. `--json` answers JSON, files arrived or not.
 */
async function noCasesResultOf(context: TddContext): Promise<CommandResult> {
	const lotFolder = ownLotFolderOf({ cwd: context.root })
	const { lines, suffix } = await arrivedPartOf({ context, lotFolder })
	const summary = `${GREEN_HOOK_PARTS_TEXTS.noCases}${suffix}`
	if (lines.length === 0 && !context.json) return { exitCode: 0, output: textOf([summary]) }
	return finish({
		context,
		lines,
		summary,
		refused: countLines({ lines, label: 'refused' }),
		notCounted: 0,
		unproven: 0,
		unjudgedMembers: 0,
		duplicates: [],
	})
}

/** The arrived files run as a green runs its own, and the cases they list. */
async function runArrivedFiles(params: {
	context: TddContext
	files: readonly ChangedTestFile[]
}): Promise<ArrivedRun> {
	const { context, files } = params
	const modules = await announcedRun({
		context,
		subcommand: 'green',
		files: files.map((file) => file.file),
		refusesOutsideErrors: true,
	})
	if ('failure' in modules) return modules
	const { root, declaration, syncOutputs } = context
	const listed = readRunCases({ root, declaration, syncOutputs, modules, files })
	const zeroCases = judgeZeroCaseFiles({
		root,
		configs: readVitestConfigs({ root }),
		modules,
		files,
		unlisted: listed.unlisted,
		collectOnly: false,
		selected: everyCaseSelected,
	})
	return { ...listed, zeroCases }
}

/** The line of a green that named its tests while its lot's walk asks a whole one; none otherwise. */
function namedGreenNoteOf(params: {
	context: TddContext
	lotFolder: string | undefined
}): string | undefined {
	const { context, lotFolder } = params
	if (lotFolder === undefined || !namesTestTarget(context)) return undefined
	return isWholeGreenAsked({ lotFolder }) ? NAMED_GREEN_NOTE : undefined
}

/**
 * The tdd part of the `tests.json` of the lot whose own worktree runs the green, shown as a progress step while it reads
 * the cases: the `!` line when it could not be written; nothing outside a lot's own worktree.
 */
async function recordTddPart(params: {
	context: TddContext
	at: string
	/** The state the run started on: the part is folded only while the tree is still it after the collect. */
	judged: string | null
}): Promise<string | undefined> {
	const { context } = params
	const found = testsRecordFolderOf({ cwd: context.root })
	if (found === undefined || 'warning' in found) return found?.warning
	const { folder } = found
	const clock = createSystemClock()
	const startedAt = clock.now()
	const running = context.progress?.start({ name: TESTS_RECORD_STEP, detail: '' })
	const warning = await refreshTddPart({
		folder,
		root: context.root,
		packageJson: context.packageJson,
		declaration: context.declaration,
		base: context.base,
		presence: context.presence,
		at: params.at,
		judged: params.judged,
	})
	running?.finish(
		`${warning === undefined ? '✓' : '✗'} ${TESTS_RECORD_STEP}  ${formatDuration(clock.now() - startedAt)}`,
	)
	return warning
}

/** The case is one the run judges: it ran (not skipped) and the command line targets it. */
function isJudgedByRun(params: { testCase: RunCase; context: TddContext }): boolean {
	return isCaseJudgedByGreen({
		testCase: params.testCase,
		targets: params.context.targets,
		movedFiles: NO_MOVED_FILES,
		isSkippedAtThisRun: () => false,
	})
}

/**
 * The refusal reason of each member of the duplicate groups, by its case label: the hint names the cut of a
 * table title when a member's title is one (`isTableTitledAt`).
 */
function memberReasonsOf(params: {
	duplicates: readonly DuplicateCaseId[]
	cases: readonly RunCase[]
	files: readonly ChangedTestFile[]
}): Map<string, string> {
	const reasons = new Map<string, string>()
	for (const duplicate of params.duplicates) {
		const members = params.cases.filter((testCase) =>
			isDuplicateMember({ testCase, duplicates: [duplicate] }),
		)
		const text = params.files.find((file) => file.file === duplicate.file)?.text
		const tableTitled =
			text !== undefined &&
			members.some(
				(member) =>
					member.location !== undefined &&
					isTableTitledAt({ text, file: duplicate.file, location: member.location }),
			)
		const reason = duplicateReasonOf({ duplicate, tableTitled })
		for (const member of members) reasons.set(caseLabel(member), reason)
	}
	return reasons
}

/** The line of a member a run leaves unjudged: `duplicate  <case>  <reason>`. */
function duplicateLine(params: {
	testCase: RunCase
	memberReasons: ReadonlyMap<string, string>
}): string {
	const id = caseLabel(params.testCase)
	return statusLine({
		label: DUPLICATE_LABEL,
		id,
		detail: params.memberReasons.get(id) ?? '',
	})
}

/** `, <n> duplicate` for the summary when members were left unjudged; nothing otherwise. */
function duplicateCountOf(lines: readonly string[]): string {
	const count = countLines({ lines, label: DUPLICATE_LABEL })
	return count ? `, ${count} ${DUPLICATE_LABEL}` : ''
}

/** Whether the case's last proof is one a green run only reports (no green receipt): unchanged, accepted, revised. */
function isTestOnlyProof(proof: TddReceipt | undefined): boolean {
	return proof?.kind === 'unchanged' || proof?.kind === 'accepted' || proof?.kind === 'revised'
}

/**
 * The proof a case of a file moved with its bytes holds when it has none of its own at the file's bytes now: the
 * base's, as an `unchanged` receipt would hold it (no receipt is read for it; one is recorded when it passes).
 */
function movedFileProofOf(params: {
	testCase: RunCase
	testFileHash: string
	productionHash: string
}): TddReceipt {
	const { testCase } = params
	return {
		...idOf(testCase),
		kind: 'unchanged',
		testFileHash: params.testFileHash,
		caseHash: testCase.caseHash,
		productionHash: params.productionHash,
		at: '',
	}
}

/** The block of each file of a green run a red left open (`openFileLinesOf`), once per file. */
function openBlocksOfGreen(params: {
	freezeOf: (file: string) => FileFreeze
	files: readonly string[]
	lot: string | undefined
}): string[] {
	return params.files.flatMap(function openBlockOf(file): string[] {
		const open = openFileReadOf({ file, freeze: params.freezeOf(file) })
		return open === undefined ? [] : openFileLinesOf({ open, lot: params.lot })
	})
}

/**
 * Why a case cannot be green now, or undefined when its green is earned: its file left open by a red; no proof; its test code edited since the red
 * that froze it (never for a file moved with its bytes: its bytes are the base's); then, whatever its proof, a run
 * that did not pass it (a pass needing no red the run did not run is none); last, a red proof with nothing changed in
 * production since.
 */
function greenRefusal(params: {
	testCase: RunCase
	proof: TddReceipt | undefined
	/** The freeze of the case's file at its hash now, read once for the file. */
	freeze: FileFreeze
	/** The counted reds recorded under a cut title of the case, each with the case (only read when there is no proof). */
	cutPairs: readonly CutTitlePair[]
	testCode: Map<string, string>
	productionHash: string
	/** The case's file is moved with its bytes: a freeze of its path at other bytes says nothing now. */
	movedFile: boolean
	/** Why a red proof no longer proves its test code (a sibling's red run froze it after); undefined when it does. */
	outdated: (proof: TddReceipt) => string | undefined
}): string | undefined {
	const { testCase, proof } = params
	// a file a red left open: every row of it refused with the open note, before any proof is read
	if (!params.movedFile) {
		const open = openNoteOf({ freeze: params.freeze, testCase: idOf(testCase) })
		if (open !== undefined) return open
	}
	if (!proof)
		return params.cutPairs.length === 0
			? NO_RED_RECEIPT
			: params.cutPairs
					.map((pair) =>
						fillMessage({
							template: CUT_TITLE_RED_RECEIPT,
							values: {
								cut: shellWord(caseLabel(pair.cut)),
								whole: shellWord(caseLabel(pair.whole)),
							},
						}),
					)
					.join('\n')
	if (!params.movedFile) {
		// as frozen; a file no red recorded, as its proof saw it
		const fileUntouched = isFileAsFrozen({
			freeze: params.freeze,
			testFileHash: params.testCode.get(testCase.file),
			proofTestFileHash: proof.testFileHash,
		})
		if (!fileUntouched || proof.caseHash !== testCase.caseHash) return FROZEN_AFTER_RED
	}
	// a real ledger receipt, moved file or not (the synthetic proof of a moved file is none: its callback says undefined)
	const outdated = params.outdated(proof)
	if (outdated) return outdated
	// a pass needing no red the run did not run (a moved file's case skipped only now, a node:test todo): it did not
	// fail, and nothing else can prove it
	if (isTestOnlyProof(proof) && NOT_RUN_CASE_STATES.includes(testCase.state)) return undefined
	if (testCase.state !== 'passed')
		return testCase.failure
			? `still fails: ${testCase.failure.kind}: ${firstLine(testCase.failure.message)}`
			: `${testCase.state}: the run did not pass it`
	if (isTestOnlyProof(proof)) return undefined
	if (proof.productionHash === params.productionHash) return NOTHING_CHANGED_SINCE_RED
	return undefined
}

async function runStatus(context: TddContext): Promise<CommandResult> {
	const state = await readTddState(context)
	if ('failure' in state) return runFailureResult({ subcommand: 'status', failure: state })
	if (context.json)
		return {
			exitCode: 0,
			// the dependencies of a case are read by the receipts check, not part of the status report
			output: jsonOf(
				{ ...state, cases: state.cases.map(({ dependencies: _dependencies, ...line }) => line) },
				2,
			),
		}
	if (context.flagsOnly) {
		const flagged = state.cases.filter((line) => line.flags.length)
		return resultOf({
			exitCode: 0,
			lines: flagged.length
				? flagged.map(
						(line) => `${line.status}  ${caseLabel(line)}  flags: ${line.flags.join(', ')}`,
					)
				: ['tdd status: no case of the change carries a flag'],
		})
	}
	// a test file with cases already says so on each case line
	const listed = new Set(state.cases.map((line) => line.file))
	const helpersUnfrozen = state.unfrozen.filter((file) => !listed.has(file))
	const lot = lotNameOf(ownLotFolderOf({ cwd: context.root }))
	const lines = [
		...state.cases.map(
			(line) =>
				`${line.status}  ${caseLabel(line)}${line.flags.length ? `  flags: ${line.flags.join(', ')}` : ''}${(line.notes ?? []).map((note) => `  ${note}`).join('')}`,
		),
		...state.cases.flatMap((line) => skippedReceiptsLine(line) ?? []),
		...movesLines(state.moves),
		...supersededLinesOf(state.movedUses),
		...state.openFiles.flatMap((open) => openFileLinesOf({ open, lot })),
		...(helpersUnfrozen.length
			? [`test code changed outside tdd red: ${helpersUnfrozen.join(', ')}`]
			: []),
		...state.findings.map(findingLine),
		...state.unlisted.map(
			(file) =>
				`cannot list  ${file.file}  ${file.failure.kind}: ${firstLine(file.failure.message)}`,
		),
		...state.unaccounted.map(unaccountedLine),
		...zeroCaseLines({
			refused: state.zeroCases ?? [],
			notVitest: state.notVitest ?? [],
			pytestIgnored: state.pytestIgnored ?? [],
		}),
		// the suite infrastructure a config names in a way tdd cannot read: said, never dropped in silence
		...createModuleResolver({ root: context.root }).unreadableSetup.map((value) =>
			UNREAD_SETUP_LINE.replace('{config}', () => value.config)
				.replace('{property}', () => value.property)
				.replace('{text}', () => value.text),
		),
	]
	return resultOf({
		exitCode: 0,
		lines: lines.length
			? [...lines, ...unnamedReceiptsLines(context)]
			: ['tdd status: no test code new or changed since the base'],
	})
}

/**
 * A failed run (no report, or an exit its report does not explain), exit 1: the cli's reason on its line, then the
 * failure's lines, relayed.
 */
function runFailureResult(params: {
	subcommand: TddSubcommand
	failure: TestRunFailure
}): CommandResult {
	const { failure, tail } = params.failure
	const own = textOf([`tdd ${params.subcommand}: ${failure}`])
	return { exitCode: 1, output: tail?.length ? joinedOf([own, relayedTextOf(tail)]) : own }
}

/**
 * The cases a red run asks its runners for: the cases the command line names, when it names cases and no whole
 * file (`<file>::<case>` runs only that case: vitest skips the others, node never starts them); else every case.
 */
function targetedFilter(targets: TddTargets): RunnerParams['filter'] {
	if (targets.cases.length === 0 || targets.files.length > 0) return 'all'
	return { names: targetedNames(targets) }
}

/** The case is one a red run selected: every case without a name filter, else one the command line names. */
function isSelectedByRed(params: { testCase: TestCaseId; targets: TddTargets }): boolean {
	return targetedFilter(params.targets) === 'all' || isTargeted(params)
}

/**
 * The command line's targets resolved against the cases the run reported, or the refusal (exit 2, one line per target
 * that names no case or whose file the run did not list, nothing recorded).
 */
function resolveRunTargets(params: {
	context: TddContext
	modules: readonly ReportedModule[]
	run: { cases: readonly RunCase[]; unlisted: readonly UnlistedFile[] }
	/** The test files the run was asked to run. */
	runFiles: readonly ChangedTestFile[]
	/** A skipped case whose skip stands for this run's judge (judged as today): a target whose every case the run skipped without such a standing skip is refused as skipped. */
	skipStands: (testCase: RunCase) => boolean
}): { targets: TddTargets } | { refusal: CommandResult } {
	const { context, modules } = params
	const resolved = resolveTargets({
		targets: context.targets,
		cases: params.run.cases,
		skipStands: params.skipStands,
		unlisted: params.run.unlisted,
		isRunFile: (file) => params.runFiles.some((runFile) => runFile.file === file),
		runnerOf: function runnerOfFile(file) {
			if (params.run.unlisted.some((unlisted) => unlisted.file === file)) return undefined
			return modulesOf({ root: context.root, modules, file })[0]?.runner
		},
	})
	if ('targets' in resolved) return resolved
	return { refusal: resultOf({ exitCode: 2, lines: resolved.refusals }) }
}

/** The cases of the files `filter` asks (default: every one), run by their runners, the run announced first (a start line or a spinner). */
async function announcedRun(params: {
	context: TddContext
	subcommand: TddSubcommand
	files: string[]
	filter?: RunnerParams['filter']
	baseTexts?: RunnerParams['baseTexts']
	ownCode?: boolean
	refusesOutsideErrors?: RunnerParams['refusesOutsideErrors']
	onRunnerEnd?: RunnerParams['onRunnerEnd']
}): Promise<Awaited<ReturnType<typeof runTestCases>>> {
	const { context } = params
	return runTestCases({
		root: context.root,
		files: params.files,
		filter: params.filter ?? 'all',
		...(params.baseTexts && { baseTexts: params.baseTexts }),
		...(params.ownCode && { ownCode: true }),
		...(params.refusesOutsideErrors && { refusesOutsideErrors: true }),
		...(params.onRunnerEnd && { onRunnerEnd: params.onRunnerEnd }),
		...(context.vitestSelection && { vitestSelection: context.vitestSelection }),
		observer: runnerObserverOf({ context, name: `tdd ${params.subcommand}` }),
	})
}

/** Each runner's run shown as a progress step `<name>: <runner>`: a running line, then its mark and duration. */
function runnerObserverOf(params: {
	context: TddContext & TddRunSteps
	name: string
}): RunnerObserver {
	const { context } = params
	const clock = createSystemClock()
	return {
		start: function startRunnerStep({ runner, fileCount }) {
			const startedAt = clock.now()
			const name = `${params.name}: ${RUNNER_DISPLAY_NAMES[runner]}`
			const running = context.progress?.start({ name, detail: `${fileCount} test file(s)` })
			return {
				finish: function finishRunnerStep({ failed }) {
					const durationMs = clock.now() - startedAt
					context.onStep?.({ name, files: fileCount, failed, durationMs })
					running?.finish(
						`${failed ? '✗' : '✓'} ${name} ran ${fileCount} test file(s)  ${formatDuration(durationMs)}`,
					)
				},
			}
		},
	}
}

/**
 * The context with the reader of the run's vitest projects (`createVitestSelectionReader`) over the files it runs and
 * the base's deleted test files (a base collect runs those): read on first use, once; a selection that could not be
 * read is answered by the vitest run, as its step.
 */
function withSelectionReader(params: {
	context: TddContext
	files: readonly ChangedTestFile[]
}): TddContext {
	const { context } = params
	return {
		...context,
		vitestSelection: createVitestSelectionReader({
			root: context.root,
			packageJson: context.packageJson,
			files: params.files,
			baseFiles: listDeletedTestFiles(context),
			announce: probeAnnouncerOf(context),
		}),
	}
}

/** A probe asked outside a test run's step, shown as its own progress step: a running line, then its duration. */
function probeAnnouncerOf(context: TddContext): ProbeAnnouncer {
	return async function announceProbe(run) {
		const clock = createSystemClock()
		const startedAt = clock.now()
		const running = context.progress?.start({ name: VITEST_PROJECTS_STEP, detail: '' })
		let failed = true
		try {
			const result = await run()
			failed = false
			return result
		} finally {
			running?.finish(
				`${failed ? '✗' : '✓'} ${VITEST_PROJECTS_STEP}  ${formatDuration(clock.now() - startedAt)}`,
			)
		}
	}
}

/**
 * The command's reader when its selection asked every one of `files` (or selects every project); else a reader over
 * them (a red's orphan helpers' dependents, found after its run; a red of helpers alone asked none). That second
 * reader keeps its own base-check cache: no path reaches it today, the dependents never run on a base copy.
 */
async function readerCovering(params: {
	context: TddContext
	files: readonly string[]
}): Promise<VitestSelectionReader> {
	const { context } = params
	const reader = context.vitestSelection
	const selection = await reader?.select({ announced: true })
	if (reader && selection) {
		if ('failure' in selection || selection.ci.kind === 'all') return reader
		const asked = new Set([...selection.held, ...selection.outside])
		if (params.files.every((file) => asked.has(file))) return reader
	}
	return createVitestSelectionReader({
		root: context.root,
		packageJson: context.packageJson,
		files: params.files.map((file) => testFileOf({ root: context.root, file })),
		baseFiles: [],
		announce: probeAnnouncerOf(context),
	})
}

/**
 * The files mocking a module (`vi.mock`, `vi.doMock`) that a project of the run sharing modules between files holds;
 * the selection read only when a file mocks one.
 */
async function moduleMockRefusalsOf(params: {
	context: TddContext
	files: readonly ChangedTestFile[]
}): Promise<ModuleMockRefusal[]> {
	const mocking = params.files.flatMap((file) => {
		const [call] = moduleMockCalls({ text: file.text, file: file.file })
		return call ? [{ file: file.file, call }] : []
	})
	if (mocking.length === 0) return []
	// before the run: the probe is a step of its own
	const selection = await params.context.vitestSelection?.select({ announced: true })
	if (!selection || 'failure' in selection) return []
	return mocking.flatMap(({ file, call }) => {
		const project = sharingProjectOf({ selection, file })
		return project === undefined
			? []
			: [{ file, call: `${VITEST_VI_BINDING}.${call.method}`, line: call.line, project }]
	})
}

/** The refusal line of a file mocking a module in a project sharing modules between files. */
function moduleMockLine(refusal: ModuleMockRefusal): string {
	return statusLine({
		label: 'refused',
		id: refusal.file,
		detail: fillMessage({
			template: MODULE_MOCK_REFUSAL,
			values: { call: refusal.call, line: String(refusal.line), project: refusal.project },
		}),
	})
}

/** A refusal of a whole file (it cannot run, or holds a focus marker), kept in the ledger. */
function fileRefusal(params: {
	file: string
	reason: string
	productionHash: string
	testCode: Map<string, string>
	at: string
}): TddReceipt {
	return {
		kind: 'refused',
		file: params.file,
		name: '',
		project: '',
		testFileHash: params.testCode.get(params.file) ?? '',
		caseHash: '',
		productionHash: params.productionHash,
		reason: params.reason,
		at: params.at,
	}
}

/**
 * A red or green run's result: exit 1 on a refusal, a duplicate member left unjudged or a case whose receipt flagged
 * `rollback` (not counted) leaves it unproven; `--json` with the groups and the number not counted.
 */
function finish(params: {
	context: TddContext
	lines: string[]
	summary: string
	refused: number
	/** The receipts of the run flagged `rollback`: written, never counted. */
	notCounted: number
	/** The cases of those receipts with no earlier proof that still counts. */
	unproven: number
	/** The duplicate members the run listed without judging them. */
	unjudgedMembers: number
	duplicates: readonly DuplicateCaseId[]
	/** The `!` line of a record the run could not write (its receipts stand). */
	warning?: string
	/** What is left to do after a passing run: the last line, the key `note` with `--json`; dropped on exit 1. */
	note?: string
}): CommandResult {
	const { warning } = params
	const exitCode = params.refused + params.unjudgedMembers + params.unproven > 0 ? 1 : 0
	const note = exitCode === 0 ? params.note : undefined
	if (params.context.json)
		return {
			exitCode,
			output: jsonOf(
				{
					lines: params.lines,
					refused: params.refused,
					notCounted: params.notCounted,
					duplicates: params.duplicates,
					...(warning !== undefined && { warning }),
					...(note !== undefined && { note }),
				},
				2,
			),
		}
	return resultOf({
		exitCode,
		lines: [
			...params.lines,
			params.summary,
			...(warning === undefined ? [] : [warning]),
			...(note === undefined ? [] : [note]),
		],
	})
}

/** How many output lines report `label` (red, green, refused...). */
function countLines(params: { lines: readonly string[]; label: string }): number {
	return params.lines.filter((line) => line.startsWith(`${params.label} `)).length
}

/** The `flags:` part of a receipt line; a receipt flagged `rollback` says it is not counted (display only). */
function flagsDetailOf(flags: readonly ReceiptFlag[]): string {
	if (flags.length === 0) return ''
	return `flags: ${flags.join(', ')}${flags.includes('rollback') ? ROLLBACK_NOT_COUNTED_END : ''}`
}

/** `, <n> not counted (rollback)` for the summary when receipts of the run are not counted; nothing otherwise. */
function notCountedOf(notCounted: number): string {
	return notCounted ? `, ${notCounted} not counted (rollback)` : ''
}

/**
 * After the case lines, when a receipt of the run is flagged `rollback` (`notCounted` > 0): the rollback line then
 * the route of the run's kind (the no-green clause ends it), or, when no case is left unproven, that the earlier reds
 * still count.
 */
function rollbackLinesOf(params: {
	notCounted: number
	unproven: number
	movedBack: readonly string[]
	kind: 'red' | 'green'
}): string[] {
	if (params.notCounted === 0) return []
	return [
		ROLLBACK_LINE.replace('{files}', params.movedBack.join(', ')),
		params.unproven === 0
			? ROLLBACK_EARLIER_RED
			: `${ROLLBACK_UNCOUNTED_ROUTES[params.kind]}; ${ROLLBACK_NO_GREEN_ROUTE}`,
	]
}

/**
 * The flagged cases of a red run with no earlier red that still counts, read over the ledger with the entries the run
 * wrote: its own freeze may outdate that red. A red whose test code is no longer as its run froze it proves nothing
 * either (`isTestCodeMoved`).
 */
function countUnproven(params: {
	context: TddContext
	entries: readonly TddEntry[]
	declared: RunDeclarations['declared']
	flagged: ReadonlyArray<{ testCase: TestCaseId; current: ProofCurrent }>
	/** The changed test code of the run. */
	testCode: ReadonlyMap<string, string>
}): number {
	const { root, ledger, retired } = params.context
	const written = { ...ledger, entries: [...ledger.entries, ...params.entries] }
	const declared = { ...params.declared, retired }
	return params.flagged.filter(({ testCase, current }) => {
		const proof = caseProofOf({ root, ledger: written, testCase, current, declared })
		return (
			!standsRed({ proof }) ||
			isTestCodeMoved({
				root,
				entries: written.entries,
				at: proof.proof?.at,
				dependencies: current.dependencies ?? [],
				testCode: params.testCode,
			})
		)
	}).length
}

/**
 * Whether test code that is no test file is another now than the run at `at` froze it: a file that run froze and that
 * is no longer changed (put back to its lot base text, or deleted), or a changed dependency it did not freeze as it is.
 * No freeze of this run holds the first kind. The freeze also holds what the run's other test files used, so a run that
 * leaves those files out still answers for them.
 */
function isTestCodeMoved(params: {
	root: string
	entries: readonly TddEntry[]
	at: string | undefined
	dependencies: readonly string[]
	testCode: ReadonlyMap<string, string>
}): boolean {
	const { root, testCode } = params
	const freeze = params.entries.find(
		(entry): entry is TddFreeze => entry.kind === 'freeze' && entry.at === params.at,
	)
	const frozen = freeze?.files ?? {}
	const stoodOn = [
		...Object.keys(frozen).filter((file) => !testCode.has(file)),
		...params.dependencies.filter((file) => testCode.has(file)),
	]
	function hashNow(file: string): string | undefined {
		return (
			testCode.get(file) ?? (isPresent(join(root, file)) ? hashTestCode({ root, file }) : undefined)
		)
	}
	return stoodOn.some((file) => !isTestFile({ root, file }) && hashNow(file) !== frozen[file])
}

/** The `unfrozen` line of each code helper only accepted or unchanged cases of the red depend on. */
function unfrozenHelperLinesOf(params: {
	root: string
	unfrozen: readonly string[]
	changed: readonly ChangedTestFile[]
	/** The kinds each file of the run was judged: `refused` for a file refused whole. */
	judgedRuns: ReadonlyArray<{ file: string; kinds: readonly string[] }>
	dependenciesOf: (file: string) => readonly string[]
}): string[] {
	const { judgedRuns, changed, ...rest } = params
	return acceptedOnlyHelpersOf({
		...rest,
		files: changed.map((file) => ({
			file: file.file,
			kinds: judgedRuns.find((run) => run.file === file.file)?.kinds ?? ['outside'],
		})),
	}).map((helper) =>
		statusLine({
			label: 'unfrozen',
			id: helper,
			detail: ACCEPTED_ONLY_HELPER_ROUTE.replaceAll('{helper}', () => helper),
		}),
	)
}

function statusLine(params: { label: string; id: string; detail: string }): string {
	return [params.label.padEnd(7), params.id, params.detail].filter(Boolean).join('  ')
}

/** The refusal line of a file whose cases could not be listed. */
function unlistedLineOf(file: UnlistedFile): string {
	return statusLine({
		label: 'refused',
		id: file.file,
		detail: `cannot list its cases: ${notARed(file.failure)}`,
	})
}

/** The parts of a line's detail that are not empty, two spaces apart. */
function joinParts(parts: readonly string[]): string {
	return parts.filter(Boolean).join('  ')
}

/**
 * The counted reds of the file and project of the case whose name is a cut form of its name (quotes folded on both: the
 * name holds a cut separator, and the case's name holds its pieces in order), each paired with the case. A plain
 * substring name is no cut; a red retired, rolled back or skipped does not count.
 */
function cutTitlePairsOf(params: {
	context: TddContext
	testCase: TestCaseId
	redCases: readonly TestCaseId[]
	acceptances: readonly LotCaseEntry[]
	revisions: readonly LotCaseEntry[]
}): CutTitlePair[] {
	const { context, testCase, redCases, acceptances, revisions } = params
	const whole = foldQuotes(testCase.name)
	return redCases
		.filter((red) => red.file === testCase.file && red.project === testCase.project)
		.filter(function isCutOf(red) {
			const cut = foldQuotes(red.name)
			return (
				red.name !== testCase.name &&
				CUT_PIECE_SEPARATOR.test(cut) &&
				holdsInOrder({ text: whole, pieces: cutPiecesOf({ name: cut }) })
			)
		})
		.filter((red) =>
			countingOfCase({ context, testCase: red, acceptances, revisions }).counting.some(
				(receipt) => receipt.kind === 'red',
			),
		)
		.map((cut) => ({ cut, whole: testCase }))
}

/** The receipts of the case split by the read rule, read with the run's ledger and the lot store's retirements. */
function countingOfCase(params: {
	context: TddContext
	testCase: TestCaseId
	acceptances: readonly LotCaseEntry[]
	revisions: readonly LotCaseEntry[]
}): CountingReceipts {
	const { context, ...asked } = params
	return countingReceipts({ ledger: context.ledger, retired: context.retired, ...asked })
}

function idOf(testCase: TestCaseId): TestCaseId {
	return { file: testCase.file, name: testCase.name, project: testCase.project }
}

function isSubcommand(word: string | undefined): word is TddSubcommand {
	return TDD_SUBCOMMANDS.some((subcommand) => subcommand === word)
}

/**
 * The design gate's refusal of `tdd red` in a lot's own worktree, read at the run's base over the lot's scope and the
 * paths its presence map holds; undefined outside a lot, or when the design lets the lot go on.
 */
function redDesignRefusalOf(params: {
	root: string
	change: { base: string; presence: TestCodePresence }
}): string | undefined {
	const lotFolder = ownLotFolderOf({ cwd: params.root })
	if (lotFolder === undefined) return undefined
	return designGateOf({
		lotFolder,
		root: params.root,
		base: params.change.base,
		touched: [...params.change.presence.paths.keys()],
		verb: 'tddRed',
	}).refusal
}
