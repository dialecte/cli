/**
 * Runs the gate's steps in order, each through the shell from the package root with its output
 * unfiltered, and decides on the exit code AND the counts it printed: a step exiting non-zero fails
 * whatever it says, a test step that counts no test fails, a failed test in the counts fails. The first
 * failure stops the gate. A step that runs only the tests a change affects passes, with a note, when
 * its runner finds none (a doc-only change). Generated docs a step rewrites are restored byte for byte, whatever its result.
 * Each step runs through `runChild`: stdin closed, and stopped as stalled when it prints nothing and its
 * processes gain no CPU for `stallAfter`, its process tree in the tail.
 *
 * A vitest test step that fails (not one that stalled, nor one already run one file at a time) is rerun once with
 * `--no-file-parallelism`, on the failing files its output names (the whole step when it names none): passing there,
 * the step passes flagged flaky in parallel; failing there, it fails as a real failure with the rerun's tail.
 *
 * A scoped step gets the run's base and tree, the changed file the cli wrote for them and a selection path of its
 * own (`DIALECTE_GATE_*`), and is judged on the selection it writes there (`selection.ts`); no other step gets
 * those variables, and no step gets the hand-over's.
 *
 * A step whose command starts with the word `dialecte` runs as the cli running the gate (`ownCliCommand`), never as
 * the one a package installed; its line and record note that cli's version. A step starting with `node src/cli.ts`
 * in the cli's own package runs as that cli too, with no version note, as does an `npm run <script>` step there
 * (optionally `-- <args>`, appended) whose script is one such command with no pre or post script; a script that runs
 * another npm script runs as written, its line noting that. A step mirrored from the repository's CI
 * check job that runs the installed cli (`npx --no-install dialecte`) runs the repository's `node_modules/.bin/dialecte`,
 * as CI does, failing as a step when it is absent; its line and record note the installed version.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { CHANGE_BASE_VARIABLES } from '../change-base.constants.ts'
import { CLI_INVOCATIONS } from '../ci/ci-template.constants.ts'
import { runsInstalledCli } from '../ci/local-check-steps.ts'
import {
	RULES_STEP_PATTERN,
	TYPE_BENCH_STEP_PATTERN,
} from '../gate-records/gate-records.constants.ts'
import { computeStateTree } from '../gate-records/state-hash.ts'
import { GIT_READ_ENVIRONMENT } from '../git.constants.ts'
import { readGit, readGitBytes, readHeadOrNone } from '../git.ts'
import { ownCliCommand } from '../own-cli-command.ts'
import { versionOfText } from '../package-json.ts'
import { runChild } from '../progress/run-child.ts'
import { stallReason } from '../progress/stall-reason.ts'
import { tailOf } from '../progress/tail-of.ts'
import { readCliVersion } from '../read-cli-version.ts'
import { shellQuote } from '../shell-quote.ts'
import { CLI_PACKAGE } from '../skills/cli-invocations.constants.ts'
import { rebasedStepOf } from './changed-from.ts'
import { NPM_RUN_PATTERN as BODY_NPM_RUN_PATTERN } from './gate-base.constants.ts'
import {
	ARGUMENT_SEPARATOR_PATTERN,
	FAILED_OUTPUT_TAIL_LINES,
	FLAKY_NOTE,
	GATE_SKIP_LABEL,
	INSTALLED_CLI_BIN_PATH,
	INSTALLED_CLI_MANIFEST_PATH,
	INSTALLED_CLI_MISSING_REASON,
	INSTALLED_STEP_NOTE,
	NESTED_NPM_NOTE,
	NO_AFFECTED_TEST_NOTE,
	NO_AFFECTED_TEST_PATTERN,
	NO_TEST_RAN_REASON,
	NPM_RUN_PATTERN,
	NPM_SCRIPT_STEP_PATTERN,
	REAL_FAILURE_PREFIX,
	SELF_COMMAND_UNRESOLVED_REASON,
	SELF_STEP_NOTE,
	SELF_STEP_PATTERN,
	SERIAL_FLAG,
	SERIAL_RUN_PATTERN,
	SHELL_CONTROL_PATTERN,
	UNKNOWN_INSTALLED_VERSION,
	UNWIRED_NOT_RUN_REASON,
	VITEST_ERROR_PATTERN,
} from './gate-config.constants.ts'
import { holdsScopedStep, npmScriptOf } from './gate-config.ts'
import { changedOnlyOwedRun, owedPlansOf } from './owed-keys.ts'
import {
	GATE_SCOPE_VARIABLES,
	HANDOVER_VARIABLES,
	NO_GATE_SCOPE_REASON,
	RELEASE_BASE_VARIABLE,
} from './selection.constants.ts'
import {
	createScopeRun,
	judgeSelection,
	nothingSelectedNote,
	removeScopeRun,
	rerunIdsMismatch,
} from './selection.ts'
import { readStepCounts } from './step-counts.ts'
import {
	isFileNarrowed,
	isNameNarrowed,
	isVitestTestStep,
	testProjectsOf,
} from './step-projects.ts'
import { findUnwiredSteps } from './unwired-steps.ts'
import {
	failingCasesOf,
	failingFilesOf,
	failingKeysOf,
	ranKeysOf,
	sortedUnique,
} from './vitest-output.ts'

import type { PackageJson } from '../package-json.types.ts'
import type { Clock } from '../progress/clock.types.ts'
import type { Watchdog } from '../progress/run-child.types.ts'
import type { ChangedRun } from './changed-from.types.ts'
import type {
	GateStep,
	GeneratorChange,
	GeneratorRuns,
	NpmScriptStep,
} from './gate-config.types.ts'
import type {
	GateScope,
	ScopeRun,
	StepAnnouncer,
	StepCounts,
	StepResult,
	StepRun,
	StepShellCommand,
	TestSelects,
} from './gate.types.ts'
import type { OwedLedger, OwedPlan } from './owed-keys.types.ts'

/**
 * The results of `steps`, run in order as the module says. Every step is judged for its wiring first
 * (`findUnwiredSteps`): a failed one (a declared step without its npm script, or a default one when
 * `failDefaultUnwired`) runs no step at all, each other step `not-run` with `UNWIRED_NOT_RUN_REASON`; a skipped
 * one (opted out, or a default step without its script otherwise) keeps its result and the others run.
 */
