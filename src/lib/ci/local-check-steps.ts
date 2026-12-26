/**
 * The local steps of the repository's own CI check job: `ci.yml`'s job keyed `check`, its steps inline or every job
 * of the local workflow it calls, read at the working files or at a tree, each step translated for a local run of a
 * change request - the runner's environment skipped, what a change request never runs skipped, what the gate cannot
 * run left to CI with a line.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { findBaseBranchRef } from '../gate/gate-base.ts'
import {
	DEFAULT_GATE_STEPS,
	GATE_NOT_AN_OBJECT,
	GATE_SKIP_LABEL,
	GATE_TIER_INVALID,
	INVALID_SKIP,
	NPM_RUN_PATTERN,
	SELF_STEP_PATTERN,
	SKIP_PROBLEMS,
} from '../gate/gate-config.constants.ts'
import { GateConfigError, missingNpmScriptOf, validateGateConfig } from '../gate/gate-config.ts'
import { readStepSource } from '../gate/step-source.ts'
import { readFilesAtRevision } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { CI_CHECK_JOB, CI_WORKFLOW_PATH } from '../landing/flow.constants.ts'
import { PACKAGE_MANIFEST_FILE } from '../package-json.constants.ts'
import { manifestOfText, manifestRefusalOf } from '../package-json.ts'
import { CLI_BIN } from '../skills/cli-invocations.constants.ts'
import { lotOfWorktree } from '../store/resolve-lot.ts'
import { YAML_READ_OPTIONS } from '../yaml.constants.ts'
import { CLI_INVOCATIONS } from './ci-template.constants.ts'
import {
	CHECK_JOB_UNREADABLE_LINE,
	CI_BASE_VARIABLE,
	EVENT_CONDITION_PATTERN,
	EXPRESSION_START,
	LEFT_TO_CI_LINE,
	LEFT_TO_CI_REASONS,
	LOCAL_EVENT,
	LOCAL_WORKFLOW_PREFIX,
	OPTION_PREFIX,
	WRAPPED_EXPRESSION_PATTERN,
} from './local-check-steps.constants.ts'

import { parse } from 'yaml'

import type { ManifestText, PackageJson } from '../package-json.types.ts'
import type { CiCheckJob, CiCheckStep, GateSource } from './local-check-steps.types.ts'

/**
 * The local steps of the repository's CI check job, at the working files or at `tree` (`git show`), paths read under
 * the package root: no `ci.yml` or no `check` job gives no step; a workflow file that is no YAML gives no step and
 * its unreadable line. A job-level `if` is read as a step's: false skips the job, another expression leaves its steps
 * to CI.
 *
 * @intent run locally what the repository's CI check job runs
 * @internal
 */
export function readCiCheckJob(params: { root: string; tree?: string }): CiCheckJob {
	const workflow = readWorkflow({ ...params, path: CI_WORKFLOW_PATH })
	if (workflow === 'unreadable') return unreadableJob(CI_WORKFLOW_PATH)
	const job = recordOf(recordOf(workflow?.jobs)?.[CI_CHECK_JOB])
	if (job === undefined) return { steps: [], lines: [] }
	const condition = conditionOf(job.if)
	if (condition === false) return { steps: [], lines: [] }
	const leftWhy = typeof condition === 'string' ? conditionReason(condition) : undefined
	const { uses } = job
	if (typeof uses !== 'string') return translateSteps({ steps: job.steps, leftWhy })
	if (!uses.startsWith(LOCAL_WORKFLOW_PREFIX)) return callingJob({ job, key: CI_CHECK_JOB, uses })
	const path = uses.slice(LOCAL_WORKFLOW_PREFIX.length)
	const called = readWorkflow({ ...params, path })
	if (called === 'unreadable') return unreadableJob(path)
	return joinJobs(
		Object.entries(recordOf(called?.jobs) ?? {}).map(function calledJob([key, value]) {
			return translateJob({ job: recordOf(value), key, leftWhy })
		}),
	)
}

