/** The gate's `tdd` step: the receipts of the change's test cases (`checkTddReceipts`) as a step result. */
import { checkTddReceipts } from '../tdd/check-tdd-receipts.ts'
import { NOTHING_CHANGED_SINCE_RED, TDD_STEP } from '../tdd/tdd.constants.ts'
import { THROWAWAY_TDD_NOTE } from './changed-from.constants.ts'
import {
	HOOK_TDD_GREEN_AGAIN_LINE,
	HOOK_TDD_PROVEN_STATUSES,
	HOOK_TDD_REFUSED_LINE,
} from './hook-tdd.constants.ts'
import { TDD_STEP_REFUSED_REASON } from './tdd-step.constants.ts'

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
	const result = failRefusedCases({ check, result: tddStepResultOf(check) })
	return lot && !own ? withThrowawayNote(result) : result
}

/**
 * `result`, failed when a closed case of a passed `check` was refused at its last run at its test file, but for
 * `nothing in production changed since red` (the case passed). The hook judges this itself (`listStaleCases`).
 */
function failRefusedCases(params: { check: TddCheck; result: StepResult }): StepResult {
	const { check, result } = params
	if (result.status !== 'passed') return result
	const refused = (check.cases ?? []).filter(function isRefused(judged) {
		if (!HOOK_TDD_PROVEN_STATUSES.includes(judged.status) || judged.skippedAsWritten) return false
		const lastRun = check.proofs?.get(judged.label)?.lastRun
		return lastRun?.kind === 'refused' && lastRun.reason !== NOTHING_CHANGED_SINCE_RED
	})
	if (refused.length === 0) return result
	// the passing note no longer stands
	const { note: _passedNote, ...judged } = result
	return {
		...judged,
		status: 'failed',
		reason: TDD_STEP_REFUSED_REASON.replace('{count}', () => String(refused.length)),
		tail: [
			...refused.map(({ label }) => HOOK_TDD_REFUSED_LINE.replace('{label}', () => label)),
			HOOK_TDD_GREEN_AGAIN_LINE,
		].join('\n'),
	}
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
