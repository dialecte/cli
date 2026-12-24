import {
	CHANGELOG_NOTE_SEPARATOR,
	FRAGMENT_CHECK_LINES,
	RELEASED_CHANGELOG_LINES,
} from '../changelog/changelog.constants.ts'
import { checkChangeFragment } from '../changelog/fragment-check.ts'
import { releasedSectionChanges } from '../changelog/released-sections.ts'
/**
 * `dialecte contrib [--no-reuse] [--json]` - the contributor checks of a dialecte package, after `gate --full`
 * and before `dialecte handover`: rules, the package's steps, the release guard, the mutation line. The command
 * runs them, and so does a rehearsal in its scratch clone (its record goes to the repository's store, marked as a
 * rehearsal's).
 *
 * The rows, in order: `rules` on the files changed against HEAD (recorded as `dialecte rules` records it), judged
 * against the lot's base for every package whatever its gate config (`readBaseWithLine`: the store lot's lot
 * base, else the base branch's merge-base as the gate's scoped rules step takes it, else the last release tag; a
 * rehearsal's against the last merge lot's tip, else the base its repository resolves): an error of a quality rule
 * on a line the base already holds is a warning, `(not added by this change)`. Then the package's
 * `dialecte.contrib.steps` (else the docs build and the type bench) run as the gate runs its steps, the type-bench
 * step alone handed the base of the change (`DIALECTE_CHANGE_BASE`: the rules row's base when it is a commit, a
 * rehearsal's last merge tip, else the lot base its repository resolves; a rehearsal with none does not run it),
 * `release` (no dependency named by a local folder), then `mutation`, read from the mutation store now and never recorded (only
 * when the package declares a mutation scope). A package step a green record of this tree and install (`gate --full`,
 * or a `gate --release` covering full) passed with the same name and command is not run again.
 *
 * The run is recorded in the worktree's git folder (`dialecte-gate-contrib.json`) and in the repository's store of
 * records by tree, keyed by the tree, the install, the steps, the cli and HEAD (the rules row reads the files changed
 * against it). A green record of the same key answers the rows instead of running them; `--no-reuse` runs them,
 * and runs again a step a `gate --full` passed. Exit 0 green, 1 a row failed, 2 refused: a consumer (nothing is
 * written), a value no command accepts in package.json.
 */
