/**
 * `dialecte gate [--fast | --full | --release] [--base <ref>] [--no-reuse] [--declare <path>]... [--json]` |
 * `dialecte gate --hook [--no-reuse]` - the Definition of Done
 * of the package, inside its repository: `--fast` (default) while iterating, `--full` once per lot. Steps
 * come from `"dialecte": { "gate": { "fast", "full" } }` in package.json, or the defaults; without a package.json,
 * from a root dialecte.json and the steps the repository's files tell (`readStepSource`). One line per
 * step with the counts the step itself printed. While a hand-over script holds the repository it runs only
 * under the hand-over written for this repository (its lots file names it) when no real run of it is in
 * progress, and says so in one line; it refuses otherwise.
 *
 * `--fast` starts with the hygiene of the worktree (nothing staged, the stash as it was when the worktree
 * was made, new files declared). Steps run with the runner's defaults; a vitest test step that fails is rerun
 * once, serially, on its failing files, and its line says which: flaky in parallel or a real failure. The `tdd`
 * step measures the lot from HEAD (the uncommitted work); `--base <ref>` and `--full` (before a merge) measure the
 * whole branch.
 *
 * A run that reaches its steps records them in the worktree's git folder (`dialecte-gate-<mode>.json`),
 * for the hand-over card, with the key of what it checked: the tree, what npm installed, the steps, the
 * `file:` dependencies' folders. A run whose steps ran also goes to the repository's store of records by
 * tree, which every worktree of the repository reads. A green record of the same mode and key answers the
 * steps instead of running them (`--no-reuse` runs them whatever the store holds); the hygiene and the `tdd`
 * step, which are about the worktree and not the tree, run every time.
 *
 * A list holding a scoped step resolves its gate base once per run (`resolveGateBase`: `--base <ref>`, else the
 * base branch's merge-base, else the empty tree); the base enters the key, the scoped steps and the record. Without
 * a scoped step nothing is resolved and `--base` reads the tdd step only. `--release` (alone) runs
 * `dialecte.gate.release` (default: the full steps) like `--full`, its scoped steps against the empty tree, and
 * records `dialecte-gate-release.json`. A gate config the cli cannot run exits 2 (1 under `--hook`).
 *
 * `--hook [--no-reuse]` runs in a commit hook the `dialecte.gate.hook` steps when the package declares them (a package
 * whose suite runs on CI), after the tdd receipts of the lot (`runHookTddStep`: they prove the commit, so no test runs;
 * a failure runs no step); else every step of `--full`, a scoped one against the hook base, with no tdd step. Each step
 * is answered by the newest green record of what is committed that ran it as it is now - any mode (`--fast`, `--full`,
 * `--release`, an earlier hook), its key the tree of the index git hands the hook (never the working files: a merge
 * commit and a partial commit check what they record), what npm installed and the `file:` dependencies, the step itself
 * its own hash (a scoped step's with the hook base, or recorded by a run that checked everything) - and says so on one
 * line naming the run that really ran it: `gate --hook: reused <step> from <mode> <time> (HEAD <short>)`. The steps no
 * record answers run together, in list order, with their usual lines and the verdict.
 * `--no-reuse`, or git variables naming another repository, answer nothing. No hygiene, no hand-over hold (it runs
 * inside `handover run`'s own commit). Every run with a HEAD writes its own record, mode `hook-gate`: each step with
 * its hash, an answered one with the run it came from; it goes to the repository's store, or - given
 * `DIALECTE_CHECK_STORE`, the absolute git common dir of the repository a rehearsal clones - to that store, marked as a
 * rehearsal's (any other value is ignored, said on the hook's first line; no step ever sees the variable). The record
 * is kept only when the working files were the committed tree before and after the steps ran: a step reads the working
 * files, so a run on others answers nothing of the tree. When a hook step is scoped it resolves the hook base once -
 * the hand-over base `handover run` hands down (`DIALECTE_HANDOVER_BASE` with `DIALECTE_HANDOVER_FOLDER`) when a live
 * run of that folder holds it, else the base branch's - and prints it on one more line with what was selected (or
 * `reused`).
 *
 * Every mode (`--hook` and `--commit-msg` too) first refuses a cli started from a linked worktree of the cli repository
 * when the cwd is in a work tree of that same repository (`selfJudgeRefusalOf`): exit 2, the one line naming the main
 * checkout's build on standard error (under `--json` the shared refusal `{ schema, error, next: null }`,
 * `lotRefusalExit`), and no step runs. The started path is `GateRunParams.invokedPath`, default `process.argv[1]`.
 * A stale build is refused the same way, after that (`staleBuildRefusalOf`).
 */
import { join } from 'node:path'

