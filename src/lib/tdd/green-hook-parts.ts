/**
 * The parts of a whole `tdd green` (WLK-G): in a lot's own worktree the package's declared `dialecte.gate.hook` list
 * runs through the gate's own step machinery before any case is judged; the passing
 * run is stored as the record `gate --hook` writes (mode `hook-gate`), so the commit hook answers from it.
 */
import { readGateSource } from '../ci/local-check-steps.ts'
import { hashHookGateCommand, readTreeKey } from '../gate-records/check-key.ts'
import {
	HOOK_GATE_RECORD_MODE,
	RULES_STEP_PATTERN,
} from '../gate-records/gate-records.constants.ts'
import {
	draftGateRecord,
	gateRecordPathsOf,
	writeGateRecord,
} from '../gate-records/gate-records.ts'
import { resolveGateStore, withGateSequence } from '../gate-records/gate-sequence.ts'
import { computeStateTree } from '../gate-records/state-hash.ts'
import { hashGateStep } from '../gate-records/step-reuse.ts'
import { readEmptyTree, resolveGateBase } from '../gate/gate-base.ts'
import { GATE_FAILED_TAIL_LINE } from '../gate/gate-config.constants.ts'
import {
	applyGateBase,
	GateConfigError,
	needsBase,
	listHookTestSteps,
	resolveGateSteps,
	resolveHookSteps,
} from '../gate/gate-config.ts'
import { runGateSteps } from '../gate/run-gate.ts'
import { renderStepLines } from '../gate/step-line.ts'
import { readStepSource } from '../gate/step-source.ts'
import { readHeadOrNone } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readPackageJson } from '../package-json.ts'
import { joinedOf, textOf } from '../print/print.ts'
import { childLinesOf, relayedTextOf } from '../print/relayed.ts'
import { checkInstallMatchesTree } from '../worktree/tree-install.ts'
import { namesOwnFilesOnly } from './failing-files.ts'
import { GREEN_HOOK_PARTS_TEXTS } from './green-hook-parts.constants.ts'

import type { CommandResult } from '../command-result.types.ts'
import type { GateStep } from '../gate/gate-config.types.ts'
import type { StepResult } from '../gate/gate.types.ts'
import type { PrintedText } from '../print/print.types.ts'
import type { GreenHookParts, GreenHookPlan, GreenHookRun } from './green-hook-parts.types.ts'
import type { PackageDeclaration } from './package-declaration.types.ts'

/**
 * The parts a whole `tdd green` runs in the lot's own worktree `root`: none when a file or case is named, outside a lot's
 * own worktree (`inLot`), with no declared `dialecte.gate.hook` list or an empty one; refused
 * with the gate's config error when the declared list does not validate.
 *
 * The steps that count tests are left out: the green is judging the tests itself.
 *
 * @intent tell which hook-tier steps a whole green runs first
 * @internal
 */
export function planGreenHookParts(params: {
	root: string
	/** True for a green naming a test file or a case. */
	narrowed: boolean
	/** True in a lot's own worktree. */
	inLot: boolean
}): GreenHookPlan {
	if (params.narrowed || !params.inLot) return { kind: 'none' }
	return planHookParts({ root: params.root, verb: 'green', select: everyListedStep })
}

/**
 * The parts a `tdd red` runs in the lot's own worktree `root`, whole or naming a file: of the declared hook list, the
 * step named `check` and the step that runs the rules; none otherwise, as for a green.
 *
 * @intent tell which hook-tier steps a red runs before it freezes the tests
 * @internal
 */
export function planRedHookParts(params: {
	root: string
	/** True in a lot's own worktree. */
	inLot: boolean
}): GreenHookPlan {
	if (!params.inLot) return { kind: 'none' }
	return planHookParts({ root: params.root, verb: 'red', select: checkAndRulesSteps })
}

/** A green runs each step of the list. */
function everyListedStep(steps: GateStep[]): GateStep[] {
	return steps
}