import { hasFlag } from '../config.ts'
import { partsOf, reuseOf, startStep } from '../events/record-step.ts'
import { computeCheckKey } from '../gate-records/check-key.ts'
import { findReusableRecord, originOfRecord } from '../gate-records/check-store.ts'
import { TYPE_BENCH_STEP_PATTERN } from '../gate-records/gate-records.constants.ts'
import { gateRecordPathsOf, writeGateRecord } from '../gate-records/gate-records.ts'
import {
	isLotWorktree,
	nothingRunLine,
	notOnRecordLine,
	resolveGateStore,
	withGateSequence,
} from '../gate-records/gate-sequence.ts'
import { recordCommandOf } from '../gate-records/record-mode-commands.ts'
import { draftCheckedRun, renderReuseLine, reusedResults } from '../gate-records/record-reuse.ts'
import { computeStateTree } from '../gate-records/state-hash.ts'
import { resolveConfiguredBase } from '../gate/gate-base.ts'
import {
	GATE_STATE_CHANGED_LINE,
	STEP_DETAIL_INDENT,
	STEP_LINE_MARKS,
	UNWIRED_NOT_RUN_REASON,
} from '../gate/gate-config.constants.ts'
import { renderAbsentDerivedLines, validateGateConfig } from '../gate/gate-config.ts'
import { runGateSteps } from '../gate/run-gate.ts'
import { renderStepDetail } from '../gate/step-line.ts'
import { findUnwiredSteps } from '../gate/unwired-steps.ts'
import { currentBranchOf, readCommitOrNone, readGit, readHeadOrNone } from '../git.ts'
import { GIVEN_ENVIRONMENT } from '../given-environment.constants.ts'
import { readMutationMode } from '../mutation/lot-mode.ts'
import { MUTATION_GATE_NAME } from '../mutation/pending-verdict.constants.ts'
import { pendingVerdict } from '../mutation/pending-verdict.ts'
import { readPackageJson } from '../package-json.ts'
import { jsonOf, joinedOf, textOf } from '../print/print.ts'
import { childLinesOf, relayedTextOf } from '../print/relayed.ts'
import { readProfile } from '../profile/profile.ts'
import { createStepProgress } from '../progress/step-progress.ts'
import { createSystemClock } from '../progress/system-clock.ts'
import {
	checkPublishable,
	findLocalDependencies,
	renderLocalDependency,
} from '../release/local-dependencies.ts'
import { checkRules, renderRuleFinding } from '../rules/check-rules.ts'
import { readReferencePatterns } from '../rules/committed-text.ts'
import { RULES_BASE_LINE_PREFIX } from '../rules/lot-base.constants.ts'
import { readBaseWithLine } from '../rules/lot-base.ts'
import {
	baseBranchReleaseOf,
	releasedChangeMessage,
	releasedTextsOf,
} from '../rules/released-changelog.ts'
import { testsRecordFolderOf } from '../tdd/tests-record.ts'
import { checkInstallMatchesTree } from '../worktree/tree-install.ts'
import { contribKeyHash, contribReleaseChangelogOf } from './contrib-key.ts'
import { resolveContribSteps } from './contrib-steps.ts'
import {
	CONTRIB_BUILTIN_STEPS,
	CONTRIB_CONSUMER_REFUSAL,
	CONTRIB_FAILED_VERDICT,
	CONTRIB_GREEN_VERDICT,
	CONTRIB_REUSED_VERDICT,
	CONTRIB_SKIP_LABEL,
	CONTRIB_WARNING_MARK,
	GATE_STEP_REUSED_NOTE,
	CONTRIB_COMMAND,
	CONTRIB_RECORD_MODE,
	CONTRIB_NO_COMMIT,
	CONTRIB_NO_REPOSITORY,
	NO_CHANGE_BASE_REASON,
	NO_CHANGED_FILE_NOTE,
	CONTRIB_BASE_AWARE_NOTE,
	NO_LOCAL_DEPENDENCY_NOTE,
	RULES_FIRST_ERROR,
	RULES_MORE_ERRORS,
} from './contrib.constants.ts'
import { findPassedGateStep, readFullGateRecords } from './gate-step-reuse.ts'

import type { ReleaseBase, ReleaseChangelog } from '../changelog/changelog.types.ts'
import type { CommandResult } from '../command-result.types.ts'
import type { StepHandle } from '../events/record-step.types.ts'
import type { CheckKey, GateRecordMode, RecordedStep } from '../gate-records/gate-records.types.ts'
import type { GateStep } from '../gate/gate-config.types.ts'
import type { StepResult } from '../gate/gate.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type { LiveOutput, StepProgress } from '../progress/step-progress.types.ts'
import type { RuleFinding } from '../rules/check-code-rules.types.ts'
import type { ContribLine, ContribRowsRun, ContribStep, FullGateRecords } from './contrib.types.ts'