import { readCiCheckJob } from '../lib/ci/local-check-steps.ts'
import { runningCliOf } from '../lib/cli-floor/running-cli.ts'
import { selfJudgeRefusalOf } from '../lib/cli-floor/self-judge.ts'
import { staleBuildRefusalOf } from '../lib/cli-floor/stale-build.ts'
import { unknownOptionRefusal } from '../lib/command-map/verb-options.ts'
import { resultOf } from '../lib/command-result.ts'
import { getArg, hasFlag } from '../lib/config.ts'
import { runGateForecast } from '../lib/coordination/gate-forecast.ts'
import { GATE_STEP_KINDS, HEAVY_STEP_KINDS } from '../lib/events/record-step.constants.ts'
import { partsOf, reuseOf, startStep } from '../lib/events/record-step.ts'
import { computeCheckKey, gateCommandHash } from '../lib/gate-records/check-key.ts'
import { findReusableRecord } from '../lib/gate-records/check-store.ts'
import { HYGIENE_STEP_NAME } from '../lib/gate-records/gate-records.constants.ts'
import { gateRecordPathsOf, writeGateRecord } from '../lib/gate-records/gate-records.ts'
import {
	isLotWorktree,
	nothingRunLine,
	notOnRecordLine,
	resolveGateStore,
	withGateSequence,
} from '../lib/gate-records/gate-sequence.ts'
import { GATE_NO_HEAD_LINE } from '../lib/gate-records/no-head.constants.ts'
import {
	draftCheckedRun,
	renderReuseLine,
	reusedResults,
} from '../lib/gate-records/record-reuse.ts'
import { computeStateTree } from '../lib/gate-records/state-hash.ts'
import { hashGateStep } from '../lib/gate-records/step-reuse.ts'
import { changedFromRunsOf, fastLotBaseOf, rebasedStepOf } from '../lib/gate/changed-from.ts'
import { readEmptyTree, readGivenHandoverBase, resolveGateBase } from '../lib/gate/gate-base.ts'
import {
	GATE_BASE_FLAG_LINE,
	GATE_BASE_REFUSAL_LINE,
	GATE_CONFIG_REFUSAL,
	GATE_FAILED_TAIL_LINE,
	GATE_HOOK_MODE_REFUSAL,
	GATE_RELEASE_MODE_REFUSAL,
	GATE_REUSED_VERDICT,
	GENERATED_LINE,
	GENERATED_NOTHING_LINE,
	GENERATED_PATH_SEPARATOR,
	RELEASE_NOT_COVERING_LINE,
} from '../lib/gate/gate-config.constants.ts'
import {
	applyGateBase,
	GateConfigError,
	listUncoveredFullSteps,
	needsBase,
	renderAbsentDerivedLines,
	resolveGateSteps,
} from '../lib/gate/gate-config.ts'
import { readGivenCheckStore } from '../lib/gate/given-check-store.ts'
import { runCommitMessageGate } from '../lib/gate/hook-commit-message.ts'
import { COMMIT_MSG_TEXTS } from '../lib/gate/hook-declared-commit.constants.ts'
import { runHookGate } from '../lib/gate/hook-gate.ts'
import { HEAD_FILES_NUL_ARGUMENTS } from '../lib/gate/owed-keys.constants.ts'
import { owedPlansOf } from '../lib/gate/owed-keys.ts'
import { runGateSteps, runStepGenerators } from '../lib/gate/run-gate.ts'
import { RELEASE_BASE_VARIABLE } from '../lib/gate/selection.constants.ts'
import { renderStepLines } from '../lib/gate/step-line.ts'
import { readStepSource } from '../lib/gate/step-source.ts'
import { runTddStep } from '../lib/gate/tdd-step.ts'
import { namesAnotherRepository } from '../lib/git-environment.ts'
import { readHeadOrNone, tryReadGit } from '../lib/git.ts'
import { GIVEN_ENVIRONMENT } from '../lib/given-environment.constants.ts'
import { readHandoverHold } from '../lib/handover/handover-lock.ts'
import { GATE_UNDER_HANDOVER, HANDOVER_FILES } from '../lib/handover/handover.constants.ts'
import { startLongRun } from '../lib/keep-awake/long-run.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { asksJson } from '../lib/parse-invocation.ts'
import { printCommandResult } from '../lib/print/command-output.ts'
import { jsonOf, joinedOf, printOut, textOf } from '../lib/print/print.ts'
import { childLinesOf, relayedTextOf } from '../lib/print/relayed.ts'
import { openProcessLiveOutput } from '../lib/progress/process-live-output.ts'
import { createStepProgress } from '../lib/progress/step-progress.ts'
import { createSystemClock } from '../lib/progress/system-clock.ts'
import { shellQuote, shellWord } from '../lib/shell-quote.ts'
import { lotRefusalExit } from '../lib/store/lot-exits.ts'
import { takeWorktreeRunLock } from '../lib/store/run-lock.ts'
import { TREE_MOVED_OUTCOME } from '../lib/store/tree-moved.constants.ts'
import { keepGateRun } from '../lib/tdd/gate-run-keeper.ts'
import { isStackedLotWorktree } from '../lib/tdd/tdd-base.ts'
import { TDD_BASE_SOURCES, TDD_STEP } from '../lib/tdd/tdd.constants.ts'
import { UNFOLDED_GATE_REFUSAL } from '../lib/tdd/tests-record.constants.ts'
import { readTestsRecord, refreshGatePart, testsRecordFolderOf } from '../lib/tdd/tests-record.ts'
import { checkHygiene } from '../lib/worktree/hygiene.ts'
import { checkInstallMatchesTree } from '../lib/worktree/tree-install.ts'

import type { GateSource } from '../lib/ci/local-check-steps.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { GateForecast } from '../lib/coordination/forecast.types.ts'
import type { StepHandle } from '../lib/events/record-step.types.ts'
import type {
	CheckKey,
	DraftedGateRecord,
	GateRecord,
	RecordedRun,
} from '../lib/gate-records/gate-records.types.ts'
import type { GateRecordPlace, GateSequenceHold } from '../lib/gate-records/gate-sequence.types.ts'
import type { FastLotMeasure } from '../lib/gate/changed-from.types.ts'
import type { GateRunBase, UsedGateBase } from '../lib/gate/gate-base.types.ts'
import type { GateStep, GeneratorChange } from '../lib/gate/gate-config.types.ts'
import type { GateMode, StepResult } from '../lib/gate/gate.types.ts'
import type { OwedLedger } from '../lib/gate/owed-keys.types.ts'
import type { LiveOutput, RunningStep } from '../lib/progress/step-progress.types.ts'
import type { Refusal } from '../lib/refusal.types.ts'
import type { GateRunKeeper } from '../lib/tdd/gate-run-keeper.types.ts'
import type { TddBase } from '../lib/tdd/tdd.types.ts'
import type {
	GatePhase,
	GateReuse,
	GateRunParams,
	GateSetup,
	GateView,
	LotSetup,
} from './gate.types.ts'

export async function run(argv: string[]): Promise<void> {
	// the self-judge refusal before any environment read, on standard error as tdd's, lot's and handover's
	const selfJudged = selfJudgeExitOf({ cwd: process.cwd(), argv, invokedPath: process.argv[1] })
	if (selfJudged !== undefined) {
		await printCommandResult({ result: selfJudged })
		return
	}
	// git hands a commit hook the index it commits; the cli cleared it from its own environment at start. When the
	// git variables given name another repository than this folder's, the cli ignores them: what is committed is
	// then unknown, and `gate --hook` runs the tests instead of keying an index that may not be the commit's
	const ignoredGivenRepository = namesAnotherRepository({
		given: GIVEN_ENVIRONMENT,
		folder: process.cwd(),
	})
	const indexFile = ignoredGivenRepository ? undefined : GIVEN_ENVIRONMENT.GIT_INDEX_FILE
	// the base a hand-over run hands its hooks: only `--hook` reads it
	const given = hasFlag(argv, 'hook') ? readGivenHandoverBase(GIVEN_ENVIRONMENT) : {}
	// a rehearsal clone's gate reads and writes the store of the repository it rehearses: an absolute folder only
	// `--commit-msg` never opens the check store: nothing it judges reads it
	const store = hasFlag(argv, 'commit-msg')
		? {}
		: readGivenCheckStore({
				environment: GIVEN_ENVIRONMENT,
				command: `gate --${modeNameOf(argv)}`,
			})
	// the editor git handed the commit-msg hook: only `--commit-msg` reads it
	const gitEditor = hasFlag(argv, 'commit-msg') ? GIVEN_ENVIRONMENT.GIT_EDITOR : undefined
	// the release base a rehearsal hands its clone's hooks: only `--hook` reads it
	const releaseBase = hasFlag(argv, 'hook') ? GIVEN_ENVIRONMENT[RELEASE_BASE_VARIABLE] : undefined
	const result = await runGate({
		cwd: process.cwd(),
		argv,
		...(releaseBase !== undefined && { releaseBase }),
		...(!hasFlag(argv, 'json') && { live: openProcessLiveOutput() }),
		...(indexFile && { indexFile }),
		...(gitEditor !== undefined && { gitEditor }),
		...(ignoredGivenRepository && { reusable: false }),
		...(given.handoverBase && { handoverBase: given.handoverBase }),
		...(given.ignored && { handoverIgnored: given.ignored }),
		...(store.checkStore && { checkStore: store.checkStore }),
		...(store.ignored && { checkStoreIgnored: store.ignored }),
	})
	printOut({ stream: 'stdout', text: result.output })
	if (result.exitCode !== 0) process.exit(result.exitCode)
}