/**
 * The package.json and the CI check job, read together at the working files or at `tree`: at a tree its package.json
 * (else `packageJson`, else the working files'), at the working files `packageJson` when given, else the package's.
 *
 * In a lot (`lotOfWorktree` of `root`) whose source is a package.json it also returns `hookPackageJson` (the manifest
 * with the base branch tip's `dialecte.gate`, its skip kept only for steps the lot cannot run), else `hookFallback`;
 * outside a lot, neither field. A base branch tip's gate this cli refuses is refused, naming the base branch tip,
 * unless `ignoreRefusedTier` is set (a caller that never runs the hook tier): the lot's own source then.
 * A package.json that cannot be read, at the tree or in the working files, throws a `GateConfigError`: another one is
 * never read in its place.
 *
 * @intent read once what every resolution of the gate lists reads
 * @internal
 */
export function readGateSource(params: {
	root: string
	tree?: string
	/** The package.json the caller read already: used at the working files, and at a tree that holds none. */
	packageJson?: PackageJson
	/** A base branch tip's gate this cli refuses leaves the lot's own source, as outside a lot, instead of a refusal. */
	ignoreRefusedTier?: boolean
}): GateSource {
	const { root, tree } = params
	const atTree = tree === undefined ? undefined : manifestAt({ root, revision: tree })
	if (atTree !== undefined && 'unread' in atTree)
		throw new GateConfigError(manifestRefusalOf(atTree))
	const packageJson = atTree?.manifest ?? params.packageJson ?? stepSourceManifestOf({ root })
	const source: GateSource = {
		packageJson,
		checkJob: readCiCheckJob({ root, ...(tree !== undefined && { tree }) }),
	}
	const holdsManifest =
		tree === undefined ? existsSync(join(root, PACKAGE_MANIFEST_FILE)) : atTree !== undefined
	if (!holdsManifest || lotOfWorktree({ cwd: root }) === undefined) return source
	const tier = readHookTier({ root, packageJson })
	if (!('refusal' in tier)) return { ...source, ...tier }
	if (params.ignoreRefusedTier) return source
	throw tier.refusal
}

/**
 * The hook tier of a lot at `root`: the lot's package.json with `dialecte.gate` replaced by the base branch tip's
 * (its `skip` kept only for the steps the lot still cannot run); the reason the lot's own tier stays when there is
 * no base branch, or no package.json at its tip. A tip package.json that cannot be read and a tip gate this cli refuses
 * come back as the refusal naming the base branch tip, never a fallback: a shape the composed gate would hide (a gate or
 * a `skip` that is no object) is checked as found, the rest once composed over the lot.
 */
function readHookTier(params: {
	root: string
	packageJson: PackageJson
}):
	| Pick<GateSource, 'hookPackageJson'>
	| Pick<GateSource, 'hookFallback'>
	| { refusal: GateConfigError } {
	const { root, packageJson } = params
	const base = findBaseBranchRef({ root, packageJson })
	if ('refusal' in base) return { hookFallback: 'no-base-branch' }
	const tip = manifestAt({ root, revision: base.ref })
	if (tip === undefined) return { hookFallback: 'no-package-json' }
	if ('unread' in tip)
		return { refusal: tierRefusalOf({ ref: base.ref, problem: tip.unread.text }) }
	const tipProblem = hiddenShapeProblemOf(tip.manifest.dialecte?.gate)
	if (tipProblem !== undefined)
		return { refusal: tierRefusalOf({ ref: base.ref, problem: tipProblem }) }
	const { skip, ...tipGate } = tip.manifest.dialecte?.gate ?? {}
	const kept = Object.entries(skip ?? {}).filter(function stillUnwired([name]) {
		return [...DEFAULT_GATE_STEPS.fast, ...DEFAULT_GATE_STEPS.full].some(
			(step) => step.name === name && missingNpmScriptOf({ step, packageJson }) !== undefined,
		)
	})
	const hookPackageJson: PackageJson = {
		...packageJson,
		dialecte: {
			...packageJson.dialecte,
			gate: { ...tipGate, ...(kept.length > 0 && { skip: Object.fromEntries(kept) }) },
		},
	}
	const problem = gateProblemOf(hookPackageJson)
	return problem === undefined
		? { hookPackageJson }
		: { refusal: tierRefusalOf({ ref: base.ref, problem }) }
}