export async function runGateSteps(params: {
	root: string
	steps: readonly GateStep[]
	packageJson: PackageJson
	/** Default: the system clock. */
	clock?: Clock
	/** Default: stalled after 10 min, sampled every 5 s, with the machine's tools. */
	watchdog?: Watchdog
	/** Told when a step starts and with its result (a start line or a spinner); default: nothing shown. */
	announce?: StepAnnouncer
	/** The run's base and tree, resolved once by the caller: what a scoped step selects against. */
	scope?: GateScope
	/** An unwired default step fails the run (full, release, contrib) instead of being skipped (fast, hook). */
	failDefaultUnwired?: boolean
	/** The words that run the cli itself for a self step; default: `ownCliCommand`. A throw fails that step, never the gate. */
	resolveOwnCommand?: () => string[]
	/** The release base a rehearsal handed the hook (a checked full commit id): its rules step alone gets it. */
	releaseBase?: string
	/** The base the change is measured from (a commit): its type-bench step alone gets it, as `DIALECTE_CHANGE_BASE`. */
	changeBase?: string
	/** The open ledger entries of a fast run in a lot, and whether HEAD holds a file: what a changed-only test step runs once more. */
	owed?: OwedLedger
	/** The changed-only steps of a fast run in a lot, rebased onto the lot base or marked as not rebased. */
	changedRuns?: ReadonlyMap<GateStep, ChangedRun>
}): Promise<StepResult[]> {
	const { root, scope } = params
	// every step judged for its wiring before the first runs: a failed one runs nothing, so every wiring is fixed at once
	const unwired = findUnwiredSteps({
		steps: params.steps,
		packageJson: params.packageJson,
		failDefault: params.failDefaultUnwired === true,
		skipLabel: GATE_SKIP_LABEL,
	})
	if ([...unwired.values()].some((result) => result.status === 'failed'))
		return params.steps.map(function unwiredOrNotRun(step): StepResult {
			return (
				unwired.get(step) ?? {
					step,
					status: 'not-run',
					counts: {},
					restored: [],
					reason: UNWIRED_NOT_RUN_REASON,
				}
			)
		})
	// one changed file per run, written only when a step is scoped; removed whatever happens
	const scopeRun =
		scope !== undefined && holdsScopedStep(params.steps)
			? createScopeRun({ root, scope })
			: undefined
	try {
		return await runEachStep({ ...params, scopeRun, unwired })
	} finally {
		if (scopeRun) removeScopeRun(scopeRun)
	}
}

/**
 * The steps in order, the first failure stopping the rest (`runGateSteps`); a step `unwired` holds (skipped: opted
 * out, or a default step without its script in a run that does not fail it) takes that result, never announced.
 */
async function runEachStep(params: {
	root: string
	steps: readonly GateStep[]
	packageJson: PackageJson
	clock?: Clock
	watchdog?: Watchdog
	announce?: StepAnnouncer
	scopeRun: ScopeRun | undefined
	unwired: ReadonlyMap<GateStep, StepResult>
	resolveOwnCommand?: () => string[]
	releaseBase?: string
	changeBase?: string
	owed?: OwedLedger
	changedRuns?: ReadonlyMap<GateStep, ChangedRun>
}): Promise<StepResult[]> {
	const { root, packageJson } = params
	const plans = params.owed
		? owedPlansOf({ steps: params.steps, packageJson, owed: params.owed })
		: new Map<GateStep, OwedPlan>()
	const results: StepResult[] = []
	for (const step of params.steps) {
		if (results.some((result) => result.status === 'failed')) {
			results.push({ step, status: 'not-run', counts: {}, restored: [] })
			continue
		}
		const judged = params.unwired.get(step)
		if (judged) {
			results.push(judged)
			continue
		}
		const finished = params.announce?.(step)
		const run = {
			root,
			packageJson,
			generatedDocs: packageJson.dialecte?.generatedDocs ?? [],
			clock: params.clock,
			watchdog: params.watchdog,
			scopeRun: params.scopeRun,
			resolveOwnCommand: params.resolveOwnCommand,
			releaseBase: params.releaseBase,
			changeBase: params.changeBase,
		}
		// a changed-only step rebased onto the lot base runs as `ran` (its first run and its rerun), kept as configured
		const changed = params.changedRuns?.get(step)
		const ran = rebasedStepOf({ step, changedRuns: params.changedRuns })
		const first = await runStep({ ...run, step: ran })
		// a first run whose selection failed its checks: no rerun can mend it, whatever its exit code
		const result =
			first.result.status === 'failed' &&
			!first.stalled &&
			first.selectionProblem === undefined &&
			isRerunnable({ step: ran, packageJson, first }) &&
			!isAlreadySerial({ step: ran, packageJson })
				? await rerunSerially({ ...run, step: ran, first })
				: withRunFacts({ result: first.result, packageJson, runs: [first] })
		const plan = plans.get(step)
		const owedResult = plan ? await withOwedPass({ ...run, step, result, plan }) : result
		const noted = withNestedNpmNote({
			result: withCliNote({
				result: withChangedRun({ result: { ...owedResult, step }, changed }),
				root,
			}),
			packageJson,
		})
		results.push(noted)
		finished?.(noted)
	}
	return results
}