/**
 * The gate's refusal of the running cli: the self-judge one over the cwd, the one folder it acts in, then a stale
 * build's (exit 2, `lotRefusalExit`); undefined when allowed.
 */
function selfJudgeExitOf(params: {
	cwd: string
	argv: readonly string[]
	invokedPath: string | undefined
}): CommandResult | undefined {
	const running = runningCliOf({ invokedPath: params.invokedPath })
	const lines =
		selfJudgeRefusalOf({ folders: [params.cwd], command: 'gate', running }) ??
		staleBuildRefusalOf({ command: 'gate', running })
	return lines === undefined ? undefined : lotRefusalExit({ lines, json: asksJson(params.argv) })
}

export async function runGate(params: GateRunParams): Promise<CommandResult> {
	const selfJudged = selfJudgeExitOf({
		cwd: params.cwd,
		argv: params.argv,
		invokedPath: params.invokedPath ?? process.argv[1],
	})
	if (selfJudged !== undefined) return selfJudged
	const unknown = unknownOptionRefusal({ name: 'gate', argv: params.argv })
	if (unknown) return unknown
	const refused = refuseModeFlags(params.argv)
	if (refused) return refused
	if (hasFlag(params.argv, 'commit-msg')) return runCommitMsgMode(params)
	if (hasFlag(params.argv, 'hook')) return runHookMode(params)
	return runModeGate({ ...params, mode: modeOf(params.argv) })
}

/** The refusal of flags that name two modes at once; undefined when the command line names one at most. */
function refuseModeFlags(argv: string[]): CommandResult | undefined {
	if (
		hasFlag(argv, 'commit-msg') &&
		(hasFlag(argv, 'hook') ||
			hasFlag(argv, 'fast') ||
			hasFlag(argv, 'full') ||
			hasFlag(argv, 'release'))
	)
		return resultOf({ exitCode: 2, lines: [COMMIT_MSG_TEXTS.modeRefusal] })
	if (
		hasFlag(argv, 'release') &&
		(hasFlag(argv, 'fast') || hasFlag(argv, 'full') || hasFlag(argv, 'hook'))
	)
		return resultOf({ exitCode: 2, lines: [GATE_RELEASE_MODE_REFUSAL] })
	if (hasFlag(argv, 'hook') && (hasFlag(argv, 'fast') || hasFlag(argv, 'full')))
		return resultOf({ exitCode: 2, lines: [GATE_HOOK_MODE_REFUSAL] })
	if (hasFlag(argv, 'fast') && hasFlag(argv, 'full'))
		return resultOf({ exitCode: 2, lines: ['gate: --fast or --full, not both'] })
	return undefined
}

/** `--commit-msg <file>`: the commit-msg hook's judge of the message git hands it. */
function runCommitMsgMode(params: GateRunParams): CommandResult {
	return runCommitMessageGate({
		cwd: params.cwd,
		file: getArg(params.argv, 'commit-msg') ?? '',
		indexFile: params.indexFile,
		gitEditor: params.gitEditor,
	})
}

/** The name of the mode a run is in, for the lines that name it: `hook`, else the gate mode. */
function modeNameOf(argv: string[]): string {
	return hasFlag(argv, 'hook') ? 'hook' : modeOf(argv)
}

/** The mode of a run that is not `--hook`: `--release`, `--full`, else `--fast`. */
function modeOf(argv: string[]): GateMode {
	if (hasFlag(argv, 'release')) return 'release'
	return hasFlag(argv, 'full') ? 'full' : 'fast'
}

/** `--hook`: the commit hook's run (`runHookGate`); a gate config the cli cannot run stops the commit (exit 1). */
async function runHookMode(params: GateRunParams): Promise<CommandResult> {
	try {
		return await runHookGate({
			cwd: params.cwd,
			argv: params.argv,
			indexFile: params.indexFile,
			reusable: params.reusable ?? true,
			live: params.live,
			handoverBase: params.handoverBase,
			handoverIgnored: params.handoverIgnored,
			...(params.checkStore && { checkStore: params.checkStore }),
			...(params.checkStoreIgnored && { checkStoreIgnored: params.checkStoreIgnored }),
			...(params.releaseBase !== undefined && { releaseBase: params.releaseBase }),
			warn: params.warn,
		})
	} catch (error) {
		// a broken gate config stops the commit, as any broken gate does
		if (error instanceof GateConfigError)
			return resultOf({
				exitCode: 1,
				lines: [GATE_CONFIG_REFUSAL.replace('{message}', () => error.message)],
			})
		throw error
	}
}

/**
 * A `--fast`, `--full` or `--release` run: the worktree's own steps (the hygiene, the tdd step), then the steps of
 * the list, answered by a green record of the same key or run; the run is recorded, then said.
 */
async function runModeGate(params: GateRunParams & { mode: GateMode }): Promise<CommandResult> {
	// a run holds the lot's run lock from its start to its end: a second one is refused before it reads anything
	const lock = takeWorktreeRunLock({ worktree: params.cwd, json: asksJson(params.argv) })
	if ('refusal' in lock) return lock.refusal
	try {
		return await runModeGateHeld(params)
	} finally {
		lock.release()
	}
}