/** The refusal of the hook tier read at the base branch tip `ref`. */
function tierRefusalOf(params: { ref: string; problem: string }): GateConfigError {
	return new GateConfigError(fillMessage({ template: GATE_TIER_INVALID, values: params }))
}

/** What is wrong with a tip gate that the composed one would hide: it, or its `skip`, is no object; undefined when nothing is. */
function hiddenShapeProblemOf(gate: unknown): string | undefined {
	if (gate === undefined) return undefined
	const tipGate = recordOf(gate)
	if (tipGate === undefined) return GATE_NOT_AN_OBJECT
	if (tipGate.skip === undefined || recordOf(tipGate.skip) !== undefined) return undefined
	return fillMessage({
		template: INVALID_SKIP,
		values: { key: GATE_SKIP_LABEL, problem: SKIP_PROBLEMS.notAnObject },
	})
}

/** What this cli refuses in the manifest's gate config (`validateGateConfig`); undefined when it can run it. */
function gateProblemOf(packageJson: PackageJson): string | undefined {
	try {
		validateGateConfig(packageJson)
		return undefined
	} catch (error) {
		if (error instanceof GateConfigError) return error.message
		throw error
	}
}

/**
 * A step's command with the cli invocation at its start (`node src/cli.ts`, `npx --no-install dialecte`) rewritten as
 * `dialecte`: it only compares, a step runs as the workflow wrote it.
 *
 * @intent compare a workflow's cli invocation with the gate's own
 * @internal
 */
export function normalizedCliRun(run: string): string {
	for (const invocation of Object.values(CLI_INVOCATIONS))
		if (run === invocation || run.startsWith(`${invocation} `))
			return `${CLI_BIN}${run.slice(invocation.length)}`
	return run
}

/**
 * Whether a command runs the installed cli (`npx --no-install dialecte`, alone or followed by arguments).
 *
 * @intent tell a command that runs the installed cli from one that runs the repository's own
 * @internal
 */
export function runsInstalledCli(run: string): boolean {
	const trimmed = run.trim()
	return (
		trimmed === CLI_INVOCATIONS.installed || trimmed.startsWith(`${CLI_INVOCATIONS.installed} `)
	)
}

/**
 * The cli words of a command (`changelog check` of `dialecte changelog check --base "$BASE"`): its words after
 * `dialecte` up to the first option, the invocation normalized first; undefined when it runs no cli.
 *
 * @intent tell two invocations of the same cli command apart from their options
 * @internal
 */
export function cliWordsOf(run: string): string | undefined {
	const normalized = normalizedCliRun(run.trim())
	if (!SELF_STEP_PATTERN.test(normalized)) return undefined
	const words = normalized.split(/\s+/).slice(1)
	const end = words.findIndex((word) => word.startsWith(OPTION_PREFIX))
	return (end === -1 ? words : words.slice(0, end)).join(' ')
}

/**
 * The steps of one job of the called workflow, keyed `key`: none when its `if` is false, left to CI when it is not
 * read here or when it calls a workflow itself.
 */