/**
 * `result` of a changed-only step the gate could not rebase onto the lot base: its note joined, and a test step marked
 * as selecting the uncommitted work only (its run opens or clears failures, never the part's summary). As it was for
 * a rebased step or none.
 */
function withChangedRun(params: {
	result: StepResult
	changed: ChangedRun | undefined
}): StepResult {
	const { result, changed } = params
	if (changed === undefined || !('note' in changed)) return result
	const noted = withNotes({ result, notes: [changed.note] })
	return result.testStep === true ? { ...noted, selects: 'uncommitted' } : noted
}

/**
 * `result` of a changed-only vitest test step, run once more on the files its plan owes when it passed: the owed
 * run is the step with its `--changed` word gone and the files appended, its result merged in by `withOwedRun`.
 * The plan's notes ride on the step whether or not it got an owed run.
 */
async function withOwedPass(params: {
	root: string
	step: GateStep
	packageJson: PackageJson
	generatedDocs: string[]
	clock?: Clock
	watchdog?: Watchdog
	scopeRun: ScopeRun | undefined
	resolveOwnCommand?: () => string[]
	result: StepResult
	plan: OwedPlan
}): Promise<StepResult> {
	const { step, packageJson, result, plan } = params
	const noted = withNotes({ result, notes: plan.notes })
	if (result.status !== 'passed' || plan.run === undefined || plan.files.length === 0) return noted
	const owedRun = await runStep({
		root: params.root,
		step: { ...step, run: changedOnlyOwedRun({ run: plan.run, files: plan.files }).run },
		packageJson,
		generatedDocs: params.generatedDocs,
		clock: params.clock,
		watchdog: params.watchdog,
		scopeRun: params.scopeRun,
		resolveOwnCommand: params.resolveOwnCommand,
	})
	return withOwedRun({ result: noted, owedRun, packageJson })
}

/**
 * `result` with `notes` joined to its note, as the other notes are; a flaky step keeps its note exactly (the card and
 * the records read it), the notes going to its details lines instead. As it was with none.
 */
function withNotes(params: { result: StepResult; notes: readonly string[] }): StepResult {
	const { result, notes } = params
	if (notes.length === 0) return result
	if (result.note === FLAKY_NOTE)
		return { ...result, details: [...(result.details ?? []), ...notes] }
	return { ...result, note: [result.note, ...notes].filter(Boolean).join('  ') }
}

/**
 * The passed `result` and the run on the owed files merged: the ran files of both (the owed run's first), the counts added, the owed run's
 * note kept; a failing owed run fails the step with that run's reason, tail and failing files, keys and cases. The
 * step keeps its name, command and hash.
 */
function withOwedRun(params: {
	result: StepResult
	owedRun: StepRun
	packageJson: PackageJson
}): StepResult {
	const { result, owedRun } = params
	const owed = withRunFacts({
		result: owedRun.result,
		packageJson: params.packageJson,
		runs: [owedRun],
	})
	const merged: StepResult = {
		...withNotes({ result, notes: owed.note ? [owed.note] : [] }),
		counts: addCounts({ first: result.counts, second: owed.counts }),
		restored: [...result.restored, ...owed.restored],
		// the owed run's files first, then the step's own
		ranFiles: [...new Set([...(owed.ranFiles ?? []), ...(result.ranFiles ?? [])])],
	}
	if (owed.status !== 'failed') return merged
	return {
		...merged,
		status: 'failed',
		exitCode: owed.exitCode,
		reason: owed.reason,
		tail: owed.tail,
		...(owed.failing && { failing: owed.failing }),
		...(owed.failingKeys && { failingKeys: owed.failingKeys }),
		...(owed.failingCases && { failingCases: owed.failingCases }),
	}
}

/** The counts of two runs added, each count only when a run gave it. */
function addCounts(params: { first: StepCounts; second: StepCounts }): StepCounts {
	const { first, second } = params
	const tests = addGroup({ first: first.tests, second: second.tests })
	const testFiles = addGroup({ first: first.testFiles, second: second.testFiles })
	return {
		...first,
		...(tests && { tests }),
		...(testFiles && { testFiles }),
		...(first.errors !== undefined || second.errors !== undefined
			? { errors: (first.errors ?? 0) + (second.errors ?? 0) }
			: {}),
		...(first.warnings !== undefined || second.warnings !== undefined
			? { warnings: (first.warnings ?? 0) + (second.warnings ?? 0) }
			: {}),
	}
}

/** Two count groups added key by key; the one that exists when only one does; undefined when neither does. */
function addGroup<Group extends Record<string, number>>(params: {
	first: Group | undefined
	second: Group | undefined
}): Group | undefined {
	const { first, second } = params
	if (!first || !second) return first ?? second
	return Object.fromEntries(
		Object.keys(first).map((key) => [key, (first[key] ?? 0) + (second[key] ?? 0)]),
	) as Group
}

