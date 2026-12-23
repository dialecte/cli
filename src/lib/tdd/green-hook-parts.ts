/**
 * The parts of a whole `tdd green` (WLK-G): in a lot's own worktree the package's declared `dialecte.gate.hook` list
 * runs through the gate's own step machinery before any case is judged; the passing
 * run is stored as the record `gate --hook` writes (mode `hook-gate`), so the commit hook answers from it.
 */
import { readGateSource } from '../ci/local-check-steps.ts'
import { hashHookGateCommand, readTreeKey } from '../gate-records/check-key.ts'
import { HOOK_GATE_RECORD_MODE } from '../gate-records/gate-records.constants.ts'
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
import { joinedOf, textOf } from '../print/print.ts'
import { childLinesOf, relayedTextOf } from '../print/relayed.ts'
import { checkInstallMatchesTree } from '../worktree/tree-install.ts'
import { GREEN_HOOK_PARTS_TEXTS } from './green-hook-parts.constants.ts'

import type { CommandResult } from '../command-result.types.ts'
import type { StepResult } from '../gate/gate.types.ts'
import type { GreenHookParts, GreenHookPlan, GreenHookRun } from './green-hook-parts.types.ts'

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
	const stepSource = readStepSource(params.root)
	if ('refusal' in stepSource) return { kind: 'none' }
	try {
		const source = readGateSource({ root: params.root, packageJson: stepSource.packageJson })
		const packageJson = source.hookPackageJson ?? source.packageJson
		if (packageJson.dialecte?.gate?.hook === undefined) return { kind: 'none' }
		const declared = resolveHookSteps({ source })
		const countingSteps = listHookTestSteps(declared)
		const hookSteps = declared.filter((step) => !countingSteps.includes(step))
		return hookSteps.length === 0
			? { kind: 'none' }
			: { kind: 'parts', parts: { source, packageJson, hookSteps } }
	} catch (error) {
		if (!(error instanceof GateConfigError)) throw error
		return {
			kind: 'refused',
			result: {
				exitCode: 1,
				output: textOf([
					fillMessage({
						template: GREEN_HOOK_PARTS_TEXTS.refused,
						values: { reason: error.message },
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
 *
 * @intent run the hook tier's non-test steps before a whole green judges its cases
 * @internal
 */
export async function runGreenHookParts(params: {
	root: string
	plan: GreenHookParts
}): Promise<GreenHookRun> {
	const { root } = params
	const { source, packageJson, hookSteps } = params.plan
	const fullSteps = resolveGateSteps({ source, mode: 'full' })
	const resolved = needsBase([...fullSteps, ...hookSteps]) ? resolveGateBase({ root }) : undefined
	if (resolved !== undefined && 'refusal' in resolved)
		return { passed: false, result: { exitCode: 1, output: textOf([resolved.refusal]) } }
	const gateBase = resolved?.commit
	const tree = computeStateTree(root)
	const based = applyGateBase({ steps: hookSteps, base: gateBase, emptyTree: readEmptyTree(root) })
	const results = await runGateSteps({
		root,
		steps: based.steps,
		packageJson,
		...(resolved && needsBase(hookSteps) && { scope: { base: resolved.commit, tree } }),
	})
	const failed = results.find((result) => result.status === 'failed')
	if (failed !== undefined)
		return { passed: false, result: failureOf({ failed, results, lines: based.lines }) }
	const stored =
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

/** The refusal of a green whose part `failed`: the steps' lines, then the failed step's last lines as the hook prints them. */
function failureOf(params: {
	failed: StepResult
	results: readonly StepResult[]
	lines: readonly string[]
}): CommandResult {
	const { failed } = params
	const own = textOf([
		...params.lines,
		...params.results.flatMap((result) => renderStepLines(result)),
		...(failed.tail ? [GATE_FAILED_TAIL_LINE.replace('{step}', failed.step.name)] : []),
	])
	return {
		exitCode: 1,
		output: failed.tail ? joinedOf([own, relayedTextOf(childLinesOf(failed.tail))]) : own,
	}
}
