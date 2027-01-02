/** What the lot base answered for a case recorded `revised`: what its receipt keeps and the one place for its words. */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { lastInvalidatingFreeze } from './case-status.ts'
import { firstLine } from './classify-failure.ts'
import { isReceiptOf, receiptsOf } from './counting-receipts.ts'
import { coveringRevisionOf, findCaseEntry } from './lot-declaration.ts'
import {
	BASE_COPY_PATH_PATTERN,
	REVISED_ANSWER_WORDS,
	REVISED_NO_ANSWER_WHY,
	REVISED_OUT_OF_DATE_WORDS,
} from './revised-on-base.constants.ts'
import { resolveTddBase } from './tdd-base.ts'
import { BASE_LACKS_IGNORED_INPUT, PROOF_KINDS, RED_ON_BASE_FLAG } from './tdd.constants.ts'

import type { PackageJson } from '../package-json.types.ts'
import type { BaseRedVerdict } from './base-red.types.ts'
import type {
	AskedRevision,
	LastAnswer,
	RevisedOnBase,
	RevisionLine,
} from './revised-on-base.types.ts'
import type { LotCaseEntry, ReceiptFlag, TddLedger, TddReceipt } from './tdd.types.ts'

/** The answer a receipt keeps of what the case did on the base; the run adds its time. */
export function revisedOnBaseOf(params: {
	verdict: BaseRedVerdict
	base: string
}): Omit<RevisedOnBase, 'at'> {
	const { verdict, base } = params
	if (verdict.kind !== 'refused') return { answer: verdict.kind, base }
	const added = (verdict.evidence ?? []).filter((one) => one.entirelyNew).map((one) => one.target)
	if (added.length > 0) return { answer: 'none', lacks: [...new Set(added)], base }
	return { answer: 'none', why: noAnswerWhyOf(verdict), base }
}

/**
 * The answer of a case for the lot: the verdict's when its run is measured from the lot base; else that it is
 * measured from another, which says nothing of what that base did.
 */
export function lotAnswerOf(params: {
	verdict: BaseRedVerdict
	base: string
	atLotBase: boolean
}): Omit<RevisedOnBase, 'at'> {
	const { verdict, base, atLotBase } = params
	if (atLotBase) return revisedOnBaseOf({ verdict, base })
	return { answer: 'none', why: REVISED_NO_ANSWER_WHY.otherBase, base }
}

/** The words of an answer. */
export function answerWordsOf(answered: Omit<RevisedOnBase, 'at'>): string {
	if (answered.lacks !== undefined)
		return fillMessage({
			template: REVISED_ANSWER_WORDS.lacks,
			values: { files: answered.lacks.join(', ') },
		})
	return fillMessage({
		template: REVISED_ANSWER_WORDS[answered.answer],
		values: { why: answered.why ?? '' },
	})
}

/** The commit of the lot base now, for a ledger that holds an answer to compare with it; undefined otherwise. */
export function lotBaseToCompareOf(params: {
	root: string
	packageJson: PackageJson
	ledger: TddLedger
}): string | undefined {
	const { root, packageJson, ledger } = params
	if (!ledger.entries.some((entry) => entry.kind !== 'freeze' && entry.onBase)) return undefined
	const resolved = resolveTddBase({ root, packageJson })
	return 'failure' in resolved || resolved.kind !== 'lot' ? undefined : resolved.commit
}

/**
 * The words every surface adds to a `revised` case, from its last `revised` receipt: the base's answer, or why it no
 * longer stands. None for a receipt of an older cli.
 */
export function revisedWordsOf(params: AskedRevision): string | undefined {
	const last = lastAnswerOf(params)
	if (last === undefined) return undefined
	return last.outOfDate ? REVISED_OUT_OF_DATE_WORDS[last.outOfDate] : answerWordsOf(last.answered)
}

/**
 * Whether the case is to be asked again: its last proof is a `revised` the lot base has not answered as it stands, with
 * no answer, one of another commit, or one older than its test code.
 */
export function owesAnswer(
	params: AskedRevision & {
		/** The receipts of the case the read rule counts. */
		counted: readonly TddReceipt[]
	},
): boolean {
	const proof = params.counted.filter((receipt) => PROOF_KINDS.includes(receipt.kind)).at(-1)
	if (proof?.kind !== 'revised') return false
	const last = lastAnswerOf(params)
	return last === undefined || last.outOfDate !== undefined || last.answered.base !== params.lotBase
}

/**
 * What a `revised` entry made of a case: recorded `revised`, with the entry that names it and the base's words; or made
 * red on the base, with the entry that sent it there. Undefined for any other case.
 */
export function revisionLineOf(
	params: AskedRevision & {
		status: string
		flags: readonly ReceiptFlag[]
		revisions: readonly LotCaseEntry[]
	},
): RevisionLine | undefined {
	const { testCase, revisions, status } = params
	const named = findCaseEntry({ entries: revisions, testCase, list: 'revised' })
	if (status === 'revised') {
		const words = revisedWordsOf(params)
		if (named === undefined && words === undefined) return undefined
		return {
			...(named && { entry: named.case, reason: named.reason }),
			...(words !== undefined && { words }),
		}
	}
	if (!params.flags.includes(RED_ON_BASE_FLAG)) return undefined
	const entry =
		named ?? coveringRevisionOf({ revisions, testCase, changedTestCode: params.dependencies })
	return entry && { entry: entry.case, reason: entry.reason, words: RED_ON_BASE_FLAG }
}

/**
 * The answer of the case's last `revised` receipt. It no longer stands when a later run froze the case's file or a
 * helper it reads at another text, or when the lot base is another commit; an answer that says the run was measured
 * from another base keeps its own words.
 */
function lastAnswerOf(params: AskedRevision): LastAnswer | undefined {
	const { testCase, dependencies, lotBase } = params
	const answered = receiptsOf(params)
		.filter((receipt) => receipt.kind === 'revised')
		.at(-1)?.onBase
	if (answered === undefined) return undefined
	const { entries } = params.ledger
	// a run writes its receipts before its own freeze: the time tells a later freeze
	const askedAt = entries.findIndex(
		(entry) => isReceiptOf({ entry, testCase }) && entry.at === answered.at,
	)
	const freeze = lastInvalidatingFreeze({
		root: params.root,
		entries,
		file: testCase.file,
		dependencies,
	})
	if (freeze > askedAt && entries[freeze].at !== answered.at)
		return { answered, outOfDate: 'testCode' }
	const isOfAnotherCommit = lotBase !== undefined && answered.base !== lotBase
	if (isOfAnotherCommit && answered.why !== REVISED_NO_ANSWER_WHY.otherBase)
		return { answered, outOfDate: 'lotBase' }
	return { answered }
}

function noAnswerWhyOf(refusal: Extract<BaseRedVerdict, { kind: 'refused' }>): string {
	if (refusal.timedOut) return REVISED_NO_ANSWER_WHY.timedOut
	if (refusal.reason === BASE_LACKS_IGNORED_INPUT) return REVISED_NO_ANSWER_WHY.lacksFile
	return firstLine(refusal.reason).replaceAll(BASE_COPY_PATH_PATTERN, '')
}
