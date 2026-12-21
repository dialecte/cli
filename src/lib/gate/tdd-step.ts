/** The gate's `tdd` step: the receipts of the change's test cases (`checkTddReceipts`) as a step result. */
import { checkTddReceipts } from '../tdd/check-tdd-receipts.ts'
import { TDD_STEP } from '../tdd/tdd.constants.ts'
import { THROWAWAY_TDD_NOTE } from './changed-from.constants.ts'

import type { PackageJson } from '../package-json.types.ts'
import type { TddBase, TddCheck } from '../tdd/tdd.types.ts'
import type { FastLotBase } from './changed-from.types.ts'
import type { StepResult } from './gate.types.ts'

/**
 * The receipts of the change's test cases: from the lot base when `measureLot` (`--full`, `--release`, the hook;
 * `base` when the gate resolved it already), from where HEAD left `ref` with `--base`, else (`--fast`) the uncommitted
 * work from HEAD. A `--fast` run in a lot (`lot`, from `fastLotBaseOf`): in the lot's own worktree it measures the lot
 * from its base as `--full` does; a lot base it cannot read fails the step; in a review throwaway (no ledger of the
 * lot's receipts) it judges the uncommitted work as before and says so.
 */
export async function runTddStep(params: {
	cwd: string
	packageJson: PackageJson
	ref: string | undefined
	measureLot: boolean
	/** The gate's own base when it is the lot base: the step measures from it, resolving none. */
	base?: TddBase
	/** How a `--fast` run measures the lot; undefined: as `measureLot` and `base` say. */
	lot?: FastLotBase
}): Promise<StepResult> {
	const { lot } = params
	if (lot && 'failure' in lot) return tddStepResultOf({ status: 'failed', reason: lot.failure })
	const own = lot?.own === true
	const check = await checkTddReceipts({
		root: params.cwd,
		packageJson: params.packageJson,
		ref: params.ref,
		measureLot: params.measureLot || own,
		...(own && lot ? { base: lot.lotBase } : params.base && { base: params.base }),
	})
	const result = tddStepResultOf(check)
	return lot && !own ? withThrowawayNote(result) : result
}

/** `result` with the note saying a review throwaway judges its uncommitted work only. */
function withThrowawayNote(result: StepResult): StepResult {
	return { ...result, note: [result.note, THROWAWAY_TDD_NOTE].filter(Boolean).join('  ') }
}

/** The step result of a tdd judgement: its whole-branch base line (unless skipped) before its evidence lines. */
export function tddStepResultOf(check: TddCheck): StepResult {
	// the whole-branch base under the step's line (a skipped step measured nothing from it)
	const details = [
		...(check.baseNote && check.status !== 'skipped' ? [check.baseNote] : []),
		...(check.details ?? []),
	]
	return {
		step: TDD_STEP,
		status: check.status,
		counts: {},
		restored: [],
		...(check.reason && { reason: check.reason }),
		...(check.note && { note: check.note }),
		...(check.lines?.length && { tail: check.lines.join('\n') }),
		...(details.length && { details }),
		...(check.cases && { cases: check.cases }),
		...(check.moved?.length && { moved: check.moved }),
		...(check.duplicates?.length && { duplicates: check.duplicates }),
	}
}
