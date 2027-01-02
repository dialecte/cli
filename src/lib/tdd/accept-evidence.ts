/**
 * The one evidence reader of an accept: a red receipt of the case in the worktree's ledger (no evidence: the case can
 * be proven), a round red recorded in the store, a base pass (the newest verdict of a run on the lot base is one of
 * `BASE_PASS_REFUSALS`, or the ledger holds no real verdict at this case hash and the store a `base` accept line), a person accept in the
 * store; else none. Every row holds only at the case as it is now. The lot store's `accepts.jsonl` is read and appended
 * here, never rewritten.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { appendStoreLine, readStoreLines } from '../store/store-lines.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { caseLabel, sameCaseId } from './case-id.ts'
import { receiptsOf } from './counting-receipts.ts'
import { retiredCutOf } from './retired-reds.ts'
import {
	ACCEPT_EVIDENCE_NONE,
	BASE_PASS_REFUSALS,
	WRITTEN_AFTER_CODE,
	ROUND_EVIDENCE_PREFIX,
	UNNAMED_LOT,
} from './tdd.constants.ts'

import type {
	AcceptEvidence,
	AcceptEvidenceKind,
	AcceptEvidenceParams,
	AcceptStoreLine,
} from './accept-evidence.types.ts'
import type { RetiredRed } from './retired-reds.types.ts'
import type { TddLedger, TddReceipt, TestCaseId } from './tdd.types.ts'

/** The evidence of an accept of `testCase` at `current`, or the line why it has none. */
export function acceptEvidenceOf(params: AcceptEvidenceParams): AcceptEvidence {
	const { testCase, current, ledger } = params
	const label = caseLabel(testCase)
	// a receipt a person retired says nothing: neither a red, a refusal nor a base verdict
	const cut = retiredCutOf({ retired: params.retired ?? [], testCase })
	const receipts = receiptsOf({ ledger, testCase }).filter(
		(receipt) => cut === undefined || receipt.at > cut,
	)
	const lastRed = lastRedReceiptOf({ ledger, testCase, retired: params.retired })
	if (lastRed !== undefined)
		return {
			none: fillMessage({
				template: ACCEPT_EVIDENCE_NONE.hasRed,
				values: { case: label, at: lastRed.at, lot: params.lot ?? UNNAMED_LOT },
			}),
		}
	const lines = activeLinesOf({ storeLines: params.storeLines, label })
	const caseHash =
		'caseHash' in current ? current.caseHash : caseHashAtFile({ lines, fileHash: current.fileHash })
	if (caseHash === undefined)
		return {
			none: fillMessage({
				template: lines.some((line) => line.kind === 'accept')
					? ACCEPT_EVIDENCE_NONE.fileChanged
					: ACCEPT_EVIDENCE_NONE.noRun,
				values: { case: label },
			}),
		}
	const accepts = lines.filter(
		(line): line is Extract<AcceptStoreLine, { kind: 'accept' }> =>
			line.kind === 'accept' && line.caseHash === caseHash,
	)
	const round = accepts
		.map((line) => line.evidence)
		.filter(isRoundEvidence)
		.at(-1)
	if (round !== undefined) return { evidence: round }
	const lastRefusal = receipts
		.filter((receipt) => receipt.kind === 'refused' && receipt.caseHash === caseHash)
		.at(-1)
	// the newest real verdict of the lot base decides; a base that could not judge the case says nothing
	const verdict = receipts.filter((receipt) => isBaseVerdict({ receipt, caseHash })).at(-1)
	const passes =
		verdict === undefined
			? accepts.some((line) => line.evidence === 'base')
			: BASE_PASS_REFUSALS.includes(verdict.reason ?? '')
	if (passes) return { evidence: 'base' }
	const person = accepts.filter((line) => line.evidence === 'person').at(-1)
	if (person !== undefined) return { evidence: `person ${person.by ?? ''}` }
	if (lastRefusal !== undefined)
		return {
			none: fillMessage({
				template: ACCEPT_EVIDENCE_NONE.lastRefusal,
				values: { case: label, reason: lastRefusal.reason ?? '', at: lastRefusal.at },
			}),
		}
	return { none: fillMessage({ template: ACCEPT_EVIDENCE_NONE.noRun, values: { case: label } }) }
}

/**
 * The case's last red receipt in the ledger, at any case hash: the one red check of an accept (a red leaves an accept
 * no evidence) and of the refusal `tdd red` gives a revised case passing on the base too. Undefined without one.
 */
