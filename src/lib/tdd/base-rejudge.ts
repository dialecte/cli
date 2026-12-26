/** One batch re-judges a lot's base-evidence cases on the live lot base; a second function records what changed. */
import { join } from 'node:path'

import { ownLotFolderOf } from '../design/design-gate.ts'
import { readPackageJson } from '../package-json.ts'
import { readPackagePrefix } from '../package-path.ts'
import { LOT_FILE } from '../worktree/worktree.constants.ts'
import {
	acceptEvidenceOf,
	activeLinesOf,
	lastBaseVerdictOf,
	lastRedReceiptOf,
	readAcceptLines,
} from './accept-evidence.ts'
import { runCasesOnBase } from './base-red.ts'
import { REJUDGE_REFUSALS } from './base-rejudge.constants.ts'
import {
	isRanGreenReason,
	ranGreenVerdictFieldsOf,
	revisedVerdictFieldsOf,
} from './base-verdict-fields.ts'
import { caseLabel } from './case-id.ts'
import { receiptsOf } from './counting-receipts.ts'
import { findCaseEntry, readDeclaredCases } from './lot-declaration.ts'
import { readProductionState } from './production-states.ts'
import { readRetiredRedsOf } from './retired-reds.ts'
import {
	appendEntries,
	hashTestCode,
	listChangedTestFiles,
	listDeletedTestFiles,
	readLedger,
} from './tdd-files.ts'
import { readCaseHashes, readChange } from './tdd-state.ts'
import { BASE_PASS_REFUSALS, WRITTEN_AFTER_CODE } from './tdd.constants.ts'
import { createVitestSelectionReader } from './vitest-selection.ts'

import type { BaseRedVerdict, BaseRunBound } from './base-red.types.ts'
import type {
	BaseEvidenceCase,
	BaseRejudge,
	BaseVerdictClass,
	HoldsInputs,
	RejudgedCase,
	RejudgePlan,
} from './base-rejudge.types.ts'
import type { BaseVerdictFields } from './base-verdict-fields.types.ts'
import type { RetiredRed } from './retired-reds.types.ts'
import type { CaseHashes, RunnerObserver, TddLedger, TddReceipt, TestCaseId } from './tdd.types.ts'

/** The cases of the change with no red whose last verdict on the lot base is at their text now. */
export function baseEvidenceCasesOf(params: {
	ledger: TddLedger
	retired: readonly RetiredRed[]
	hashes: CaseHashes
}): BaseEvidenceCase[] {
	const { ledger, retired, hashes } = params
	return [...hashes.values()].flatMap(function candidateOf({ testCase, caseHash }) {
		if (lastRedReceiptOf({ ledger, testCase, retired }) !== undefined) return []
		const verdict = lastBaseVerdictOf({ ledger, testCase, caseHash })
		if (!verdict) return []
		const shape = isRanGreenReason({ reason: verdict.reason ?? '' }) ? 'ran green' : 'revised'
		return [{ testCase, caseHash, shape, was: verdictClassOf(verdict) }]
	})
}

/**
 * Runs every base-evidence case once on the live lot base and plans the verdicts whose class changed; writes nothing.
 * The caller holds the run lock over this call and `recordRejudge`, and records only on a tree that did not move since
 * before this call (`treeMovedRefusalOf`).
 */
export async function rejudgeBaseEvidence(params: {
	root: string
	now: () => Date
	observer?: RunnerObserver
	/** Internal: the base run's bound (tests use a short one). */
	bound?: BaseRunBound
}): Promise<BaseRejudge> {
	const { root } = params
	const ledger = readLedger(root)
	if ('failure' in ledger) return { refused: ledger.failure }
	const packageJson = readPackageJson(root)
	const change = readChange({ root, packageJson, ledger, ref: undefined })
	if ('failure' in change) return { refused: change.failure }
	if (!change.atLotBase) return { refused: REJUDGE_REFUSALS.notAtLotBase }
	const { base, presence } = change

	const listing = await readCaseHashes({ root })
	if ('failure' in listing) return { refused: listing.failure }
	const retired = readRetiredRedsOf({ root })
	const inputs = readHoldsInputs({ root })
	if (inputs && 'failure' in inputs) return { refused: inputs.failure }
	const candidates = baseEvidenceCasesOf({ ledger, retired, hashes: listing.hashes })
	if (candidates.length === 0) return { base, cases: [], holds: true }

	const production = readProductionState({ root, base, presence, packageJson })
	if ('refusal' in production) return { refused: production.refusal }
	const verdicts = await runCasesOnBase({
		root,
		base,
		presence,
		packageJson,
		testCases: candidates.map((candidate) => candidate.testCase),
		vitestSelection: createVitestSelectionReader({
			root,
			packageJson,
			files: listChangedTestFiles({ root, base, presence }),
			baseFiles: listDeletedTestFiles({ root, base, presence }),
		}),
		...(params.observer && { observer: params.observer }),
		...(params.bound && { bound: params.bound }),
	})

	const at = params.now().toISOString()
	const entries: TddReceipt[] = []
	const cases = candidates.map(function rejudged(candidate): RejudgedCase {
		const { testCase, caseHash, shape, was } = candidate
		const label = caseLabel(testCase)
		const judged = judgedFieldsOf({ shape, verdict: verdicts.get(label) })
		const now = judged ? verdictClassOf(judged) : 'not judged'
		const planned = judged !== undefined && now !== was
		if (planned)
			entries.push({
				...testCase,
				testFileHash: hashTestCode({ root, file: testCase.file }),
				caseHash,
				productionHash: production.hash,
				...judged,
				at,
			})
		return { case: label, shape, was, now, planned }
	})

	const holds =
		!inputs ||
		holdsOf({
			candidates,
			cases,
			inputs,
			retired,
			recorded: ledger,
			planned: entries,
		})
	return { base, cases, holds, ...(entries.length > 0 && { planned: { entries, production } }) }
}