/**
 * A failed step the gate reruns serially on its failing files: a step counting tests that runs vitest; or a scoped
 * step counting tests (the scoped contract hands its arguments to the runner, whatever runs the script) whose run
 * exited non-zero on a test failure - a failed test counted, a failing file named, or vitest's error markers - since
 * a serial rerun mends only that; a plain script error fails as itself.
 */
function isRerunnable(params: {
	step: GateStep
	packageJson: PackageJson
	first: StepRun
}): boolean {
	const { step, first } = params
	if (isVitestTestStep(params)) return true
	if (step.scoped !== true || step.counts !== 'tests' || first.result.exitCode === 0) return false
	return (
		(first.result.counts.tests?.failed ?? 0) > 0 ||
		failingFilesOf(first.output).length > 0 ||
		VITEST_ERROR_PATTERN.test(first.output)
	)
}

/**
 * `result` with what its runs name: on a failed or flaky step the files (those their whole output names and those a
 * scoped step's selection declares, sorted and unique), the test keys and the cases they fail, each only when there
 * are some; on a step configured to count tests that ran (passed or failed) the test-step mark, how its step chose
 * its tests, and the keys `ranRuns` ran (every run of the step: a flaky step's failures are its first run's, its ran
 * keys both runs').
 */
function withRunFacts(params: {
	result: StepResult
	packageJson: PackageJson
	runs: readonly StepRun[]
	ranRuns?: readonly StepRun[]
}): StepResult {
	const tested = withTestStep({
		result: params.result,
		packageJson: params.packageJson,
		runs: params.ranRuns ?? params.runs,
	})
	if (tested.status !== 'failed' && tested.note !== FLAKY_NOTE) return tested
	const failing = sortedUnique(
		params.runs.flatMap((run) => [...failingFilesOf(run.output), ...(run.declaredFailing ?? [])]),
	)
	const failingKeys = sortedUnique(params.runs.flatMap((run) => failingKeysOf(run.output)))
	const failingCases = sortedUnique(params.runs.flatMap((run) => failingCasesOf(run.output)))
	return {
		...tested,
		...(failing.length && { failing }),
		...(failingKeys.length && { failingKeys }),
		...(failingCases.length && { failingCases }),
	}
}

/** `result` marked as a test step that ran, with how it selects and the keys `runs` ran; as it was for any other step. */
function withTestStep(params: {
	result: StepResult
	packageJson: PackageJson
	runs: readonly StepRun[]
}): StepResult {
	const { result } = params
	if (result.step.counts !== 'tests') return result
	if (result.status !== 'passed' && result.status !== 'failed') return result
	const named = isNameNarrowed({ step: result.step, packageJson: params.packageJson })
	const selects = named ? 'named' : selectsOf(result.step)
	// a passed run that selects every test also says which projects its command selects
	const projects =
		result.status === 'passed' && selects === 'all'
			? testProjectsOf({ step: result.step, packageJson: params.packageJson })
			: undefined
	return {
		...result,
		testStep: true,
		selects,
		...(projects && { projects }),
		...(isFileNarrowed({ step: result.step, packageJson: params.packageJson }) && {
			skipsFiles: true as const,
		}),
		// a run narrowed by name loads files whose other cases it skips: none ran whole
		ranFiles: named ? [] : sortedUnique(params.runs.flatMap((run) => ranKeysOf(run.output))),
	}
}

/** How a configured test step chooses its tests. */
function selectsOf(step: GateStep): TestSelects {
	if (step.changedOnly === true) return 'changed'
	return step.scoped === true ? 'scoped' : 'all'
}

/** The step runs one file at a time already: its command, or the npm script it runs, turns file parallelism off. */
function isAlreadySerial(params: { step: GateStep; packageJson: PackageJson }): boolean {
	const { step } = params
	const script = NPM_RUN_PATTERN.exec(step.run)?.[1]
	return [step.run, script ? (params.packageJson.scripts?.[script] ?? '') : ''].some((command) =>
		SERIAL_RUN_PATTERN.test(command),
	)
}

/**
 * The step once more, one file at a time, on the files its first run failed; its result judged on both runs. A
 * scoped step's rerun gets the same base, tree and changed file and a new selection path; it passes only when its
 * own selection is valid and selects the first run's ids (as a set); the result keeps the first run's selection.
 */
