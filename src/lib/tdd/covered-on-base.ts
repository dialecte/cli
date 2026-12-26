/**
 * What a case the lot base ran (a revised case, or a covered red whose test code changed around it) is judged:
 * red there is a red flagged `red on base`; passing there, or a run that proves nothing, is refused; a case the base
 * cannot judge is recorded `revised` when an exact entry names it (design RDB-1a D8), else refused naming that route.
 */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { shellWord } from '../shell-quote.ts'
import { lastRedReceiptOf } from './accept-evidence.ts'
import { caseLabel, isCaseForm } from './case-id.ts'
import { outdatingFreezeOf } from './case-status.ts'
import { firstLine } from './classify-failure.ts'
import { coveringRevisionOf, findCaseEntry } from './lot-declaration.ts'
import {
	BASE_CANNOT_JUDGE_ROUTE,
	PASSES_ON_BASE_TOO,
	PASSES_ON_BASE_TOO_AFTER_RED,
	PROOF_KINDS,
	PROVES_NOTHING,
	RED_ON_BASE_FLAG,
	TEST_CODE_CHANGED_AFTER_GREEN,
	TEST_CODE_CHANGED_AFTER_GREEN_DETAIL,
	TEST_CODE_CHANGED_DETAIL,
	TEST_CODE_CHANGED_SINCE_RED,
	UNNAMED_LOT,
} from './tdd.constants.ts'

import type { BaseRedVerdict } from './base-red.types.ts'
import type { LotCaseEntry, RedJudgement, RunCase, TddContext, TddReceipt } from './tdd.types.ts'

/**
 * The entry that covers a red case awaiting its green whose test code changed around it: the exact entry naming the
 * case, else a file or glob entry naming its test file or one of the changed test-code files. Undefined when none.
 */
export function coveringEntryOf(params: {
	testCase: RunCase
	revisions: readonly LotCaseEntry[]
	changedTestCode: readonly string[]
}): LotCaseEntry | undefined {
	const named = findCaseEntry({
		entries: params.revisions,
		testCase: params.testCase,
		list: 'revised',
	})
	return named && isCaseForm(named.case) ? named : coveringRevisionOf(params)
}

/**
 * The files a sibling's red run froze after the case's proof red that outdate it (design D4, J14b/J14c): none when the
 * case's last counted proof is no red, or no freeze outdated it.
 */
export function outdatedFilesOf(params: {
	context: TddContext
	testCase: RunCase
	/** The case's counted receipts, oldest first. */
	counted: readonly TddReceipt[]
	dependencies: readonly string[]
}): readonly string[] {
	const proof = params.counted.filter((receipt) => PROOF_KINDS.includes(receipt.kind)).at(-1)
	if (proof?.kind !== 'red' || proof.caseHash !== params.testCase.caseHash) return []
	return (
		outdatingFreezeOf({
			root: params.context.root,
			entries: params.context.ledger.entries,
			counted: params.counted,
			proof,
			file: params.testCase.file,
			dependencies: params.dependencies,
		})?.files ?? []
	)
}

/**
 * The refusal of a passing case whose test code changed after its proof and that no entry covers: it names the changed
 * files and, without a green, the route to a revision judged on the lot base (a run with no lot names none); with a
 * green, that a revision does not judge it again. The receipt keeps the reason.
 */
export function testCodeChangedRefusal(params: {
	testCase: RunCase
	files: readonly string[]
	lot: string | undefined
	afterGreen: boolean
}): RedJudgement {
	const { testCase, afterGreen } = params
	const reason = afterGreen ? TEST_CODE_CHANGED_AFTER_GREEN : TEST_CODE_CHANGED_SINCE_RED
	const files = params.files.join(', ')
	const detail = afterGreen
		? fillMessage({ template: TEST_CODE_CHANGED_AFTER_GREEN_DETAIL, values: { reason, files } })
		: params.lot === undefined
			? reason
			: fillMessage({
					template: TEST_CODE_CHANGED_DETAIL,
					values: { reason, files, lot: params.lot, case: shellWord(caseLabel(testCase)) },
				})
	return { testCase, kind: 'refused', detail, reason, flags: [] }
}

/**
 * The judgement of a case from what it did on the base. `covering` is the entry that sent a covered red case there,
 * with the lot's name for the route a refusal names: a verdict the base cannot judge is then `revised` under an exact
 * entry, refused naming the exact-entry route under a file or glob entry.
 */
export function coveredVerdictOf(params: {
	testCase: RunCase
	verdict: BaseRedVerdict
	context: TddContext
	covering?: { entry: LotCaseEntry; lot: string | undefined }
}): RedJudgement {
	const { testCase, verdict, context, covering } = params
	if (verdict.kind === 'passes') {
		// a base other than the lot's may already hold the code: passing there is no base verdict, it proves nothing
		// a red receipt of the case, at any case hash, leaves an accept no evidence: only a new red proves it then
		const reason = !context.atLotBase
			? PROVES_NOTHING
			: lastRedReceiptOf({
						ledger: context.ledger,
						testCase: { file: testCase.file, name: testCase.name, project: testCase.project },
						retired: context.retired,
				  }) === undefined
				? PASSES_ON_BASE_TOO
				: PASSES_ON_BASE_TOO_AFTER_RED
		return {
			testCase,
			kind: 'refused',
			detail: reason,
			reason,
			flags: [],
			...(context.atLotBase && { onLotBase: true as const }),
			...overlayFieldsOf(verdict),
		}
	}
	if (verdict.kind === 'refused') {
		if (verdict.cannotJudge && covering && isCaseForm(covering.entry.case))
			return {
				testCase,
				kind: 'revised',
				detail: covering.entry.reason,
				reason: covering.entry.reason,
				flags: [],
				...(verdict.evidence && { evidence: verdict.evidence }),
			}
		const reason =
			verdict.cannotJudge && covering
				? cannotJudgeReasonOf({
						reason: verdict.reason,
						testCase,
						lot: covering.lot ?? UNNAMED_LOT,
					})
				: verdict.reason
		return {
			testCase,
			kind: 'refused',
			detail: reason,
			reason,
			flags: [],
			...(verdict.evidence && { evidence: verdict.evidence }),
			...(context.atLotBase && !verdict.timedOut && { onLotBase: true as const }),
		}
	}
	return {
		testCase,
		kind: 'red',
		detail: `${verdict.failure.kind}: ${firstLine(verdict.failure.message)}`,
		message: verdict.failure.message,
		flags: [RED_ON_BASE_FLAG],
		productionHash: verdict.productionHash,
		...overlayFieldsOf(verdict),
	}
}

/** The reason of a case the base cannot run, followed by the exact-entry route. */
export function cannotJudgeReasonOf(params: {
	reason: string
	testCase: RunCase
	lot: string
}): string {
	const route = fillMessage({
		template: BASE_CANNOT_JUDGE_ROUTE,
		values: { lot: params.lot, case: shellWord(caseLabel(params.testCase)) },
	})
	return `${params.reason}; ${route}`
}

/** The laid-over files a base verdict or a judgement names, with the modified ones among them, as the fields of a judgement or a receipt; none for a refusal without. */
export function overlayFieldsOf(source: BaseRedVerdict | RedJudgement | undefined): {
	overlaid?: string[]
	overlaidAdditive?: string[]
} {
	if (!source || !('overlaid' in source) || !source.overlaid) return {}
	return {
		overlaid: source.overlaid,
		...(source.overlaidAdditive && { overlaidAdditive: source.overlaidAdditive }),
	}
}