export function lastRedReceiptOf(params: {
	ledger: TddLedger
	testCase: TestCaseId
	/** The lot store's retirements of reds: a red at or before the cut of the case is void. None when left out. */
	retired?: readonly RetiredRed[]
}): TddReceipt | undefined {
	const cut = retiredCutOf({ retired: params.retired ?? [], testCase: params.testCase })
	return receiptsOf(params)
		.filter((receipt) => receipt.kind === 'red' && (cut === undefined || receipt.at > cut))
		.at(-1)
}

/** The newest refusal of the case at `caseHash` that a run on the lot base gave. */
export function lastBaseVerdictOf(params: {
	ledger: TddLedger
	testCase: TestCaseId
	caseHash: string
}): TddReceipt | undefined {
	const { caseHash } = params
	return receiptsOf(params)
		.filter((receipt) => isLotBaseRefusal({ receipt, caseHash }))
		.at(-1)
}

/** A refusal of the case at `caseHash` that a run on the lot base gave, whatever it says. */
function isLotBaseRefusal(params: { receipt: TddReceipt; caseHash: string }): boolean {
	const { receipt, caseHash } = params
	return receipt.kind === 'refused' && receipt.caseHash === caseHash && receipt.onLotBase === true
}

/** A lot base refusal that judged the case: it passed there, or failed. */
function isBaseVerdict(params: { receipt: TddReceipt; caseHash: string }): boolean {
	const { reason = '' } = params.receipt
	const judged = BASE_PASS_REFUSALS.includes(reason) || reason === WRITTEN_AFTER_CODE
	return judged && isLotBaseRefusal(params)
}

/** The evidence is a round red's: `round-<k>`. */
function isRoundEvidence(evidence: AcceptEvidenceKind): evidence is `round-${number}` {
	return evidence.startsWith(ROUND_EVIDENCE_PREFIX)
}

/**
 * The lines of the case that still stand: those after its last `removed` line (a removal voids every line before it),
 * the case compared as one id (`sameCaseId`: a line typed with curly quotes keeps matching).
 */
export function activeLinesOf(params: {
	storeLines: readonly AcceptStoreLine[]
	label: string
}): AcceptStoreLine[] {
	const ofCase = params.storeLines.filter((line) =>
		sameCaseId({ left: line.case, right: params.label }),
	)
	const removed = ofCase.map((line) => line.kind === 'removed').lastIndexOf(true)
	return ofCase.slice(removed + 1)
}

/**
 * The case hash a reader that knows only the test file's bytes reads an accept at: that of the newest accept
 * line written at those bytes, or confirmed at them by a later `confirmed` line of the same case hash; undefined when
 * no line stands at them.
 */
export function caseHashAtFile(params: {
	lines: readonly AcceptStoreLine[]
	fileHash: string
}): string | undefined {
	const { lines, fileHash } = params
	for (let index = lines.length - 1; index >= 0; index--) {
		const line = lines[index]
		if (line.kind !== 'accept') continue
		const confirmed = lines
			.slice(index + 1)
			.some(
				(later) =>
					later.kind === 'confirmed' &&
					later.caseHash === line.caseHash &&
					later.fileHash === fileHash,
			)
		if (line.fileHash === fileHash || confirmed) return line.caseHash
	}
	return undefined
}

/** The lines of the lot store's `accepts.jsonl` of `package`, oldest first; none without the file. A torn line is skipped. */
export function readAcceptLines(params: { lotFolder: string; package: string }): AcceptStoreLine[] {
	return readStoreLines<AcceptStoreLine>({
		file: join(params.lotFolder, STORE_FILES.accepts),
	}).filter((line) => line.package === params.package && typeof line.case === 'string')
}

/** One line appended to the lot store's `accepts.jsonl`, in one write. */
export function appendAcceptLine(params: { lotFolder: string; line: AcceptStoreLine }): void {
	appendStoreLine({ file: join(params.lotFolder, STORE_FILES.accepts), line: params.line })
}

/** sha256 of a file's bytes, as a store line's `fileHash` records it; undefined when the file is absent. */
export function fileHashOf(params: { root: string; file: string }): string | undefined {
	const path = join(params.root, params.file)
	if (!existsSync(path)) return undefined
	return createHash('sha256').update(readFileSync(path)).digest('hex')
}