export async function runContrib(params: {
	cwd: string
	argv: string[]
	/** Where each row's line (or a step's spinner) goes while it runs; the result is returned at the end. */
	live?: LiveOutput
	/** The repository whose store holds the record, when the run is a rehearsal's in a scratch clone of it. */
	storeRoot?: string
	/**
	 * The absolute git common dir whose store holds the record instead (`DIALECTE_CHECK_STORE` in the cli's given
	 * environment): read for a reuse, written with the record, marked as a rehearsal's.
	 */
	checkStore?: string
	/**
	 * The commit the rules row judges against: an error of a quality rule on a line it already holds is a warning
	 * (`(not added by this change)`). A rehearsal passes the base its repository resolves; `null`: no base, every
	 * error stays one. Without it, the row takes the lot's base (`resolveRulesBase`; none when it finds none).
	 */
	rulesBase?: string | null
	/**
	 * The base the type-bench step measures the change from (`DIALECTE_CHANGE_BASE`, that step alone): a rehearsal
	 * passes the tip its last merge lot merges, else the lot base its repository resolves; `null`: none, the type-bench
	 * row is not run. Without it, the rules row's base when it is a commit. A value that is no commit is never handed.
	 */
	changeBase?: string | null
	/**
	 * What the changelog row judges released `CHANGELOG.md` sections against: a rehearsal passes the release base its
	 * repository resolves (its clone's base branch is the lot's); `null`: none. Without it, the package's base branch.
	 */
	releaseBase?: ReleaseBase | null
	/** Where the one `events: not recorded: <reason>` line goes (standard error unless given). */
	warn?: (line: string) => void
}): Promise<CommandResult> {
	const { cwd, argv, live } = params
	const json = hasFlag(argv, 'json')
	const reusable = !hasFlag(argv, 'no-reuse')
	const configuration = readConfiguration(cwd)
	if ('refusal' in configuration) return { exitCode: 2, output: textOf([configuration.refusal]) }
	const { packageJson, steps } = configuration
	// a node_modules that does not install the lock being checked: no row runs, nothing is recorded
	const stateTree = computeStateTree(cwd)
	const installRefusal = checkInstallMatchesTree({ root: cwd, tree: stateTree })
	if (installRefusal !== undefined)
		return { exitCode: 1, output: textOf([`contrib: ${installRefusal}`]) }
	// the store the record goes to, read before any row: in a lot's own worktree a given store other than the
	// repository's is refused, nothing run
	const store = resolveGateStore({
		root: cwd,
		...(params.storeRoot && { storeRoot: params.storeRoot }),
		...(params.checkStore && { checkStore: params.checkStore }),
		lotWorktree: isLotWorktree(testsRecordFolderOf({ cwd })),
	})
	if ('refused' in store)
		return {
			exitCode: 1,
			output: textOf([nothingRunLine({ command: CONTRIB_COMMAND, why: store.refused })]),
		}
	// the run's events: its start before any row, its end after the record (D12); contrib is heavy as a whole
	const recorder = startStep({ cwd, step: 'contrib', heavy: true, warn: params.warn })

	const head = readGit({ root: cwd, args: ['rev-parse', 'HEAD'] }).trim()
	// resolved once per run: the changelog row judges against it, and the key holds what it read
	const releaseBase =
		params.releaseBase === undefined
			? (baseBranchReleaseOf({ root: cwd }) ?? null)
			: params.releaseBase
	const releaseChangelog = contribReleaseChangelogOf({
		root: cwd,
		steps,
		head,
		releaseBase: releaseBase?.commit ?? null,
	})
	const commandHash = contribKeyHash({ root: cwd, steps, head, releaseChangelog })
	const keyBefore = withReleaseChangelog({
		key: computeCheckKey({ root: cwd, commandHash, tree: stateTree }),
		releaseChangelog,
	})
	const found = reusable
		? findReusableRecord({
				root: cwd,
				mode: CONTRIB_RECORD_MODE,
				key: keyBefore,
				...(params.checkStore && { checkStore: params.checkStore }),
			})
		: undefined
	const progress = live ? createStepProgress({ live, clock: createSystemClock() }) : undefined
	const shownLive = new Set<StepResult>()
	/** The row's line (and the lines under it), live, in run order. */
	function showLive(shown: { result: StepResult; finish?: (...lines: string[]) => void }): void {
		const lines = renderResultLines(shown.result).map((line) => textOf([line]))
		if (shown.finish) shown.finish(...lines)
		else for (const line of lines) live?.writeLine(line)
		shownLive.add(shown.result)
	}
	// a derived step the package has no script for: one skip line where it would run (before release), no row
	const absentLines = renderAbsentDerivedLines({ packageJson, steps: packageStepsOf(steps) })
	/** The absent lines, live, once: before the release row, or after the last row when none comes. */
	let absentShown = false
	function showAbsentLive(): void {
		if (absentShown || !progress) return
		absentShown = true
		for (const line of absentLines) live?.writeLine(textOf([line]))
	}
	if (found && progress)
		live?.writeLine(renderReuseLine({ command: CONTRIB_COMMAND, record: found }))
	// resolved once per run, for the rules row; the type-bench step's base follows it unless one is handed
	const rulesBase = found ? {} : rulesBaseOf({ root: cwd, head, rulesBase: params.rulesBase })
	const run = found
		? reusedRun({ results: reusedResults({ record: found, steps: packageStepsOf(steps) }) })
		: await runRows({
				root: cwd,
				steps,
				packageJson,
				...rulesBase,
				changeBase: changeBaseOf({
					root: cwd,
					changeBase: params.changeBase,
					rulesBase: rulesBase.rulesBase,
				}),
				releaseBase,
				gate: reusable ? fullGateRecordsOf({ root: cwd, packageJson }) : undefined,
				progress,
				showLive,
				beforeRelease: showAbsentLive,
				recorder,
			})
	const { results, durations, reusedParts } = run
	if (found && progress)
		for (const result of results) {
			if (isReleaseRow(result.step)) showAbsentLive()
			showLive({ result })
		}
	showAbsentLive()
	const original = found && originOfRecord(found)
	const keyAfter = found
		? keyBefore
		: withReleaseChangelog({ key: computeCheckKey({ root: cwd, commandHash }), releaseChangelog })
	const { drafted, changedWhileRunning } = draftCheckedRun({
		root: cwd,
		mode: CONTRIB_RECORD_MODE,
		results,
		keyBefore,
		keyAfter,
		...(found && { reused: found }),
	})
	const paths = gateRecordPathsOf(cwd)
	const hold =
		drafted &&
		withGateSequence({ store, run: (held) => writeGateRecord({ held, paths, ...drafted }) })
	const written = hold && 'ran' in hold ? hold.ran : undefined
	const stored = Boolean(written) && (drafted?.stored ?? false)
	const stateHash = written?.stateHash ?? null
	// a record that could not be numbered: an earlier record of the tree must not stand for this run (exit 1)
	const notOnRecord = hold && 'refused' in hold ? notOnRecordLine(hold.refused) : undefined

	const mutation = mutationLine(cwd)
	if (mutation && progress)
		for (const line of renderContribLines(mutation)) live?.writeLine(textOf([line]))
	const lines = [...results.map(contribLineOf), ...(mutation ? [mutation] : [])]
	const failed = lines.filter((line) => line.row.status === 'failed').map((line) => line.row.name)
	const rowsExit = failed.length ? 1 : 0
	const exitCode = notOnRecord === undefined ? rowsExit : 1
	const parts = partsOf({ results, durations, reused: reusedParts })
	// the key of the record this run stored; none when it stored nothing
	recorder.end({
		exit: rowsExit,
		parts,
		reuse: reuseOf(parts),
		stateHash,
		...(stored && { key: keyAfter }),
		...(!reusable && { noReuse: true }),
	})
	if (json)
		return {
			exitCode,
			output: jsonOf(
				{
					profile: 'contributor',
					rows: lines.map((line) => line.row),
					...(original && { reused: original }),
					...(notOnRecord !== undefined && { warnings: [notOnRecord] }),
				},
				2,
			),
		}
	const failedStep = results.find((result) => result.status === 'failed' && result.tail)
	const summary = textOf([
		...(found && !live?.tty ? [renderReuseLine({ command: CONTRIB_COMMAND, record: found })] : []),
		// on a terminal a row's line is on the screen already: the summary does not repeat it
		...results
			.filter((result) => !(live?.tty && shownLive.has(result)))
			.flatMap((result) => [
				...(isReleaseRow(result.step) ? absentLines : []),
				...renderResultLines(result),
			]),
		// no release row to stand before (a reused record): after the rows
		...(live?.tty || results.some((result) => isReleaseRow(result.step)) ? [] : absentLines),
		...(mutation && !live?.tty ? renderContribLines(mutation) : []),
		...(changedWhileRunning ? [GATE_STATE_CHANGED_LINE] : []),
		...(notOnRecord === undefined ? [] : [notOnRecord]),
		failed.length
			? CONTRIB_FAILED_VERDICT.replace('{rows}', failed.join(', '))
			: found
				? CONTRIB_REUSED_VERDICT
				: CONTRIB_GREEN_VERDICT,
		...(failedStep?.tail ? [`--- last lines of ${failedStep.step.name} ---`] : []),
	])
	// the failed step's last lines are its own output, relayed line by line
	return {
		exitCode,
		output: failedStep?.tail
			? joinedOf([summary, relayedTextOf(childLinesOf(failedStep.tail))])
			: summary,
	}
}