async function runModeGateHeld(params: GateRunParams & { mode: GateMode }): Promise<CommandResult> {
	const { cwd, argv, mode } = params
	// a long run: the machine stays awake while it lasts, and its record says when it slept all the same
	const sleptSinceStart =
		mode === 'fast'
			? undefined
			: startLongRun({ holdAwake: params.holdAwake, runClocks: params.runClocks })
	const opened = openModeGate(params)
	if ('refused' in opened) return opened.refused
	const { read, record, keeper } = opened
	const setup = { ...read, ...lotMeasureOf({ cwd, argv, mode, setup: read }) }
	const view = viewOf({ live: params.live })
	if (view.progress) for (const line of setup.noticeLines) view.live?.writeLine(textOf([line]))
	// the run's events: its start before any step, its end after the record (D12)
	const kind = GATE_STEP_KINDS[mode]
	const recorder = startStep({
		cwd,
		step: kind,
		heavy: HEAVY_STEP_KINDS.includes(kind),
		warn: params.warn,
	})
	const worktree = await runWorktreeSteps({
		cwd,
		argv,
		mode,
		setup,
		recorder,
		view,
	})
	const worktreeFailed = worktree.results.some((result) => result.status === 'failed')
	// a failed generator that changed the tree stands on both trees
	if (worktree.failedTree) keeper.noteFailed(worktree.results)
	const { owed, reuse } = findOwedAndReuse({ cwd, argv, mode, setup, failed: worktreeFailed })
	const notMoved = keeper.moveTo(worktree.failedTree ?? reuse.keyBefore?.tree)
	if (notMoved !== undefined) return endUnmovedRun({ recorder, worktree, why: notMoved })
	keeper.noteFailed(worktree.results)
	const checked = await runListSteps({
		cwd,
		onResult: (result) => keeper.noteFailed([result]),
		owed,
		mode,
		setup,
		recorder,
		view,
		reuse,
		failed: worktreeFailed,
	})
	// the steps never announced (a declared step with no script) are judged by now
	keeper.noteFailed(checked.results)
	const results = [...worktree.results, ...checked.results]
	const absentLines = [...absentDerivedLines({ setup, mode }), ...setup.leftToCiLines]
	if (view.progress) for (const line of absentLines) view.live?.writeLine(textOf([line]))
	const sleptMs = sleptSinceStart?.()
	const recorded = recordGateRun({ cwd, mode, setup, results, reuse, sleptMs, record, keeper })
	endGateEvents({ recorder, argv, worktree, checked, reuse, recorded })
	// the last step in a lot's worktree: its forecast, a warning only (33CO 4.2, Q6); a release runs none
	const forecast = mode === 'release' ? undefined : runGateForecast({ cwd })
	return renderGateResult({
		forecast,
		mode,
		json: hasFlag(argv, 'json'),
		live: params.live,
		setup,
		results,
		shown: new Set([...worktree.shown, ...checked.shown]),
		generatedLine: worktree.generatedLine,
		absentLines,
		notStored: recorded.notStored,
		stored: recorded.stored,
		...(recorded.notOnRecord !== undefined && { notOnRecord: recorded.notOnRecord }),
		reused: reuse.reused?.record,
	})
}

/**
 * What a run holds before its first step: its setup, where its records go, and its start on the lot's tests.json; a
 * refusal of any of them is the run's answer.
 */
function openModeGate(params: GateRunParams & { mode: GateMode }):
	| { refused: CommandResult }
	| {
			read: GateSetup & { leftToCiLines: string[] }
			record: GateRecordPlace
			keeper: GateRunKeeper
	  } {
	const { cwd, mode } = params
	const read = readGateSetup(params)
	if ('refused' in read) return read
	// the store, the record files and the lot's folder, read once before any hold
	const lot = testsRecordFolderOf({ cwd })
	const store = resolveGateStore({
		root: cwd,
		...(read.checkStore && { checkStore: read.checkStore }),
		lotWorktree: isLotWorktree(lot),
	})
	if ('refused' in store) return { refused: nothingRun({ why: store.refused }) }
	const record = { store, paths: gateRecordPathsOf(cwd), lot }
	const unfolded = refuseUnfolded(record)
	if (unfolded) return { refused: unfolded }
	const kept = keepGateRun({ record, cwd, mode })
	if ('refused' in kept) return { refused: nothingRun({ why: kept.refused }) }
	return { read, record, keeper: kept.keeper }
}

/** A run whose start cannot follow the tree its generators made: its gate step ends failed, and no list step runs. */
function endUnmovedRun(params: {
	recorder: StepHandle
	worktree: GatePhase
	why: string
}): CommandResult {
	const { results, durations } = params.worktree
	const parts = partsOf({ results, durations, reused: new Set() })
	params.recorder.end({ exit: 1, parts, reuse: reuseOf(parts), stateHash: null })
	return nothingRun({ why: params.why })
}

/** A run refused before its steps (a store it may not use, a sequence it cannot hold): exit 1, nothing run. */
function nothingRun(params: { why: string }): CommandResult {
	return resultOf({ exitCode: 1, lines: [nothingRunLine({ command: 'gate', why: params.why })] })
}

/**
 * The records of earlier runs folded into the lot's tests.json first, under one hold of the sequence: this run
 * overwrites the record of its mode, so a failure an earlier refresh could not write would be lost; a fold that cannot
 * be written, or a hold refused, runs nothing (the refusal).
 */
function refuseUnfolded(params: GateRecordPlace): CommandResult | undefined {
	const { lot } = params
	if (lot === undefined) return undefined
	const folded =
		'warning' in lot ? { ran: lot.warning } : foldUnderHold({ ...params, folder: lot.folder })
	if ('refused' in folded) return nothingRun({ why: folded.refused })
	if (folded.ran === undefined) return undefined
	return resultOf({
		exitCode: 1,
		lines: [fillMessage({ template: UNFOLDED_GATE_REFUSAL, values: { line: folded.ran } })],
	})
}

/** The fold of the worktree's records under one hold: its `!` line when it could not be written, or the refusal. */
function foldUnderHold(
	params: GateRecordPlace & { folder: string },
): GateSequenceHold<string | undefined> {
	return withGateSequence({
		store: params.store,
		run: (held) => refreshGatePart({ held, folder: params.folder, paths: params.paths }),
	})
}

/**
 * What a run reads before any step: the hand-over hold, the install of the lock being checked, the step source and
 * the CI check job, the steps of `mode` and - only for a list holding a step that reads the base (`needsBase`) - the
 * gate base, once per run; a refusal of any of them is the run's answer. A step reading `BASE` gets the base commit,
 * or is left to CI with a line when there is none; the command hash holds the list as resolved.
 */
