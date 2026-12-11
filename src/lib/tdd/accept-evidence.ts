/**
 * The one evidence reader of an accept: a red receipt of the case in the worktree's ledger (no evidence: the case can
 * be proven), a round red recorded in the store, the case's last verdict of a run on the lot base when it is a pass
 * (`BASE_PASS_REFUSALS`), a person accept in the store; else none. Every row holds only at the case as it is now. The
 * lot store's `accepts.jsonl` is read and appended here, never rewritten.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { EVENT_LINE_LIMIT } from '../events/events.constants.ts'
import { appendLine } from '../events/write-event.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { receiptsOf } from './counting-receipts.ts'
import { caseLabel } from './select-cases.ts'
import {
	ACCEPT_EVIDENCE_NONE,
	BASE_PASS_REFUSALS,
	ROUND_EVIDENCE_PREFIX,
	UNNAMED_LOT,
} from './tdd.constants.ts'

import type {
	AcceptEvidence,
	AcceptEvidenceKind,
	AcceptEvidenceParams,
	AcceptStoreLine,
} from './accept-evidence.types.ts'
import type { TddLedger, TddReceipt, TestCaseId } from './tdd.types.ts'

/** The evidence of an accept of `testCase` at `current`, or the line why it has none. */
export function acceptEvidenceOf(params: AcceptEvidenceParams): AcceptEvidence {
	const { testCase, current, ledger } = params
	const label = caseLabel(testCase)
	const receipts = receiptsOf({ ledger, testCase })
	const lastRed = lastRedReceiptOf({ ledger, testCase })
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
	const lastBaseVerdict = receipts
		.filter(
			(receipt) =>
				receipt.kind === 'refused' && receipt.caseHash === caseHash && receipt.onLotBase === true,
		)
		.at(-1)
	if (BASE_PASS_REFUSALS.includes(lastBaseVerdict?.reason ?? '')) return { evidence: 'base' }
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
}): TddReceipt | undefined {
	return receiptsOf(params)
		.filter((receipt) => receipt.kind === 'red')
		.at(-1)
}

/** The evidence is a round red's: `round-<k>`. */
function isRoundEvidence(evidence: AcceptEvidenceKind): evidence is `round-${number}` {
	return evidence.startsWith(ROUND_EVIDENCE_PREFIX)
}

/**
 * The lines of the case that still stand: those after its last `removed` line (a removal voids every line before it),
 * the case compared as written.
 */
export function activeLinesOf(params: {
	storeLines: readonly AcceptStoreLine[]
	label: string
}): AcceptStoreLine[] {
	const ofCase = params.storeLines.filter((line) => line.case === params.label)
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

/**
 * A `confirmed` line stands at the file's bytes for a case hash no accept line of the case has (a red healed the
 * accept in the case-hash view, so a reader that knows only the bytes finds the accept of another version).
 */
export function hasConfirmedOfOtherVersion(params: {
	lines: readonly AcceptStoreLine[]
	fileHash: string
}): boolean {
	const { lines, fileHash } = params
	return lines.some(
		(line) =>
			line.kind === 'confirmed' &&
			line.fileHash === fileHash &&
			!lines.some((other) => other.kind === 'accept' && other.caseHash === line.caseHash),
	)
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

/** The JSON objects of a JSON-lines store file, oldest first; none without the file. A line that does not parse is skipped. */
export function readStoreLines<Line>(params: { file: string }): Line[] {
	if (!existsSync(params.file)) return []
	return readFileSync(params.file, 'utf8')
		.split('\n')
		.flatMap(function parsedOf(text) {
			if (text.trim() === '') return []
			try {
				const parsed: unknown = JSON.parse(text)
				return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
					? [parsed as Line]
					: []
			} catch {
				return []
			}
		})
}

/** One object appended to a JSON-lines store file as one line, in one write. */
export function appendStoreLine(params: { file: string; line: object }): void {
	appendLine({
		file: params.file,
		line: Buffer.from(`${JSON.stringify(params.line)}\n`, 'utf8'),
		limit: EVENT_LINE_LIMIT,
	})
}

/** sha256 of a file's bytes, as a store line's `fileHash` records it; undefined when the file is absent. */
export function fileHashOf(params: { root: string; file: string }): string | undefined {
	const path = join(params.root, params.file)
	if (!existsSync(path)) return undefined
	return createHash('sha256').update(readFileSync(path)).digest('hex')
}