function translateJob(params: {
	job: Record<string, unknown> | undefined
	key: string
	leftWhy: string | undefined
}): CiCheckJob {
	const { job, key } = params
	if (job === undefined) return { steps: [], lines: [] }
	const condition = conditionOf(job.if)
	if (condition === false) return { steps: [], lines: [] }
	if (typeof job.uses === 'string') return callingJob({ job, key, uses: job.uses })
	const leftWhy =
		params.leftWhy ?? (typeof condition === 'string' ? conditionReason(condition) : undefined)
	return translateSteps({ steps: job.steps, leftWhy })
}

/** A job that calls the workflow `uses`: no step, its line `left to CI: <job name, else key> (it calls <uses>)`. */
function callingJob(params: {
	job: Record<string, unknown>
	key: string
	uses: string
}): CiCheckJob {
	const { job, key, uses } = params
	return {
		steps: [],
		lines: [
			leftToCiLine({
				name: typeof job.name === 'string' ? job.name : key,
				why: LEFT_TO_CI_REASONS.otherWorkflow.replace('{uses}', () => uses),
			}),
		],
	}
}

/** The jobs' steps and lines, in order. */
function joinJobs(jobs: readonly CiCheckJob[]): CiCheckJob {
	return {
		steps: jobs.flatMap((job) => job.steps),
		lines: jobs.flatMap((job) => job.lines),
	}
}

/**
 * Each step of a job translated (`translateStep`): kept, skipped without a line, or left to CI with its line; a
 * step no skip drops is left to CI with `leftWhy` when the job's own `if` is not read here.
 */
function translateSteps(params: { steps: unknown; leftWhy: string | undefined }): CiCheckJob {
	const steps = Array.isArray(params.steps) ? params.steps : []
	return joinJobs(
		steps.map(function eachStep(value) {
			const translated = translateStep({ step: recordOf(value) ?? {}, leftWhy: params.leftWhy })
			if (translated === undefined) return { steps: [], lines: [] }
			return 'line' in translated
				? { steps: [], lines: [translated.line] }
				: { steps: [translated], lines: [] }
		}),
	)
}

/**
 * One step for a local run of a change request: a `uses` step and a step whose `if` is false skipped (undefined);
 * a step the gate cannot run (another `if`, no one-line run, an expression in its run or in an env value other than
 * `BASE`) left to CI with its line; else the step, its run as written, its plain env values kept, `BASE` read.
 */
function translateStep(params: {
	step: Record<string, unknown>
	leftWhy: string | undefined
}): CiCheckStep | { line: string } | undefined {
	const { step } = params
	if (step.uses !== undefined) return undefined
	const condition = conditionOf(step.if)
	if (condition === false) return undefined
	const name = displayNameOf(step)
	const why =
		params.leftWhy ??
		(typeof condition === 'string' ? conditionReason(condition) : undefined) ??
		runProblemOf(step.run)
	if (why !== undefined) return { line: leftToCiLine({ name, why }) }
	const run = String(step.run).trim()
	const environment: Record<string, string> = {}
	let readsBase = false
	for (const [key, value] of Object.entries(recordOf(step.env) ?? {})) {
		const text = String(value)
		if (!text.includes(EXPRESSION_START)) environment[key] = text
		else if (key === CI_BASE_VARIABLE) readsBase = true
		else
			return {
				line: leftToCiLine({
					name,
					why: LEFT_TO_CI_REASONS.expression.replace('{key}', () => key),
				}),
			}
	}
	return {
		name: stepNameOf({ run, name }),
		run,
		...(Object.keys(environment).length > 0 && { environment }),
		...(readsBase && { readsBase: true as const }),
	}
}

/** Why a step's `run` cannot run here (none, several lines, an expression); undefined for one plain line. */
function runProblemOf(run: unknown): string | undefined {
	if (typeof run !== 'string' || run.trim() === '') return LEFT_TO_CI_REASONS.noRun
	if (run.trim().includes('\n')) return LEFT_TO_CI_REASONS.multiLine
	return run.includes(EXPRESSION_START) ? LEFT_TO_CI_REASONS.runExpression : undefined
}