/** The package and its contrib rows; a refusal for a consumer, or for a value no command accepts. */
function readConfiguration(
	root: string,
): { packageJson: PackageJson; steps: ContribStep[] } | { refusal: string } {
	try {
		if (readProfile(root) === 'consumer') return { refusal: CONTRIB_CONSUMER_REFUSAL }
		const repositoryRefusal = refuseRepository(root)
		if (repositoryRefusal) return { refusal: repositoryRefusal }
		const packageJson = readPackageJson(root)
		const steps = resolveContribSteps({ packageJson })
		// the gate lists contrib's lookup of gate records reads: refused before any row runs
		validateGateConfig(packageJson)
		// the rules row would throw on an invalid allowReferences: refused before any row runs
		readReferencePatterns(root)
		return { packageJson, steps }
	} catch (error) {
		return { refusal: `contrib: ${error instanceof Error ? error.message : String(error)}` }
	}
}

/**
 * Why the folder cannot be checked: it is in no git repository, or its repository has no commit yet (the rules row
 * and the record's key read HEAD); undefined when it can.
 */
function refuseRepository(root: string): string | undefined {
	try {
		readGit({ root, args: ['rev-parse', '--is-inside-work-tree'] })
	} catch {
		return CONTRIB_NO_REPOSITORY.replace('{root}', root)
	}
	if (readHeadOrNone(root) === undefined) return CONTRIB_NO_COMMIT.replace('{root}', root)
	return undefined
}