function readGateSetup(
	params: Pick<GateRunParams, 'cwd' | 'argv' | 'checkStore' | 'checkStoreIgnored'> & {
		mode: GateMode
	},
): (GateSetup & { leftToCiLines: string[] }) | { refused: CommandResult } {
	const { cwd, mode } = params
	const hold = readHandoverHold(cwd)
	if ('refusal' in hold)
		return { refused: resultOf({ exitCode: 1, lines: [`gate: ${hold.refusal}`] }) }
	// a node_modules that does not install the lock being checked: no step runs, nothing is recorded
	const installRefusal =
		readHeadOrNone(cwd) === undefined
			? undefined
			: checkInstallMatchesTree({ root: cwd, tree: computeStateTree(cwd) })
	if (installRefusal !== undefined)
		return { refused: resultOf({ exitCode: 1, lines: [`gate: ${installRefusal}`] }) }
	const source = readStepSource(cwd)
	if ('refusal' in source) {
		const line = GATE_CONFIG_REFUSAL.replace('{message}', () => source.refusal)
		return { refused: resultOf({ exitCode: 2, lines: [line] }) }
	}
	const checkJob = readCiCheckJob({ root: cwd })
	const resolved = resolveStepsOf({
		source: { packageJson: source.packageJson, checkJob },
		mode,
	})
	if ('refusal' in resolved)
		return { refused: resultOf({ exitCode: 2, lines: [resolved.refusal] }) }
	// without a step reading the base `--base` reads the tdd step only, which runs every time: no part of what the
	// steps check
	const scope = needsBase(resolved.steps)
		? resolveScopeOf({ cwd, mode, ref: getArg(params.argv, 'base') })
		: undefined
	if (scope && 'refusal' in scope) {
		const line = GATE_BASE_REFUSAL_LINE.replace('{refusal}', () => scope.refusal)
		return { refused: resultOf({ exitCode: 2, lines: [line] }) }
	}
	const gateBase = scope?.base
	const based = applyGateBase({
		steps: resolved.steps,
		base: gateBase?.commit,
		emptyTree: readEmptyTree(cwd),
	})
	const { steps } = based
	return {
		underHandover:
			'folder' in hold
				? [
						// the folder's own lots file and the folder as --out: the command works from any place in the repository
						GATE_UNDER_HANDOVER.replace('{folder}', () => hold.folder)
							.replace('{lots}', () => shellQuote(join(hold.folder, HANDOVER_FILES.lots)))
							.replace('{out}', () => ` --out ${shellWord(hold.folder)}`),
					]
				: [],
		source,
		steps,
		...(gateBase && { gateBase }),
		...(params.checkStore && { checkStore: params.checkStore }),
		// the list as resolved: a reader resolving the same files hashes the same, whatever the base left to CI
		commandHash: gateCommandHash({ root: cwd, steps: resolved.steps, gateBase: gateBase?.commit }),
		noticeLines: [
			...(params.checkStoreIgnored ? [params.checkStoreIgnored] : []),
			...(scope?.lines ?? []),
			...(mode === 'release'
				? notCoveringLines({ packageJson: source.packageJson, checkJob })
				: []),
		],
		leftToCiLines: [...checkJob.lines, ...based.lines],
	}
}

/** A step's line and the lines under it, shown live: under its running line when it has one. */
function showStepLive(params: { view: GateView; result: StepResult; running?: RunningStep }): void {
	const lines = renderStepLines(params.result).map((line) => textOf([line]))
	if (params.running) params.running.finish(...lines)
	else for (const line of lines) params.view.live?.writeLine(line)
}

/**
 * The worktree's own steps, run every time: the hygiene (`--fast` only), then the tdd step unless it failed, then -
 * `--fast` and `--full`, after a passing tdd step - the generators of the list's steps (`runStepGenerators`), before
 * any key is read: their `generated:` line, or the failed generator as a failed step; the trees around them are given
 * to the run's recorder, and a failed generator answers the tree after them when they changed it (`failedTree`).
 */
async function runWorktreeSteps(params: {
	cwd: string
	argv: string[]
	mode: GateMode
	/** The run's setup: its package.json for the tdd step, its steps' generators, how it measures the lot. */
	setup: LotSetup
	recorder: StepHandle
	view: GateView
}): Promise<GatePhase & { generatedLine?: string; failedTree?: string }> {
	const { cwd, argv, mode, recorder, view } = params
	const tddBase = sharedTddBaseOf({ cwd, gateBase: params.setup.gateBase })
	const phase: GatePhase = { results: [], durations: new Map(), shown: new Set() }
	if (mode === 'fast') {
		const finishHygiene = recorder.startPart({ name: HYGIENE_STEP_NAME, heavy: false })
		const hygiene = hygieneStep({ cwd, declared: declaredPaths(argv) })
		phase.durations.set(hygiene, finishHygiene())
		phase.results.push(hygiene)
		if (view.progress) {
			showStepLive({ view, result: hygiene })
			phase.shown.add(hygiene)
		}
	}
	if (phase.results.some((result) => result.status === 'failed')) {
		phase.results.push(notRun(TDD_STEP))
		return phase
	}
	const running = view.progress?.start({
		name: TDD_STEP.name,
		detail: 'the receipts of the change',
	})
	const finishTdd = recorder.startPart({ name: TDD_STEP.name, heavy: false })
	const tdd = await runTddStep({
		cwd,
		packageJson: params.setup.source.packageJson,
		ref: getArg(argv, 'base'),
		measureLot: mode !== 'fast',
		...(tddBase && { base: tddBase }),
		...(params.setup.lot && { lot: params.setup.lot }),
	})
	phase.durations.set(tdd, finishTdd())
	phase.results.push(tdd)
	if (running) {
		showStepLive({ view, result: tdd, running })
		phase.shown.add(tdd)
	}
	if (tdd.status === 'failed' || mode === 'release') return phase
	const generated = await runStepGenerators({
		root: cwd,
		steps: params.setup.steps,
		packageJson: params.setup.source.packageJson,
	})
	recorder.keepGenerated(generated?.generated)
	if (generated?.failed) {
		phase.results.push(generated.failed)
		if (view.progress) showStepLive({ view, result: generated.failed })
		if (view.progress) phase.shown.add(generated.failed)
		return { ...phase, failedTree: generated.generated?.after }
	}
	const generatedLine = generated && renderGeneratedLine(generated.runs)
	if (generatedLine && view.progress) view.live?.writeLine(textOf([generatedLine]))
	return { ...phase, ...(generatedLine && { generatedLine }) }
}

/** `generated: <files>` naming every path the generators changed, or `generated: nothing changed`. */
function renderGeneratedLine(runs: readonly GeneratorChange[]): string {
	const files = [...new Set(runs.flatMap((run) => run.changed))].sort()
	return files.length === 0
		? GENERATED_NOTHING_LINE
		: GENERATED_LINE.replace('{files}', () => files.join(GENERATED_PATH_SEPARATOR))
}

/**
 * HEAD, the key of the state the steps start on, and the green record of the same mode and key that answers them
 * (none under `--no-reuse`). A repository with no commit yet reuses and keeps none (its tdd step refuses first today;
 * the guard holds should that step ever pass without a commit); a failed worktree step keys nothing.
 */
