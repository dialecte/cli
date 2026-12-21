/** The fast gate's measure of a lot from its base: which base, and which changed-only steps run from it. */
import { readHeadOrNone } from '../git.ts'
import { storeLotOf } from '../rules-base.ts'
import { resolveTddBase } from '../tdd/tdd-base.ts'
import { testsRecordFolderOf } from '../tdd/tests-record.ts'
import { UNCOMMITTED_ONLY_NOTE } from './changed-from.constants.ts'
import { withoutChangedWord } from './owed-keys.ts'
import { isVitestTestStep } from './step-projects.ts'

import type {
	ChangedFromRunsParams,
	ChangedRun,
	FastLotBase,
	FastLotBaseParams,
} from './changed-from.types.ts'
import type { GateStep } from './gate-config.types.ts'

/**
 * How a fast run measures the lot: its base and whether the run is in the lot's own worktree (its tdd ledger is there)
 * or in a review throwaway; a failure when the base or the store cannot be read. Undefined outside a store lot and
 * when the lot base is HEAD: today's run.
 */
export function fastLotBaseOf(params: FastLotBaseParams): FastLotBase | undefined {
	const { cwd } = params
	try {
		if (storeLotOf({ root: cwd }) === undefined) return undefined
		const lotBase =
			params.gateBase ??
			resolveTddBase({
				root: cwd,
				packageJson: params.packageJson,
				...(params.ref !== undefined && { ref: params.ref }),
			})
		if ('failure' in lotBase) return { failure: lotBase.failure }
		if (lotBase.commit === readHeadOrNone(cwd)) return undefined
		const found = testsRecordFolderOf({ cwd })
		if (found !== undefined && 'warning' in found) return { failure: found.warning }
		return { lotBase, own: found !== undefined }
	} catch (error) {
		return { failure: (error as Error).message }
	}
}

/**
 * What each changed-only step of `steps` runs as, by step: a vitest step whose command takes the base after
 * `--changed` runs with `commit`; any other is run as written and says it measures the uncommitted work only. A step
 * that is not changed-only has no entry.
 */
export function changedFromRunsOf(
	params: ChangedFromRunsParams,
): ReadonlyMap<GateStep, ChangedRun> {
	const { packageJson, commit } = params
	return new Map(
		params.steps
			.filter((step) => step.changedOnly === true)
			.map(function runOf(step): [GateStep, ChangedRun] {
				const stripped = isVitestTestStep({ step, packageJson })
					? withoutChangedWord({ run: step.run })
					: undefined
				return [
					step,
					stripped && 'run' in stripped
						? { run: `${stripped.run} --changed ${commit}` }
						: { note: UNCOMMITTED_ONLY_NOTE },
				]
			}),
	)
}

/** The step as a run measuring the lot runs it: rebased onto the lot base when its command allows it, as written otherwise. */
export function rebasedStepOf(params: {
	step: GateStep
	changedRuns: ReadonlyMap<GateStep, ChangedRun> | undefined
}): GateStep {
	const changed = params.changedRuns?.get(params.step)
	return changed && 'run' in changed ? { ...params.step, run: changed.run } : params.step
}