/** Runs the rows in order: the built-in ones in process, the package steps as the gate runs its steps. */
async function runRows(params: {
	root: string
	steps: readonly ContribStep[]
	packageJson: PackageJson
	/** The commit the rules row judges against; undefined: no base, every error stays one. */
	rulesBase?: string
	/** Why there is no base, when the worktree's lot base cannot be read: the rules row's note. */
	rulesNoBase?: string
	/** The commit the type-bench step measures the change from; `null`: none, that row is not run. */
	changeBase: string | null | undefined
	/** What the changelog row judges released sections against; `null`: none found. */
	releaseBase: ReleaseBase | null
	/** The current `gate --full` records; undefined with `--no-reuse`. */
	gate: FullGateRecords | undefined
	progress: StepProgress | undefined
	showLive: (shown: { result: StepResult; finish?: (...lines: string[]) => void }) => void
	/** Called before the release row starts. */
	beforeRelease: () => void
	/** The run's recorder: each row that runs is timed as a part. */
	recorder: StepHandle
}): Promise<ContribRowsRun> {
	const { root, packageJson, gate, progress, showLive, recorder } = params
	// as the gate does: every package row judged for its wiring before any row runs, a default one failed too
	const unwired = findUnwiredSteps({
		steps: packageStepsOf(params.steps),
		packageJson,
		failDefault: true,
		skipLabel: CONTRIB_SKIP_LABEL,
	})
	if ([...unwired.values()].some((result) => result.status === 'failed'))
		return unwiredRows({ ...params, unwired })
	const run: ContribRowsRun = { results: [], durations: new Map(), reusedParts: new Set() }
	// as the gate does: after a package step that failed, the next ones are not run
	let packageStepFailed = false
	for (const step of params.steps) {
		if ('builtin' in step) {
			if (isReleaseRow(step)) params.beforeRelease()
			const running = progress?.start({ name: step.name, detail: `dialecte ${step.builtin}` })
			const finishPart = recorder.startPart({ name: step.name, heavy: false })
			const base = params.rulesBase
			const result =
				step.builtin === 'rules'
					? rulesResult({ root, base, noBase: params.rulesNoBase })
					: step.builtin === 'changelog'
						? changelogResult({ root, base, releaseBase: params.releaseBase })
						: releaseResult(root)
			run.durations.set(result, finishPart())
			run.results.push(result)
			if (running) showLive({ result, finish: running.finish })
			continue
		}
		// an opted-out row: its result as judged, never announced
		const judged = packageStepFailed ? undefined : unwired.get(step)
		if (judged) {
			run.results.push(judged)
			if (progress) showLive({ result: judged })
			continue
		}
		if (params.changeBase === null && TYPE_BENCH_STEP_PATTERN.test(step.run)) {
			const result: StepResult = {
				step,
				status: 'not-run',
				counts: {},
				restored: [],
				reason: NO_CHANGE_BASE_REASON,
			}
			run.results.push(result)
			if (progress) showLive({ result })
			continue
		}
		const passed = gate && !packageStepFailed ? findPassedGateStep({ gate, step }) : undefined
		if (packageStepFailed || passed) {
			const result: StepResult = passed
				? gateReusedResult({ step, ...passed })
				: { step, status: 'not-run', counts: {}, restored: [] }
			run.results.push(result)
			if (passed) run.reusedParts.add(result)
			if (progress) showLive({ result })
			continue
		}
		const [result] = await runGateSteps({
			root,
			steps: [step],
			packageJson,
			...(typeof params.changeBase === 'string' && { changeBase: params.changeBase }),
			// always: the run's events time each part, progress shown or not (D8)
			announce: function announce(announced) {
				const finishPart = recorder.startPart({
					name: announced.name,
					heavy: announced.heavy === true,
				})
				const running = progress?.start({ name: announced.name, detail: announced.run })
				return function finished(finishedResult) {
					run.durations.set(finishedResult, finishPart())
					if (running) showLive({ result: finishedResult, finish: running.finish })
				}
			},
		})
		run.results.push(result)
		packageStepFailed = result.status === 'failed'
	}
	return run
}