/**
 * An `if:` for a change request: true when absent, the value of `github.event_name == '<e>'` or `!= '<e>'` for the
 * change request's event, else the expression itself (CI's to compute).
 */
function conditionOf(value: unknown): boolean | string {
	if (value === undefined || value === null) return true
	if (typeof value === 'boolean') return value
	const text = String(value).trim()
	const expression = (WRAPPED_EXPRESSION_PATTERN.exec(text)?.[1] ?? text).trim()
	const matched = EVENT_CONDITION_PATTERN.exec(expression)
	if (matched === null) return expression
	const [, operator, event] = matched
	return operator === '==' ? event === LOCAL_EVENT : event !== LOCAL_EVENT
}

/** Why a step under an `if` not read here is left to CI. */
function conditionReason(expression: string): string {
	return LEFT_TO_CI_REASONS.condition.replace('{expression}', () => expression)
}

/** The name of a kept step: its npm script, else its cli words, else the workflow's name of it. */
function stepNameOf(params: { run: string; name: string }): string {
	return NPM_RUN_PATTERN.exec(params.run)?.[1] ?? cliWordsOf(params.run) ?? params.name
}

/** A step as a line names it: its `name`, else its `run`, else its `uses`. */
function displayNameOf(step: Record<string, unknown>): string {
	for (const value of [step.name, step.run, step.uses])
		if (typeof value === 'string' && value.trim() !== '') return value.trim()
	return CI_CHECK_JOB
}

/**
 * `left to CI: <name> (<why>)`: a step of the CI check job the gate does not run, said under its steps.
 *
 * @intent say which CI check step a local run leaves to CI, and why
 * @internal
 */
export function leftToCiLine(params: { name: string; why: string }): string {
	return LEFT_TO_CI_LINE.replace('{name}', () => params.name).replace('{why}', () => params.why)
}

/** No step, and the line naming the workflow file that is no YAML. */
function unreadableJob(file: string): CiCheckJob {
	return { steps: [], lines: [CHECK_JOB_UNREADABLE_LINE.replace('{file}', () => file)] }
}

/**
 * The workflow at `path` (under the package root) at the working files or at `tree`: undefined when there is no such
 * file, `unreadable` when it is no YAML.
 */
function readWorkflow(params: {
	root: string
	tree?: string
	path: string
}): Record<string, unknown> | 'unreadable' | undefined {
	const text = readText(params)
	if (text === undefined) return undefined
	try {
		return recordOf(parse(text, YAML_READ_OPTIONS))
	} catch {
		// no YAML: said on its line, never a step
		return 'unreadable'
	}
}

/** The text of `path` under the package root, at the working files or at `tree`; undefined when absent. */
function readText(params: { root: string; tree?: string; path: string }): string | undefined {
	const { root, tree, path } = params
	if (tree !== undefined)
		return readFilesAtRevision({ root, revision: tree, files: [path] }).get(path)
	const file = join(root, path)
	return existsSync(file) ? readFileSync(file, 'utf8') : undefined
}

/** The package.json of the package at `root` as `revision` (a tree or a commit) holds it, or why it cannot be read; undefined when it holds none. */
function manifestAt(params: { root: string; revision: string }): ManifestText | undefined {
	const { root, revision } = params
	const text = readText({ root, tree: revision, path: PACKAGE_MANIFEST_FILE })
	return text === undefined
		? undefined
		: manifestOfText({ text, path: `${revision}:${PACKAGE_MANIFEST_FILE}` })
}

/** The manifest the gate lists of the working files at `root` come from (`readStepSource`); its refusal throws a `GateConfigError`. */
function stepSourceManifestOf(params: { root: string }): PackageJson {
	const source = readStepSource(params.root)
	if ('refusal' in source) throw new GateConfigError(source.refusal)
	return source.packageJson
}

/** A value as a plain object, or undefined. */
function recordOf(value: unknown): Record<string, unknown> | undefined {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: undefined
}