async function rerunSerially(params: {
	root: string
	step: GateStep
	packageJson: PackageJson
	generatedDocs: string[]
	clock?: Clock
	watchdog?: Watchdog
	scopeRun: ScopeRun | undefined
	resolveOwnCommand?: () => string[]
	first: StepRun
}): Promise<StepResult> {
	const { step } = params
	const first = params.first.result
	const files = failingFilesOf(params.first.output)
	const words = [...files.map(shellQuote), SERIAL_FLAG].join(' ')
	// through npm the words go to the script, after the one `--`
	const separator =
		NPM_RUN_PATTERN.test(step.run) && !ARGUMENT_SEPARATOR_PATTERN.test(step.run) ? ' --' : ''
	const rerun = await runStep({
		root: params.root,
		step: { ...step, run: `${step.run}${separator} ${words}` },
		packageJson: params.packageJson,
		generatedDocs: params.generatedDocs,
		clock: params.clock,
		watchdog: params.watchdog,
		scopeRun: params.scopeRun,
		resolveOwnCommand: params.resolveOwnCommand,
	})
	const failing = failingFilesOf(rerun.output)
	// a rerun that ran no test proves nothing, even one a `--changed` step lets pass
	const passed = rerun.result.status === 'passed' && (rerun.result.counts.tests?.passed ?? 0) > 0
	const details = files.map((file) => `${failing.includes(file) ? 'failed' : 'flaky'}  ${file}`)
	const outcome = {
		files,
		failing,
		status: passed ? ('passed' as const) : ('failed' as const),
		exitCode: rerun.result.exitCode ?? 1,
		counts: rerun.result.counts,
	}
	const selectionFailure = step.scoped
		? rerunSelectionFailure({ first: params.first, rerun: rerun.result })
		: undefined
	const bothRuns = [params.first, rerun]
	if (passed && selectionFailure !== undefined)
		return withRunFacts({
			packageJson: params.packageJson,
			result: {
				...first,
				reason: selectionFailure,
				restored: [...first.restored, ...rerun.result.restored],
				rerun: outcome,
				...(details.length && { details }),
			},
			runs: bothRuns,
		})
	if (passed) {
		const { reason: _parallelReason, tail: _parallelTail, ...kept } = first
		// a flaky step keeps the files its first run failed
		return withRunFacts({
			packageJson: params.packageJson,
			result: {
				...kept,
				status: 'passed',
				note: FLAKY_NOTE,
				restored: [...first.restored, ...rerun.result.restored],
				rerun: outcome,
				...(details.length && { details }),
			},
			runs: [params.first],
			ranRuns: bothRuns,
		})
	}
	return withRunFacts({
		packageJson: params.packageJson,
		result: {
			...first,
			reason: `${REAL_FAILURE_PREFIX}${rerun.result.reason ?? NO_TEST_RAN_REASON}`,
			tail: rerun.result.tail,
			restored: [...first.restored, ...rerun.result.restored],
			rerun: outcome,
			...(details.length && { details }),
		},
		runs: bothRuns,
	})
}

/**
 * Why a passing serial rerun of a scoped step still fails on its selection: the first run's selection was refused,
 * or the rerun selected other ids; undefined when the rerun's ids are the first run's (in any order).
 */
function rerunSelectionFailure(params: { first: StepRun; rerun: StepResult }): string | undefined {
	const firstSelection = params.first.result.selection
	// no selection and no problem: the step had no scope to select against
	if (firstSelection === undefined) return params.first.selectionProblem ?? NO_GATE_SCOPE_REASON
	return rerunIdsMismatch({ first: firstSelection.ids, rerun: params.rerun.selection?.ids ?? [] })
}

/**
 * One run of a step. Every step loses the hand-over's variables and the gate's own (a stray value never reaches
 * it); a scoped step then gets the run's base, tree, changed file and a new selection path, and its result is
 * judged on its selection after its exit code (`judgeScopedRun`); a step's own `environment` (a CI check job's plain
 * env, the base commit it reads) comes last, for that step alone.
 */
async function runStep(params: {
	root: string
	step: GateStep
	packageJson: PackageJson
	generatedDocs: string[]
	clock?: Clock
	watchdog?: Watchdog
	scopeRun: ScopeRun | undefined
	/** The words that run the cli itself for a self step; default: `ownCliCommand`. */
	resolveOwnCommand?: () => string[]
	/** Handed to the step when it checks the rules (`RULES_STEP_PATTERN`), to no other. */
	releaseBase?: string
	/** Handed to the step when it runs the type bench (`TYPE_BENCH_STEP_PATTERN`), to no other. */
	changeBase?: string
}): Promise<StepRun> {
	const { root, step, scopeRun } = params
	if (step.scoped && scopeRun === undefined)
		return {
			output: '',
			stalled: false,
			result: { step, status: 'failed', counts: {}, restored: [], reason: NO_GATE_SCOPE_REASON },
		}
	const shell = shellCommandOf({
		step,
		root,
		packageJson: params.packageJson,
		resolveOwnCommand: params.resolveOwnCommand,
	})
	// a cli step whose cli cannot be resolved (own cli, or no installed bin) fails as a step, never as the gate
	if ('failure' in shell) return unresolvedCliStep({ step, ...shell })
	const selectionPath = step.scoped ? scopeRun?.nextSelectionPath() : undefined
	const handsChangeBase = params.changeBase !== undefined && TYPE_BENCH_STEP_PATTERN.test(step.run)
	const snapshot = step.restoresGeneratedDocs
		? snapshotFiles({ root, files: params.generatedDocs })
		: new Map<string, Buffer | undefined>()
	const execution = await runChild({
		command: 'sh',
		args: ['-c', shell.command],
		cwd: root,
		environment: {
			FORCE_COLOR: '0',
			NO_COLOR: '1',
			// a git status a step runs while a hand-over commits must not take index.lock
			...GIT_READ_ENVIRONMENT,
			...(scopeRun && selectionPath && scopeEnvironment({ scopeRun, selectionPath })),
			// the release base reaches the rules step alone: a test suite another step runs never reads it
			...(params.releaseBase !== undefined &&
				RULES_STEP_PATTERN.test(step.run) && { [RELEASE_BASE_VARIABLE]: params.releaseBase }),
			// the change base reaches the type-bench step alone: every other step has it unset
			...(handsChangeBase && { [CHANGE_BASE_VARIABLES.handed]: params.changeBase }),
			// the step's own variables (a CI check job's plain env, the base it reads), for it alone
			...step.environment,
		},
		unset: [
			...HANDOVER_VARIABLES,
			...Object.values(GATE_SCOPE_VARIABLES),
			...(handsChangeBase ? [] : [CHANGE_BASE_VARIABLES.handed]),
		],
		clock: params.clock,
		watchdog: params.watchdog,
	})
	const restored = restoreFiles({ root, snapshot })
	const { output, stalled } = execution
	const counts = readStepCounts(output)
	if (stalled)
		return {
			output,
			stalled: true,
			result: {
				step,
				status: 'failed',
				counts,
				restored,
				reason: stallReason({ watchdog: params.watchdog }),
				tail: [
					tailOf({ output, lines: FAILED_OUTPUT_TAIL_LINES }),
					'its processes, killed:',
					stalled.report,
				]
					.filter(Boolean)
					.join('\n'),
			},
		}
	const exitCode = execution.exitCode ?? 1
	if (exitCode === 0 && !counts.tests && step.changedOnly && NO_AFFECTED_TEST_PATTERN.test(output))
		return {
			output,
			stalled: false,
			result: { step, status: 'passed', exitCode, counts, restored, note: NO_AFFECTED_TEST_NOTE },
		}
	if (scopeRun && selectionPath)
		return judgeScopedRun({ step, exitCode, counts, restored, output, scopeRun, selectionPath })
	const reason = failureOf({ step, exitCode, counts })
	return {
		output,
		stalled: false,
		result: {
			step,
			status: reason ? 'failed' : 'passed',
			exitCode,
			counts,
			restored,
			...(reason && { reason, tail: tailOf({ output, lines: FAILED_OUTPUT_TAIL_LINES }) }),
		},
	}
}