/** A run answered whole by a green record: every row reused, none timed. */
function reusedRun(params: { results: StepResult[] }): ContribRowsRun {
	return {
		results: params.results,
		durations: new Map<StepResult, number>(),
		reusedParts: new Set(params.results),
	}
}

/**
 * The rows of a run with a failed unwired package row: each judged row its result, every other row (the built-in
 * ones included) `not-run` with `UNWIRED_NOT_RUN_REASON`; nothing runs (no row timed, none reused), each row shown
 * live when progress is.
 */
function unwiredRows(params: {
	steps: readonly ContribStep[]
	unwired: ReadonlyMap<GateStep, StepResult>
	progress: StepProgress | undefined
	showLive: (shown: { result: StepResult }) => void
	beforeRelease: () => void
}): ContribRowsRun {
	const results = params.steps.map(function rowOf(step): StepResult {
		const judged = 'builtin' in step ? undefined : params.unwired.get(step)
		const result: StepResult = judged ?? {
			step: 'builtin' in step ? { name: step.name, run: '' } : step,
			status: 'not-run',
			counts: {},
			restored: [],
			reason: UNWIRED_NOT_RUN_REASON,
		}
		if (params.progress && isReleaseRow(step)) params.beforeRelease()
		if (params.progress) params.showLive({ result })
		return result
	})
	return { results, durations: new Map(), reusedParts: new Set() }
}

/**
 * The commit the rules row judges against: `rulesBase` when given, none when it is `null`, else the lot's base at
 * `head` (`readBaseWithLine`, the one order and its line, whatever the gate config), or the line saying why there is
 * none when the worktree's lot base cannot be read.
 */
function rulesBaseOf(params: {
	root: string
	head: string
	rulesBase: string | null | undefined
}): { rulesBase?: string; rulesNoBase?: string } {
	if (params.rulesBase === null) return {}
	if (params.rulesBase !== undefined) return { rulesBase: params.rulesBase }
	const read = readBaseWithLine({ root: params.root, head: params.head, emptyTreeRequest: false })
	if (read === undefined) return {}
	return 'base' in read
		? { rulesBase: read.base }
		: { rulesNoBase: `${RULES_BASE_LINE_PREFIX}${read.line}` }
}

/**
 * The commit the type-bench step measures the change from: `changeBase` when given (`null`: none, the row is not run),
 * else the rules row's base; handed only when it is a commit, else nothing (the bench's own order answers).
 */
function changeBaseOf(params: {
	root: string
	changeBase: string | null | undefined
	rulesBase: string | undefined
}): string | null | undefined {
	if (params.changeBase === null) return null
	const candidate = params.changeBase ?? params.rulesBase
	if (candidate === undefined) return undefined
	return readCommitOrNone({ root: params.root, ref: candidate })
}

