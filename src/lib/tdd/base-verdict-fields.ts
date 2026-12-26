/**
 * What a verdict of a run on the base records for a case: one map per writer (the ran-green cases of a red run, and the
 * revised or covered cases), so a later reader of the same verdict gives it the same reason and mark.
 */
import { overlayFieldsOf } from './covered-on-base.ts'
import {
	BASE_CANNOT_JUDGE,
	PASSES_ON_BASE_TOO,
	PASSES_ON_BASE_TOO_AFTER_RED,
	PASSES_ON_LOT_BASE,
	PROVES_NOTHING,
	RED_ON_BASE_FLAG,
	WRITTEN_AFTER_CODE,
} from './tdd.constants.ts'

import type { BaseRedVerdict } from './base-red.types.ts'
import type { BaseVerdictFields, RanGreenVerdictFields } from './base-verdict-fields.types.ts'

/** The fields of a case that ran green, from its verdict on the lot base. */
export function ranGreenVerdictFieldsOf(params: {
	verdict: BaseRedVerdict | undefined
}): RanGreenVerdictFields {
	const { verdict } = params
	const reason =
		verdict?.kind === 'passes'
			? PASSES_ON_LOT_BASE
			: verdict?.kind === 'red'
				? WRITTEN_AFTER_CODE
				: BASE_CANNOT_JUDGE.replace('{outcome}', () => verdict?.reason ?? 'no verdict')
	return {
		kind: 'refused',
		reason,
		// a run killed at its bound judged nothing: never base evidence for lot accept
		...(!(verdict?.kind === 'refused' && verdict.timedOut) && { onLotBase: true as const }),
		...overlayFieldsOf(verdict),
	}
}

/** The fields of a revised case no entry covers, from its verdict on the base. */
export function revisedVerdictFieldsOf(params: {
	verdict: BaseRedVerdict
	atLotBase: boolean
	/** The case holds a red receipt: passing on the base leaves it no accept. */
	afterRed: boolean
}): BaseVerdictFields {
	const { verdict, atLotBase, afterRed } = params
	if (verdict.kind === 'passes') {
		// a base other than the lot's may already hold the code: passing there is no base verdict, it proves nothing
		// a red receipt of the case, at any case hash, leaves an accept no evidence: only a new red proves it then
		const reason = !atLotBase
			? PROVES_NOTHING
			: afterRed
				? PASSES_ON_BASE_TOO_AFTER_RED
				: PASSES_ON_BASE_TOO
		return {
			kind: 'refused',
			reason,
			...(atLotBase && { onLotBase: true as const }),
			...overlayFieldsOf(verdict),
		}
	}
	if (verdict.kind === 'refused')
		return {
			kind: 'refused',
			reason: verdict.reason,
			...(atLotBase && !verdict.timedOut && { onLotBase: true as const }),
		}
	return {
		kind: 'red',
		message: verdict.failure.message,
		flags: [RED_ON_BASE_FLAG],
		productionHash: verdict.productionHash,
		...overlayFieldsOf(verdict),
	}
}

/** The reason is one the ran-green map writes, a routed one too. */
export function isRanGreenReason(params: { reason: string }): boolean {
	const { reason } = params
	const [cannotJudgePrefix] = BASE_CANNOT_JUDGE.split('{outcome}')
	return (
		reason === PASSES_ON_LOT_BASE ||
		reason === WRITTEN_AFTER_CODE ||
		reason.startsWith(cannotJudgePrefix)
	)
}