/** A cli step whose command could not be built: failed with `reason` (default: the own cli's), `failure` in its tail when there is one. */
function unresolvedCliStep(params: { step: GateStep; failure: string; reason?: string }): StepRun {
	return {
		output: '',
		stalled: false,
		result: {
			step: params.step,
			status: 'failed',
			counts: {},
			restored: [],
			reason: params.reason ?? SELF_COMMAND_UNRESOLVED_REASON,
			...(params.failure && { tail: params.failure }),
		},
	}
}

/**
 * The shell command of a step's `run`: a step mirrored from the CI check job (`fromCi`) that runs the installed cli
 * runs the repository's own bin (`INSTALLED_CLI_BIN_PATH`) in place of `npx --no-install dialecte`, its other words
 * kept as written, and fails as a step when that bin is absent. A self step (`SELF_STEP_PATTERN`) runs as the cli
 * running the gate, its first word replaced by the words `resolveOwnCommand` (default: `ownCliCommand`) gives, the
 * rest of its words kept as written; so does a `node src/cli.ts` step (`CLI_INVOCATIONS.source`) in the cli's own
 * package, its invocation replaced the same way; so does an `npm run <script>` step there (`npmScriptRestOf`), its
 * script's own words in place of the npm call. Any other step runs as written. A resolver that throws gives its
 * message as the `failure`.
 */
function shellCommandOf(params: {
	step: GateStep
	root: string
	packageJson: PackageJson
	resolveOwnCommand?: () => string[]
}): StepShellCommand {
	const { run } = params.step
	if (params.step.fromCi === true && runsInstalledCli(run)) {
		const bin = join(params.root, INSTALLED_CLI_BIN_PATH)
		if (!existsSync(bin)) return { failure: '', reason: INSTALLED_CLI_MISSING_REASON }
		return { command: shellQuote(bin) + run.trim().slice(CLI_INVOCATIONS.installed.length) }
	}
	const rest = ownCliRestOf(params) ?? npmScriptRestOf(params)
	if (rest === undefined) return { command: run }
	const resolve = params.resolveOwnCommand ?? ownCliCommand
	let words: string[]
	try {
		words = resolve()
	} catch (error) {
		return { failure: error instanceof Error ? error.message : String(error) }
	}
	return { command: words.map(shellQuote).join(' ') + rest }
}

/**
 * The words of a step's `run` after the invocation that makes it run as the cli running the gate: after a self
 * step's first word, or after `CLI_INVOCATIONS.source` in the cli's own package; undefined for any other step.
 */
function ownCliRestOf(params: { step: GateStep; packageJson: PackageJson }): string | undefined {
	const { run } = params.step
	if (SELF_STEP_PATTERN.test(run)) return run.replace(SELF_STEP_PATTERN, '')
	const trimmed = run.trim()
	const source = CLI_INVOCATIONS.source
	if (
		params.packageJson.name === CLI_PACKAGE &&
		(trimmed === source || trimmed.startsWith(`${source} `))
	)
		return trimmed.slice(source.length)
	return undefined
}

/** The npm script step `step` is, in the cli's own package only; undefined for any other step or a script that does not exist. */
function npmScriptStepOf(params: {
	step: GateStep
	packageJson: PackageJson
}): NpmScriptStep | undefined {
	if (params.packageJson.name !== CLI_PACKAGE) return undefined
	const run = params.step.run.trim()
	const form = NPM_SCRIPT_STEP_PATTERN.exec(run)
	const script = npmScriptOf(run)
	if (form === null || script === undefined) return undefined
	const args = form[1]
	if (args !== undefined && SHELL_CONTROL_PATTERN.test(args)) return undefined
	const body = params.packageJson.scripts?.[script]
	return body === undefined ? undefined : { script, body, args }
}

/** The script's body runs another npm script (`npm run`, read with every match: the pattern is global). */
function runsNestedNpm(body: string): boolean {
	return [...body.matchAll(BODY_NPM_RUN_PATTERN)].length > 0
}