/** The `gate --full` records the package steps may reuse, read with the gate base (`resolveConfiguredBase`, once). */
function fullGateRecordsOf(params: { root: string; packageJson: PackageJson }): FullGateRecords {
	const { root, packageJson } = params
	return readFullGateRecords({
		root,
		packageJson,
		base: resolveConfiguredBase({ root, packageJson }),
	})
}

/**
 * The rules row: the code rules on the files changed against HEAD, recorded as `dialecte rules` records them; with
 * `base`, an error of a quality rule on a line the base already holds is a warning.
 */
function rulesResult(params: {
	root: string
	base: string | undefined
	noBase: string | undefined
}): StepResult {
	const check = checkRules({
		root: params.root,
		givenFiles: [],
		environment: GIVEN_ENVIRONMENT,
		// the changelog row judges released sections, against the release base of the run
		skipReleasedChangelog: true,
		...(params.base !== undefined && { base: params.base }),
	})
	const errors = check.findings.filter((finding) => finding.severity === 'error')
	const warnings = check.findings.filter((finding) => finding.severity === 'warning')
	return {
		step: { name: 'rules', run: '' },
		status: errors.length ? 'failed' : 'passed',
		counts: { errors: check.errors, warnings: check.warnings },
		restored: [],
		...(errors.length && { reason: firstErrorOf(errors) }),
		...noteOf({ noBase: params.noBase, noFile: check.files.length === 0 }),
		// every finding under the row, errors first: the row's line stays one line
		...(check.findings.length && { details: [...errors, ...warnings].map(renderRuleFinding) }),
	}
}

/**
 * The rules row's note: why there is no base, then that no changed file was checked, then that it runs no base-aware
 * rule (always said: `dialecte rules` runs them).
 */
function noteOf(params: { noBase: string | undefined; noFile: boolean }): { note: string } {
	const parts = [
		...(params.noBase === undefined ? [] : [params.noBase]),
		...(params.noFile ? [NO_CHANGED_FILE_NOTE] : []),
		CONTRIB_BASE_AWARE_NOTE,
	]
	return { note: parts.join('; ') }
}

/**
 * The changelog row: no released `CHANGELOG.md` section altered (`releasedResultOf`), then the change since `base`
 * brings the fragment a README, `doc/` or listed-file edit asks for (`checkChangeFragment`, the package's
 * `dialecte.changelog.asking`).
 */
function changelogResult(params: {
	root: string
	base: string | undefined
	releaseBase: ReleaseBase | null
}): StepResult {
	const step = { name: CONTRIB_BUILTIN_STEPS.changelog.name, run: '' }
	// released sections first, on every run: a merge alters them without the lot changing CHANGELOG.md
	const released = releasedResultOf({ root: params.root, releaseBase: params.releaseBase })
	if ('reason' in released)
		return { step, status: 'failed', counts: {}, restored: [], reason: released.reason }
	const releasedNotes = released.note === undefined ? [] : [released.note]
	// no base: no change to read, said plainly rather than read as a pass
	if (params.base === undefined)
		return {
			step,
			status: 'passed',
			counts: {},
			restored: [],
			note: [...releasedNotes, FRAGMENT_CHECK_LINES.noBase].join(CHANGELOG_NOTE_SEPARATOR),
		}
	const check = checkChangeFragment({ root: params.root, base: params.base })
	return {
		step,
		status: check.status,
		counts: {},
		restored: [],
		...(check.status === 'failed'
			? { reason: check.reason }
			: { note: [...releasedNotes, check.note].join(CHANGELOG_NOTE_SEPARATOR) }),
	}
}

/** `key` holding the release changelog its run read, when the run has a changelog row. */
function withReleaseChangelog(params: {
	key: CheckKey
	releaseChangelog: ReleaseChangelog | undefined
}): CheckKey {
	const { key, releaseChangelog } = params
	return releaseChangelog === undefined ? key : { ...key, releaseChangelog }
}