/** A red runs the package's own check and rules: the CI job's steps judge finished work. */
function checkAndRulesSteps(steps: GateStep[]): GateStep[] {
	return steps.filter(
		(step) => !step.fromCi && (step.name === 'check' || RULES_STEP_PATTERN.test(step.run)),
	)
}

function planHookParts(params: {
	root: string
	verb: GreenHookParts['verb']
	select: (steps: GateStep[]) => GateStep[]
}): GreenHookPlan {
	const { root, verb } = params
	const stepSource = readStepSource(root)
	if ('refusal' in stepSource) return { kind: 'none' }
	try {
		const source = readGateSource({ root, packageJson: stepSource.packageJson })
		const packageJson = source.hookPackageJson ?? source.packageJson
		if (packageJson.dialecte?.gate?.hook === undefined) return { kind: 'none' }
		const declared = resolveHookSteps({ source })
		const countingSteps = listHookTestSteps(declared)
		const hookSteps = params.select(declared.filter((step) => !countingSteps.includes(step)))
		return hookSteps.length === 0
			? { kind: 'none' }
			: { kind: 'parts', parts: { verb, source, packageJson, hookSteps } }
	} catch (error) {
		if (!(error instanceof GateConfigError)) throw error
		return {
			kind: 'refused',
			result: {
				exitCode: 1,
				output: textOf([
					fillMessage({
						template: GREEN_HOOK_PARTS_TEXTS.refused,
						values: { verb, reason: error.message },
					}),
				]),
			},
		}
	}
}

/**
 * Runs the parts at the lot base as the hook does (scoped steps select against it, a base-reading step gets it). A
 * failed part ends the green with its lines; a passing run prints nothing. A passing run on the unchanged working
 * tree is stored as a `hook-gate` record keyed like the hook's (tree, lock, linked, command hash, step hashes at the base).
 * A red's parts are some of the list, so it stores none.
 *
 * @intent run the hook tier's non-test steps before a whole green judges its cases
 * @internal
 */
export async function runGreenHookParts(params: {
	root: string
	plan: GreenHookParts
	/**
	 * Set at a red whose production no whole green proved: each step runs on its own, and one that fails refuses only
	 * when it names the writer's own files alone, against the tree `endTree` of the last implementer or fixer.
	 */
	unproven?: { endTree: string | undefined; declaration: PackageDeclaration }
}): Promise<GreenHookRun> {
	const { root } = params
	const { source, packageJson, hookSteps } = params.plan
	// the full list only keys a green's record: a red reads neither it nor a base for its sake
	const fullSteps = params.plan.verb === 'green' ? resolveGateSteps({ source, mode: 'full' }) : []
	const resolved = needsBase([...fullSteps, ...hookSteps]) ? resolveGateBase({ root }) : undefined
	if (resolved !== undefined && 'refusal' in resolved)
		return { passed: false, result: { exitCode: 1, output: textOf([resolved.refusal]) } }
	const gateBase = resolved?.commit
	const tree = computeStateTree(root)
	const based = applyGateBase({ steps: hookSteps, base: gateBase, emptyTree: readEmptyTree(root) })
	const scope = resolved && needsBase(hookSteps) ? { base: resolved.commit, tree } : undefined
	const run = { root, packageJson, ...(scope && { scope }) }
	if (params.unproven)
		return runEachOnItsOwn({
			...run,
			steps: based.steps,
			lines: based.lines,
			...params.unproven,
		})
	const results = await runGateSteps({ ...run, steps: based.steps })
	const failed = results.find((result) => result.status === 'failed')
	if (failed !== undefined)
		return {
			passed: false,
			result: failureOf({
				failed,
				results,
				lines: based.lines,
				wayOut: wayOutOf({ root, verb: params.plan.verb, step: failed.step.name }),
			}),
		}
	const stored =
		params.plan.verb === 'green' &&
		readHeadOrNone(root) !== undefined &&
		computeStateTree(root) === tree &&
		checkInstallMatchesTree({ root, tree }) === undefined
	if (stored) {
		const drafted = draftGateRecord({
			root,
			mode: HOOK_GATE_RECORD_MODE,
			results,
			key: {
				tree,
				...readTreeKey({ root, tree }),
				commandHash: hashHookGateCommand({ source, gateBase }),
			},
			stepHashes: new Map(
				hookSteps.map((step) => [step.name, hashGateStep({ root, step, gateBase })]),
			),
		})
		const store = resolveGateStore({ root, lotWorktree: true })
		// a record the store or the hold refuses is not kept: the commit hook then runs its own steps, it never trusts one
		if (drafted !== undefined && !('refused' in store))
			withGateSequence({
				store,
				run: (held) => writeGateRecord({ held, paths: gateRecordPathsOf(root), ...drafted }),
			})
	}
	return { passed: true }
}