/**
 * The words after the cli's invocation of an npm script step whose script is one cli self-call: its body is one
 * command (no shell control character), the package has no `pre` nor `post` script for it and no nested `npm run`
 * (that runs as written, `withNestedNpmNote`); the body's rest, then the step's arguments. Undefined for any other.
 */
// dialecte-allow duplicate-read: composes the script step with its pre/post lookup and the body rest, not a missing-script read
function npmScriptRestOf(params: { step: GateStep; packageJson: PackageJson }): string | undefined {
	const found = npmScriptStepOf(params)
	if (found === undefined) return undefined
	const { script, body, args } = found
	const scripts = params.packageJson.scripts ?? {}
	if (runsNestedNpm(body) || SHELL_CONTROL_PATTERN.test(body)) return undefined
	if (scripts[`pre${script}`] !== undefined || scripts[`post${script}`] !== undefined)
		return undefined
	const rest = ownCliRestOf({
		step: { ...params.step, run: body },
		packageJson: params.packageJson,
	})
	return rest === undefined ? undefined : rest + (args === undefined ? '' : ` ${args}`)
}

/** `result` with the note of an npm script step whose script runs other npm scripts, joined as `withCliNote` joins. */
function withNestedNpmNote(params: { result: StepResult; packageJson: PackageJson }): StepResult {
	const { result } = params
	const found = npmScriptStepOf({ step: result.step, packageJson: params.packageJson })
	if (found === undefined || !runsNestedNpm(found.body)) return result
	const note = NESTED_NPM_NOTE.replace('{script}', () => found.script)
	return { ...result, note: [result.note, note].filter(Boolean).join('  ') }
}

/**
 * A cli step's result with the version of the cli that ran it in its note: a self step the running cli's
 * (`SELF_STEP_NOTE`), a CI check step running the installed cli the installed one's (`INSTALLED_STEP_NOTE`, the
 * version unknown when its manifest gives none); any other as it is.
 */
function withCliNote(params: { result: StepResult; root: string }): StepResult {
	const { result, root } = params
	const note = cliNoteOf({ step: result.step, root })
	if (note === undefined) return result
	return { ...result, note: [result.note, note].filter(Boolean).join('  ') }
}

/** The note a cli step carries, undefined for a step that runs no cli the gate names. */
function cliNoteOf(params: { step: GateStep; root: string }): string | undefined {
	const { step, root } = params
	if (step.fromCi === true && runsInstalledCli(step.run)) {
		return INSTALLED_STEP_NOTE.replace('{version}', () => installedVersionOf({ root }))
	}
	if (!SELF_STEP_PATTERN.test(step.run)) return undefined
	return SELF_STEP_NOTE.replace('{version}', () => readCliVersion())
}

/**
 * The version the installed cli's manifest (`INSTALLED_CLI_MANIFEST_PATH`) says; `UNKNOWN_INSTALLED_VERSION` when the
 * manifest is missing, is no JSON object or gives no string version. Never throws, unlike the hand-over's
 * `installedVersion`, which parses without a catch.
 */
function installedVersionOf(params: { root: string }): string {
	const manifestPath = join(params.root, INSTALLED_CLI_MANIFEST_PATH)
	const text = existsSync(manifestPath) ? readFileSync(manifestPath, 'utf8') : undefined
	const read = versionOfText({ text })
	return 'version' in read ? read.version : UNKNOWN_INSTALLED_VERSION
}

/** The variables a scoped step gets: the run's base and tree, its changed file, its own selection path. */
function scopeEnvironment(params: {
	scopeRun: ScopeRun
	selectionPath: string
}): Record<string, string> {
	return {
		[GATE_SCOPE_VARIABLES.base]: params.scopeRun.base,
		[GATE_SCOPE_VARIABLES.tree]: params.scopeRun.tree,
		[GATE_SCOPE_VARIABLES.changed]: params.scopeRun.changedFile,
		[GATE_SCOPE_VARIABLES.selection]: params.selectionPath,
	}
}

/**
 * The verdict of a scoped step that ran to its end, in order: its exit code; its selection (valid, of the run's
 * base and tree, of its count); an empty selection passes with a note unless a test failed or an error was
 * counted; a non-empty one is judged as any step (a test step that ran no test fails). A valid selection is kept
 * on the result whatever the verdict.
 */
function judgeScopedRun(params: {
	step: GateStep
	exitCode: number
	counts: StepCounts
	restored: string[]
	output: string
	scopeRun: ScopeRun
	selectionPath: string
}): StepRun {
	const { step, exitCode, counts, restored, output } = params
	const judged = judgeSelection({ path: params.selectionPath, scopeRun: params.scopeRun })
	const selection = 'selection' in judged ? judged.selection : undefined
	const selectionProblem = 'reason' in judged ? judged.reason : undefined
	const declaredFailing = 'failing' in judged ? judged.failing : undefined
	const kept = { step, exitCode, counts, restored, ...(selection && { selection }) }
	function failed(reason: string): StepRun {
		return {
			output,
			stalled: false,
			...(selectionProblem && { selectionProblem }),
			...(declaredFailing && { declaredFailing }),
			result: {
				...kept,
				status: 'failed',
				reason,
				tail: tailOf({ output, lines: FAILED_OUTPUT_TAIL_LINES }),
			},
		}
	}
	if (exitCode !== 0) return failed(`exit ${exitCode}`)
	if (selection === undefined) return failed(selectionProblem ?? NO_GATE_SCOPE_REASON)
	const reason = failureOf({ step, exitCode, counts })
	if (selection.ids.length === 0 && (reason === undefined || reason === NO_TEST_RAN_REASON))
		return {
			output,
			stalled: false,
			...(declaredFailing && { declaredFailing }),
			result: { ...kept, status: 'passed', note: nothingSelectedNote(selection) },
		}
	if (reason) return failed(reason)
	return {
		output,
		stalled: false,
		...(declaredFailing && { declaredFailing }),
		result: { ...kept, status: 'passed' },
	}
}