/** `first: <file>:<line>:<column> <rule>`, and how many more errors there are. */
function firstErrorOf(errors: readonly RuleFinding[]): string {
	const [first] = errors
	const more =
		errors.length > 1 ? RULES_MORE_ERRORS.replace('{count}', String(errors.length - 1)) : ''
	return `${RULES_FIRST_ERROR.replace('{file}', `${first.file}:${first.line}:${first.column}`).replace('{rule}', first.rule)}${more}`
}

/** The release row: no dependency of package.json named by a local folder, which only resolves on this machine. */
function releaseResult(root: string): StepResult {
	const step = { name: 'release', run: '' }
	const publishable = checkPublishable({ root })
	if (publishable.exitCode === 0)
		return { step, status: 'passed', counts: {}, restored: [], note: NO_LOCAL_DEPENDENCY_NOTE }
	const local = findLocalDependencies({ packageJson: readPackageJson(root) })
	return {
		step,
		status: 'failed',
		counts: {},
		restored: [],
		reason: local.map(renderLocalDependency).join('; '),
		// the publish check's own lines under the row: the refusal, each dependency, how to pin them
		details: publishable.lines,
	}
}

/** A package step a current green record passed: passed, with its counts, and the command and time of that record. */
function gateReusedResult(params: {
	step: GateStep
	recorded: RecordedStep
	origin: { at: string; mode: GateRecordMode }
}): StepResult {
	return {
		step: params.step,
		status: 'passed',
		counts: params.recorded.counts,
		restored: [],
		note: GATE_STEP_REUSED_NOTE.replace(
			'{command}',
			recordCommandOf({ mode: params.origin.mode }),
		).replace('{at}', params.origin.at),
	}
}

/** The row is the built-in release row, the last of every run. */
function isReleaseRow(step: { name: string }): boolean {
	return step.name === CONTRIB_BUILTIN_STEPS.release.name
}

/** The package steps among the rows: those with a shell command. */
function packageStepsOf(steps: readonly ContribStep[]): GateStep[] {
	return steps.flatMap((step) => ('builtin' in step ? [] : [step]))
}

/**
 * The mutation row: what the package still owes, read from the mutation store now; none when the package declares
 * no mutation scope.
 */
function mutationLine(root: string): ContribLine | undefined {
	const verdict = pendingVerdict({
		root,
		branch: currentBranchOf(root),
		mergedBranches: [],
		lotMode: readMutationMode({ root }),
		tree: function stateTree() {
			return computeStateTree(root)
		},
	})
	if (!verdict) return undefined
	return {
		row: { name: MUTATION_GATE_NAME, status: verdict.status, detail: verdict.detail },
		under: verdict.lines,
	}
}

function contribLineOf(result: StepResult): ContribLine {
	return {
		row: { name: result.step.name, status: result.status, detail: renderStepDetail(result) },
		under: result.details ?? [],
	}
}

/** A row's line, then the lines under it. */
function renderResultLines(result: StepResult): string[] {
	return renderContribLines(contribLineOf(result))
}

function renderContribLines(line: ContribLine): string[] {
	const { row } = line
	const mark = row.status === 'warning' ? CONTRIB_WARNING_MARK : STEP_LINE_MARKS[row.status]
	return [
		[mark, row.name, row.detail].filter(Boolean).join('  '),
		...line.under.map((under) => `${STEP_DETAIL_INDENT}${under}`),
	]
}

/**
 * The changelog row's released-section verdict: the first altered section's line (with how many more), or the note
 * saying nothing is judged without a release base; nothing to say otherwise.
 */
function releasedResultOf(params: {
	root: string
	releaseBase: ReleaseBase | null
}): { reason: string } | { note?: string } {
	const { releaseBase } = params
	if (releaseBase === null) return { note: RELEASED_CHANGELOG_LINES.notJudged }
	const changes = releasedSectionChanges(
		releasedTextsOf({ root: params.root, base: releaseBase, threeWay: true }),
	)
	const [first] = changes
	if (first === undefined) return {}
	const more =
		changes.length > 1 ? RULES_MORE_ERRORS.replace('{count}', String(changes.length - 1)) : ''
	return { reason: `${releasedChangeMessage({ change: first, base: releaseBase.name })}${more}` }
}