function findReuse(params: {
	cwd: string
	argv: string[]
	mode: GateMode
	setup: LotSetup
	failed: boolean
	/** The lot's open ledger entries (a fast run): no record answers while a step would run owed files. */
	owed?: OwedLedger
}): GateReuse {
	const { cwd } = params
	const head = readHeadOrNone(cwd)
	// a record is stored only when the steps leave this state the same
	const keyBefore =
		head === undefined || params.failed
			? undefined
			: computeCheckKey({ root: cwd, commandHash: params.setup.commandHash })
	const found =
		keyBefore && !hasFlag(params.argv, 'no-reuse') && !runsOwedFiles(params)
			? findReusableRecord({
					root: cwd,
					mode: params.mode,
					key: keyBefore,
					...(params.setup.checkStore && { checkStore: params.setup.checkStore }),
				})
			: undefined
	const answering =
		found && holdsRebasedSteps({ cwd, record: found, setup: params.setup }) ? found : undefined
	return {
		head,
		...(keyBefore && { keyBefore }),
		...(answering && keyBefore && { reused: { record: answering, key: keyBefore } }),
	}
}

/** The view of a run: with a live output, its step progress; else none. */
function viewOf(params: { live: LiveOutput | undefined }): GateView {
	const { live } = params
	if (!live) return {}
	return { live, progress: createStepProgress({ live, clock: createSystemClock() }) }
}

/** The lot's owed entries (a fast run only) and the record that may answer the run, which they bar while a step would run them. */
function findOwedAndReuse(params: {
	cwd: string
	argv: string[]
	mode: GateMode
	setup: LotSetup
	failed: boolean
}): { owed: OwedLedger | undefined; reuse: GateReuse } {
	const owed = params.mode === 'fast' ? readOwed({ cwd: params.cwd }) : undefined
	return { owed, reuse: findReuse({ ...params, owed }) }
}

/**
 * The open entries of the lot's ledger (read once, after the run's start refresh) and whether HEAD holds a file (one
 * listing of HEAD's files); undefined outside a lot, without an open entry or when HEAD lists nothing.
 */
function readOwed(params: { cwd: string }): OwedLedger | undefined {
	const found = testsRecordFolderOf({ cwd: params.cwd })
	if (found === undefined || !('folder' in found)) return undefined
	const failures = readTestsRecord({ folder: found.folder })?.gate?.failures ?? []
	if (failures.length === 0) return undefined
	const listing = tryReadGit({
		root: params.cwd,
		args: [...HEAD_FILES_NUL_ARGUMENTS],
	})
	if (listing === undefined) return undefined
	const files = new Set(listing.split('\0'))
	return { failures, hasFile: (file) => files.has(file) }
}

/** Some changed-only test step of the list would run owed files, so no record of an earlier run answers. */
function runsOwedFiles(params: { setup: GateSetup; owed?: OwedLedger }): boolean {
	const { setup, owed } = params
	if (owed === undefined) return false
	const plans = owedPlansOf({ steps: setup.steps, packageJson: setup.source.packageJson, owed })
	return [...plans.values()].some((plan) => plan.run !== undefined && plan.files.length > 0)
}

/** The steps of the list: not run after a failed worktree step, answered by the record found, else run. */
async function runListSteps(params: {
	cwd: string
	mode: GateMode
	setup: LotSetup
	recorder: StepHandle
	view: GateView
	reuse: GateReuse
	failed: boolean
	/** The lot's open ledger entries (a fast run): handed to the steps that run owed files. */
	owed?: OwedLedger
	/** Told each step's judged result (its serial rerun included) the moment it ends. */
	onResult: (result: StepResult) => void
}): Promise<GatePhase> {
	const { setup, view, recorder } = params
	const phase: GatePhase = { results: [], durations: new Map(), shown: new Set() }
	if (params.failed) return { ...phase, results: setup.steps.map(notRun) }
	const { reused, keyBefore } = params.reuse
	if (reused) {
		if (view.progress)
			view.live?.writeLine(
				renderReuseLine({ command: `gate --${params.mode}`, record: reused.record }),
			)
		const answered = reusedResults({
			record: reused.record,
			steps: setup.steps,
			leftOut: [TDD_STEP.name],
		})
		for (const result of answered) {
			phase.results.push(result)
			if (view.progress) {
				showStepLive({ view, result })
				phase.shown.add(result)
			}
		}
		return phase
	}
	const results = await runGateSteps({
		root: params.cwd,
		steps: setup.steps,
		packageJson: setup.source.packageJson,
		// the tree the key holds: the one the scoped steps select on
		...(setup.gateBase &&
			keyBefore && { scope: { base: setup.gateBase.commit, tree: keyBefore.tree } }),
		// a default step without its npm script fails a full or release run; a fast one says it and goes on
		failDefaultUnwired: params.mode !== 'fast',
		...(params.owed && { owed: params.owed }),
		...(setup.changedRuns && { changedRuns: setup.changedRuns }),
		// always: the run's events time each part, progress shown or not (D8)
		announce: function announce(step) {
			const finishPart = recorder.startPart({ name: step.name, heavy: step.heavy === true })
			const running = view.progress?.start({ name: step.name, detail: step.run })
			return function finished(result) {
				params.onResult(result)
				phase.durations.set(result, finishPart())
				if (running) {
					showStepLive({ view, result, running })
					phase.shown.add(result)
				}
			}
		},
	})
	return { ...phase, results }
}

/**
 * The skip line of each derived step the package has no script for (no step of the record): `--full`, and
 * `--release` without its own list. Only a package.json has npm scripts to derive from: a repository without one
 * says nothing of them.
 */
function absentDerivedLines(params: { setup: GateSetup; mode: GateMode }): string[] {
	const { source, steps } = params.setup
	const { mode } = params
	const derives =
		source.origin === 'package.json' &&
		(mode === 'full' ||
			(mode === 'release' && source.packageJson.dialecte?.gate?.release === undefined))
	return derives ? renderAbsentDerivedLines({ packageJson: source.packageJson, steps }) : []
}

/**
 * The run's end event (D12), after its record: its exit, each part's time (the list's parts reused when a record
 * answered them), the key of the record it stored (none when it stored nothing) and whether it ran under `--no-reuse`.
 */
function endGateEvents(params: {
	recorder: StepHandle
	argv: string[]
	worktree: GatePhase
	checked: GatePhase
	reuse: GateReuse
	recorded: RecordedRun & { key?: CheckKey; treeMoved?: true }
}): void {
	const { worktree, checked, recorded } = params
	const results = [...worktree.results, ...checked.results]
	const parts = partsOf({
		results,
		durations: new Map([...worktree.durations, ...checked.durations]),
		reused: new Set(params.reuse.reused ? checked.results : []),
	})
	params.recorder.end({
		// a run that recorded nothing for a moved tree ends with that outcome, no exit, as a tdd run does
		...(recorded.treeMoved
			? { outcome: TREE_MOVED_OUTCOME }
			: { exit: results.some((result) => result.status === 'failed') ? 1 : 0 }),
		parts,
		reuse: reuseOf(parts),
		stateHash: recorded.stateHash,
		...(recorded.key && { key: recorded.key }),
		...(hasFlag(params.argv, 'no-reuse') && { noReuse: true }),
	})
}