/** Why the step failed, or undefined when it passed. */
function failureOf(params: {
	step: GateStep
	exitCode: number
	counts: StepCounts
}): string | undefined {
	const { step, exitCode, counts } = params
	if (exitCode !== 0) return `exit ${exitCode}`
	if (counts.tests?.failed) return `${counts.tests.failed} test(s) failed`
	if (counts.errors) return `${counts.errors} error(s)`
	if (step.counts === 'tests' && !counts.tests?.passed) return NO_TEST_RAN_REASON
	return undefined
}

function snapshotFiles(params: { root: string; files: string[] }): Map<string, Buffer | undefined> {
	return new Map(
		params.files.map((file) => {
			const path = join(params.root, file)
			return [file, existsSync(path) ? readFileSync(path) : undefined]
		}),
	)
}

/** Writes back every file whose bytes changed (removes one that did not exist); answers which. */
function restoreFiles(params: {
	root: string
	snapshot: Map<string, Buffer | undefined>
}): string[] {
	const restored: string[] = []
	for (const [file, before] of params.snapshot) {
		const path = join(params.root, file)
		const after = existsSync(path) ? readFileSync(path) : undefined
		if (before === undefined && after === undefined) continue
		if (before && after && before.equals(after)) continue
		if (before) writeFileSync(path, before)
		else rmSync(path, { force: true, recursive: true })
		restored.push(file)
	}
	return restored
}

/**
 * Runs the generators of `steps` (each distinct `generator`, in list order) as steps of their own, each followed by
 * what it changed: the paths `git status --porcelain -z --untracked-files=all` lists before or after it whose content
 * differs (a new file included, a file dirty before and left as it was not named). The first that fails stops the
 * others and is answered as `failed`, with its output tail. When they changed a file, a failed one included, the state
 * trees before and after them are answered as `generated`. Undefined when no step has a generator. The index is
 * never written: git reads it without its optional locks.
 *
 * @intent regenerate what a check reads before the check, and say what was rewritten
 * @internal
 */
export async function runStepGenerators(params: {
	root: string
	steps: readonly GateStep[]
	packageJson: PackageJson
}): Promise<GeneratorRuns | undefined> {
	const { root } = params
	const generators = [
		...new Set(params.steps.flatMap((step) => (step.generator ? [step.generator] : []))),
	]
	if (generators.length === 0) return undefined
	// a repository with no commit yet has no state tree to record
	const before = readHeadOrNone(root) === undefined ? undefined : computeStateTree(root)
	const runs: GeneratorChange[] = []
	for (const run of generators) {
		const name = NPM_RUN_PATTERN.exec(run)?.[1] ?? run
		const hashesBefore = readChangedFileHashes(root)
		const [result] = await runGateSteps({
			root,
			steps: [{ name, run }],
			packageJson: params.packageJson,
		})
		if (result.status === 'failed')
			return withGeneratedTrees({ root, before, generators: { runs, failed: result } })
		const changed = changedPathsSince({ before: hashesBefore, now: readChangedFileHashes(root) })
		runs.push({ name, changed })
	}
	return withGeneratedTrees({ root, before, generators: { runs } })
}

/** `generators` with the state trees before and after them, when the two differ. */
function withGeneratedTrees(params: {
	root: string
	before: string | undefined
	generators: GeneratorRuns
}): GeneratorRuns {
	const { root, before, generators } = params
	if (before === undefined) return generators
	const after = computeStateTree(root)
	return after === before ? generators : { ...generators, generated: { before, after } }
}

/** The paths of `before` and `now` whose content hash differs, sorted: one side alone is a change too. */
function changedPathsSince(params: {
	before: ReadonlyMap<string, string>
	now: ReadonlyMap<string, string>
}): string[] {
	const paths = new Set([...params.before.keys(), ...params.now.keys()])
	return [...paths].filter((path) => params.before.get(path) !== params.now.get(path)).sort()
}

/**
 * Each path `git status` lists as changed or untracked (ignored files left out), relative to the repository top, with
 * the sha256 of its content now (`missing` for a deleted one).
 */
function readChangedFileHashes(root: string): Map<string, string> {
	const top = readGit({ root, args: ['rev-parse', '--show-toplevel'] }).trim()
	const entries = readGitBytes({
		root,
		args: ['status', '--porcelain', '-z', '--untracked-files=all'],
	})
		.toString('utf8')
		.split('\0')
	const hashes = new Map<string, string>()
	for (let index = 0; index < entries.length; index++) {
		const entry = entries[index]
		if (entry.length < 4) continue
		hashes.set(entry.slice(3), contentHashOf(join(top, entry.slice(3))))
		// a rename or a copy is followed by the path it came from: not a path of the working files
		if (/[RC]/.test(entry.slice(0, 2))) index++
	}
	return hashes
}

/** sha256 (hex) of a file's bytes; `missing` when there is no such file. */
function contentHashOf(file: string): string {
	return existsSync(file)
		? createHash('sha256').update(readFileSync(file)).digest('hex')
		: 'missing'
}