/**
 * Writes a re-judge's plan through the ledger writer, under the ledger's record lock (never call it holding that lock).
 * The caller holds the run lock since before the judgement and calls this only on a tree that did not move since.
 */
export function recordRejudge(params: {
	root: string
	planned: RejudgePlan
}): { refused: string } | undefined {
	return appendEntries({ root: params.root, ...params.planned })
}

/** The class of a verdict, recorded or fresh. */
function verdictClassOf(verdict: { kind: string; reason?: string }): BaseVerdictClass {
	if (verdict.kind === 'red' || verdict.reason === WRITTEN_AFTER_CODE) return 'fails'
	return BASE_PASS_REFUSALS.includes(verdict.reason ?? '') ? 'passes' : 'cannot judge'
}

/** The fresh verdict mapped by the writer that made the old one; none for a run that judged nothing of the case. */
function judgedFieldsOf(params: {
	shape: BaseEvidenceCase['shape']
	verdict: BaseRedVerdict | undefined
}): BaseVerdictFields | undefined {
	const { shape, verdict } = params
	if (!verdict || (verdict.kind === 'refused' && (verdict.timedOut || verdict.wholeRun)))
		return undefined
	return shape === 'ran green'
		? ranGreenVerdictFieldsOf({ verdict })
		: revisedVerdictFieldsOf({ verdict, atLotBase: true, afterRed: false })
}

/** The lot file's accepts and the store's lines; none outside a lot's worktree, where no accept counts. */
function readHoldsInputs(params: { root: string }): HoldsInputs | { failure: string } | undefined {
	const { root } = params
	const lotFolder = ownLotFolderOf({ cwd: root })
	if (lotFolder === undefined) return undefined
	const declared = readDeclaredCases({ path: join(root, LOT_FILE), list: 'accept' })
	if ('failure' in declared) return declared
	const storeLines = readAcceptLines({ lotFolder, package: readPackagePrefix({ root }) })
	return { declared, storeLines }
}

/**
 * Every member of the holds set (the cases whose accept rests on the lot base, with no red over the recorded ledger
 * and the plan) was judged and keeps some evidence over both.
 */
function holdsOf(params: {
	candidates: readonly BaseEvidenceCase[]
	cases: readonly RejudgedCase[]
	inputs: HoldsInputs
	retired: readonly RetiredRed[]
	recorded: TddLedger
	planned: readonly TddReceipt[]
}): boolean {
	const { cases, inputs, retired, recorded } = params
	const ledger = { ...recorded, entries: [...recorded.entries, ...params.planned] }
	return params.candidates.every(function keepsProof({ testCase, caseHash }) {
		if (!isAcceptedOnBase({ testCase, caseHash, inputs, recorded })) return true
		if (lastRedReceiptOf({ ledger, testCase, retired }) !== undefined) return true
		const label = caseLabel(testCase)
		if (cases.some((rejudged) => rejudged.case === label && rejudged.now === 'not judged'))
			return false
		const evidence = acceptEvidenceOf({
			testCase,
			current: { caseHash },
			ledger,
			storeLines: inputs.storeLines,
			retired,
		})
		return 'evidence' in evidence
	})
}

/**
 * The lot file accepts the case and an accept line of it, at any case hash, stands; and either such a line is of `base`
 * evidence at `caseHash`, or the recorded ledger holds a pass of the case on the lot base at that hash (the case was
 * edited after its accept).
 */
function isAcceptedOnBase(params: {
	testCase: TestCaseId
	caseHash: string
	inputs: HoldsInputs
	recorded: TddLedger
}): boolean {
	const { testCase, caseHash, inputs, recorded } = params
	if (findCaseEntry({ entries: inputs.declared, testCase, list: 'accept' }) === undefined)
		return false
	const accepts = activeLinesOf({
		storeLines: inputs.storeLines,
		label: caseLabel(testCase),
	}).filter((line) => line.kind === 'accept')
	if (accepts.length === 0) return false
	if (accepts.some((line) => line.evidence === 'base' && line.caseHash === caseHash)) return true
	return receiptsOf({ ledger: recorded, testCase }).some(
		(receipt) =>
			receipt.kind === 'refused' &&
			receipt.caseHash === caseHash &&
			receipt.onLotBase === true &&
			BASE_PASS_REFUSALS.includes(receipt.reason ?? ''),
	)
}