/**
 * The run's record, for the card and the repository's store, with the key it was stored under (none when it stored
 * nothing: a reused run, a tree that moved while it ran, which writes no record and exits 1 with the tree-moved line)
 * and the lines saying why it was not kept: no HEAD to key it on. The record is drafted first, then numbered, written, stored
 * and folded into the lot's tests.json under one hold; a run whose record could not be put on record says why.
 */
function recordGateRun(params: {
	cwd: string
	mode: GateMode
	setup: LotSetup
	results: StepResult[]
	reuse: GateReuse
	sleptMs: number | undefined
	record: GateRecordPlace
	keeper: GateRunKeeper
}): RecordedRun & {
	key?: CheckKey
	notStored: string[]
	notOnRecord?: string
	treeMoved?: true
} {
	const { cwd, mode, setup, reuse, sleptMs } = params
	const { gateBase } = setup
	if (reuse.head === undefined)
		return {
			stored: false,
			stateHash: null,
			notStored: [GATE_NO_HEAD_LINE.replace('{command}', `gate --${mode}`)],
		}
	const keyAfter =
		reuse.reused?.key ?? computeCheckKey({ root: cwd, commandHash: setup.commandHash })
	const { drafted, movedLine, notStoredLine } = draftCheckedRun({
		root: cwd,
		mode,
		verb: `gate --${mode}`,
		results: params.results,
		keyBefore: reuse.keyBefore,
		keyAfter,
		...(reuse.reused && { reused: reuse.reused.record }),
		...(gateBase && { base: gateBase }),
		...(sleptMs !== undefined && { sleptMs }),
		stepHashes: new Map(
			setup.steps.map((step) => [
				step.name,
				hashGateStep({ root: cwd, step: ranStepOf({ step, setup }), gateBase: gateBase?.commit }),
			]),
		),
	})
	const put = putOnRecord({ place: params.record, drafted, keeper: params.keeper })
	const stored = put.written !== undefined && (drafted?.stored ?? false)
	return {
		stored,
		stateHash: put.written?.stateHash ?? null,
		...(stored && { key: keyAfter }),
		...(movedLine !== undefined && { treeMoved: true as const }),
		notStored: [
			...(put.testsWarning === undefined ? [] : [put.testsWarning]),
			...(notStoredLine === undefined ? [] : [notStoredLine]),
		],
		...((put.notOnRecord ?? movedLine) !== undefined && {
			notOnRecord: put.notOnRecord ?? movedLine,
		}),
	}
}

/**
 * Under one hold, in this order: the worktree's current records folded into the lot's tests.json (in a lot's own
 * worktree); when that fold cannot be written, this run's record is not written (the earlier record stays for the next
 * fold) and the run is not on record; else the record numbered, written and stored, then folded again. A refused hold
 * writes nothing: the run is not on record. A run with no record and no lot holds nothing. A run on record and folded
 * ends what it answers of the lot's gate runs (`keeper`).
 */
function putOnRecord(params: {
	place: GateRecordPlace
	drafted: DraftedGateRecord | undefined
	keeper: GateRunKeeper
}): {
	written?: GateRecord
	testsWarning?: string
	notOnRecord?: string
} {
	const { drafted } = params
	const { store, paths, lot } = params.place
	const folder = lot !== undefined && 'folder' in lot ? lot.folder : undefined
	if (drafted === undefined && folder === undefined) return {}
	const hold = withGateSequence({
		store,
		run: (held) => {
			const earlier = folder === undefined ? undefined : refreshGatePart({ held, folder, paths })
			if (earlier !== undefined) return { notOnRecord: notOnRecordLine(earlier) }
			const written = drafted && writeGateRecord({ held, paths, ...drafted })
			const testsWarning =
				folder === undefined || written === undefined
					? undefined
					: (refreshGatePart({ held, folder, paths }) ??
						params.keeper.endUnder({ held, record: written }))
			return {
				...(written !== undefined && { written }),
				...(testsWarning !== undefined && { testsWarning }),
			}
		},
	})
	return 'ran' in hold ? hold.ran : { notOnRecord: notOnRecordLine(hold.refused) }
}

/**
 * What the run says: its JSON, or its lines - the hold, the notices, each step not shown live yet with the reuse line
 * after the tdd step, the skip lines, why it was not stored, the verdict - then the failed step's own last lines.
 */
function renderGateResult(params: {
	mode: GateMode
	json: boolean
	live: LiveOutput | undefined
	setup: GateSetup
	results: StepResult[]
	shown: ReadonlySet<StepResult>
	/** The generators' line, said after the tdd step's. */
	generatedLine?: string
	absentLines: string[]
	notStored: string[]
	stored: boolean
	/** The run is not on record: the line saying why (`GATE_SEQUENCE_NOT_ON_RECORD`); it then exits 1. */
	notOnRecord?: string
	reused: GateRecord | undefined
	forecast?: GateForecast
}): CommandResult {
	const { mode, results, reused, forecast } = params
	const failed = results.find((result) => result.status === 'failed')
	const exitCode = failed || params.notOnRecord !== undefined ? 1 : 0
	const warnings = [
		...params.notStored,
		...(params.notOnRecord === undefined ? [] : [params.notOnRecord]),
	]
	if (params.json)
		return {
			exitCode,
			output: jsonOf(
				{
					mode,
					ok: exitCode === 0,
					...(reused && { reused: true }),
					stored: params.stored,
					steps: results,
					...(warnings.length > 0 && { warnings }),
					...(forecast && { forecast: { verdict: forecast.verdict, lines: forecast.lines } }),
				},
				2,
			),
		}
	const tty = params.live?.tty
	const reuseLine = reused && renderReuseLine({ command: `gate --${mode}`, record: reused })
	const own = textOf([
		...params.setup.underHandover,
		...(tty ? [] : params.setup.noticeLines),
		// on a terminal a step's line is on the screen already: the summary does not repeat it
		...results
			.filter((result) => !(tty && params.shown.has(result)))
			.flatMap((result) => [
				...renderStepLines(result),
				// the generators ran after the tdd step, before the key: their line comes first
				...(params.generatedLine && !tty && result.step.name === TDD_STEP.name
					? [params.generatedLine]
					: []),
				// the steps after the tdd step are the record's: said once, before them
				...(reuseLine && result.step.name === TDD_STEP.name ? [reuseLine] : []),
			]),
		...(tty ? [] : params.absentLines),
		// the forecast is the run's last step: said after the steps, before the notes and the verdict
		...(forecast?.text ?? []),
		...warnings,
		failed
			? `gate --${mode}: failed at ${failed.step.name}`
			: reused
				? GATE_REUSED_VERDICT.replace('{mode}', mode)
				: `gate --${mode}: green`,
		...(failed?.tail ? [GATE_FAILED_TAIL_LINE.replace('{step}', failed.step.name)] : []),
	])
	return {
		exitCode,
		// the failed step's last lines are its own output, relayed line by line
		output: failed?.tail ? joinedOf([own, relayedTextOf(childLinesOf(failed.tail))]) : own,
	}
}