/** One run a step, so that no failing step hides the next: each is shown, and judged by the files it names. */
async function runEachOnItsOwn(
	params: Omit<Parameters<typeof runGateSteps>[0], 'steps'> & {
		steps: GateStep[]
		lines: readonly string[]
		endTree: string | undefined
		declaration: PackageDeclaration
	},
): Promise<GreenHookRun> {
	const { steps, lines, endTree, declaration, ...run } = params
	const { root } = run
	const shown: PrintedText[] = []
	const forgiven: string[] = []
	let refused = false
	for (const step of steps) {
		const results = await runGateSteps({ ...run, steps: [step] })
		const failed = results.find((result) => result.status === 'failed')
		if (failed === undefined) continue
		const rules = RULES_STEP_PATTERN.test(failed.step.run)
		const own = namesOwnFilesOnly({
			root,
			endTree,
			tail: failed.tail ?? '',
			rules,
			declaration,
		})
		const wayOut = own ? wayOutOf({ root, verb: 'red', step: failed.step.name }) : []
		shown.push(failureOf({ failed, results, lines: [], wayOut }).output)
		if (own) refused = true
		else forgiven.push(failed.step.name)
	}
	const output = joinedOf([...(lines.length > 0 ? [textOf([...lines])] : []), ...shown])
	if (refused) return { passed: false, result: { exitCode: 1, output } }
	if (forgiven.length === 0) return { passed: true }
	return { passed: true, forgiven: { steps: forgiven, output } }
}

/**
 * The lines under a failed step: at a red, that nothing ran and how to go on; for a failed check step of a package
 * with a `format:fix` script, that script.
 */
function wayOutOf(params: { root: string; verb: GreenHookParts['verb']; step: string }): string[] {
	const { root, verb, step } = params
	const texts = GREEN_HOOK_PARTS_TEXTS
	const red =
		verb === 'red'
			? [fillMessage({ template: texts.redFailed, values: { step } }), texts.redRoute]
			: []
	const formats = step === 'check' && readPackageJson(root).scripts?.['format:fix'] !== undefined
	return formats ? [...red, texts.format] : red
}

/** The refusal of a run whose part `failed`: the steps' lines, the failed step's last lines as the hook prints them, then the way out. */
function failureOf(params: {
	failed: StepResult
	results: readonly StepResult[]
	lines: readonly string[]
	wayOut: string[]
}): CommandResult {
	const { failed, wayOut } = params
	const own = textOf([
		...params.lines,
		...params.results.flatMap((result) => renderStepLines(result)),
		...(failed.tail ? [GATE_FAILED_TAIL_LINE.replace('{step}', failed.step.name)] : []),
	])
	const relayed = failed.tail ? joinedOf([own, relayedTextOf(childLinesOf(failed.tail))]) : own
	return {
		exitCode: 1,
		output: wayOut.length === 0 ? relayed : joinedOf([relayed, textOf(wayOut)]),
	}
}