/** The steps of `mode`, or the refusal of a config the cli cannot run (`GateConfigError`). */
function resolveStepsOf(params: {
	source: GateSource
	mode: GateMode
}): { steps: GateStep[] } | Refusal {
	try {
		return { steps: resolveGateSteps(params) }
	} catch (error) {
		if (error instanceof GateConfigError)
			return { refusal: GATE_CONFIG_REFUSAL.replace('{message}', () => error.message) }
		throw error
	}
}

/**
 * The gate base of a run whose list holds a step reading the base: `--release` the empty tree (everything changed, the
 * `--base` ref left to the tdd step); else `resolveGateBase` once, without a hand-over base (that is `--hook`'s),
 * with the line its note or a `--base` ref adds; a ref naming no commit answers its refusal.
 */
function resolveScopeOf(params: {
	cwd: string
	mode: GateMode
	ref: string | undefined
}): GateRunBase | Refusal {
	if (params.mode === 'release')
		return { base: { commit: readEmptyTree(params.cwd), source: 'release' }, lines: [] }
	const resolved = resolveGateBase({ root: params.cwd, ref: params.ref })
	if ('refusal' in resolved) return resolved
	return {
		base: { commit: resolved.commit, source: resolved.source },
		lines: [
			...(resolved.note ? [resolved.note] : []),
			...(resolved.source === 'flag' ? [GATE_BASE_FLAG_LINE] : []),
		],
	}
}

/**
 * How a `--fast` run measures the lot (`fastLotBaseOf`): its lot base, and - when it has one - the changed-only steps
 * rebased onto it or marked as not; nothing for other modes, outside a lot, and with the lot base at HEAD.
 */
function lotMeasureOf(params: {
	cwd: string
	argv: string[]
	mode: GateMode
	setup: GateSetup
}): FastLotMeasure {
	const { setup } = params
	if (params.mode !== 'fast') return {}
	const { packageJson } = setup.source
	const lot = fastLotBaseOf({
		cwd: params.cwd,
		packageJson,
		gateBase: sharedTddBaseOf({ cwd: params.cwd, gateBase: setup.gateBase }),
		ref: getArg(params.argv, 'base'),
	})
	if (lot === undefined) return {}
	if ('failure' in lot) return { lot }
	const changedRuns = changedFromRunsOf({
		steps: setup.steps,
		packageJson,
		commit: lot.lotBase.commit,
	})
	return { lot, changedRuns }
}

/** The step as the run ran it: rebased onto the lot base when the run measures the lot and its command allows it. */
function ranStepOf(params: { step: GateStep; setup: LotSetup }): GateStep {
	return rebasedStepOf({ step: params.step, changedRuns: params.setup.changedRuns })
}

/**
 * Whether a record found for a lot-measured run ran its changed-only steps as this run does: each under the hash of
 * the command as rebased now and, for a test step, measuring the uncommitted work only exactly when this run does
 * (a record of an older cli, or of a run outside the lot, answers none). Any record answers a run not measuring a lot.
 */
function holdsRebasedSteps(params: { cwd: string; record: GateRecord; setup: LotSetup }): boolean {
	const { setup, record } = params
	const { changedRuns } = setup
	if (changedRuns === undefined) return true
	return setup.steps
		.filter((step) => step.changedOnly === true)
		.every(function sameRun(step) {
			const recorded = record.steps.find((candidate) => candidate.name === step.name)
			const changed = changedRuns.get(step)
			const unrebased = changed !== undefined && 'note' in changed
			return (
				recorded?.stepHash ===
					hashGateStep({
						root: params.cwd,
						step: ranStepOf({ step, setup }),
						gateBase: setup.gateBase?.commit,
					}) &&
				(recorded.testStep !== true || (recorded.selects === 'uncommitted') === unrebased)
			)
		})
}

/**
 * The gate's base handed to the tdd step: only one taken from the base branch (the merge-base of HEAD with it, the lot
 * base of a lot cut from the base) in a worktree whose lot is not stacked (a stacked lot's base is its parent's fork
 * point); undefined otherwise, and the tdd step resolves its own.
 *
 * @intent hand the gate's base to its tdd step when it is the lot base
 * @internal
 */
export function sharedTddBaseOf(params: {
	cwd: string
	gateBase: UsedGateBase | undefined
}): TddBase | undefined {
	const { gateBase } = params
	if (gateBase?.source !== 'base-branch' || isStackedLotWorktree({ root: params.cwd }))
		return undefined
	return { commit: gateBase.commit, kind: 'gate', source: TDD_BASE_SOURCES.gateBase }
}

/** The line of a declared release list that does not cover `full`, naming the full steps it misses; none when it covers. */
function notCoveringLines(source: GateSource): string[] {
	const missing = listUncoveredFullSteps({ source })
	return missing.length
		? [RELEASE_NOT_COVERING_LINE.replace('{steps}', missing.map((step) => step.name).join(', '))]
		: []
}

/** The worktree's hygiene as the first step of `--fast`. */
function hygieneStep(params: { cwd: string; declared: string[] }): StepResult {
	const report = checkHygiene({ root: params.cwd, declared: params.declared })
	const step: GateStep = { name: HYGIENE_STEP_NAME, run: '' }
	const note = [...report.notes, ...report.warnings.map((warning) => `warning: ${warning}`)].join(
		'; ',
	)
	if (report.failures.length)
		return {
			step,
			status: 'failed',
			counts: {},
			restored: [],
			reason: report.failures.join('; '),
			tail: ['look (read-only):', ...report.look.map((command) => `  ${command}`)].join('\n'),
			...(note && { note }),
		}
	return { step, status: 'passed', counts: {}, restored: [], ...(note && { note }) }
}

/** Every `--declare <path>` of the command line. */
function declaredPaths(argv: readonly string[]): string[] {
	return argv.flatMap((argument, index) =>
		argument === '--declare' && argv[index + 1] ? [argv[index + 1]] : [],
	)
}

function notRun(step: GateStep): StepResult {
	return { step, status: 'not-run', counts: {}, restored: [] }
}
