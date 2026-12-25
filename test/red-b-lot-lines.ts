/**
 * The lines of a RED-B lot's `tdd red`, built from the design's texts, and the readers of its ledger:
 * the expectations of the rows are these lines, never a call of the code under test.
 */
import { runCasesOnBase } from '../src/lib/tdd/base-red.ts'
import { caseLabel } from '../src/lib/tdd/case-id.ts'
import { readLedger } from '../src/lib/tdd/tdd-files.ts'
import {
	BASE_ASSERTION,
	CANNOT_JUDGE_ROUTE_PIN,
	LOT_SYMBOL_EVIDENCE_PIN,
	NOTHING_FROZEN_SUMMARY,
	RED_ON_BASE_TAIL,
	TEST_CODE_CHANGED_PIN,
	TIMED_OUT_PIN,
	MOCKED_BOUND,
} from './red-b-lot.constants.ts'

import { vi } from 'vitest'

import type { TddReceipt } from '../src/lib/tdd/tdd.types.ts'

/** A status line: the label padded to 7, two spaces, the case, two spaces, the detail (a part left empty is dropped). */
export function statusLineOf(params: { label: string; id: string; detail?: string }): string {
	return [params.label.padEnd(7), params.id, params.detail ?? ''].filter(Boolean).join('  ')
}

/** The case id as `tdd` prints it in a command: single-quoted (a case id holds spaces). */
export function quotedCase(id: string): string {
	return `'${id}'`
}

/** `{key}` of the template replaced by its value. */
export function filled(template: string, values: Record<string, string>): string {
	return template.replace(/\{(\w+)\}/g, (_match, key: string) => values[key] ?? `{${key}}`)
}

/** The refusal of a case no entry covers (J8): the changed files and the route naming the lot and the case. */
export function testCodeChangedLineOf(params: {
	id: string
	files: string[]
	lot: string
}): string {
	return statusLineOf({
		label: 'refused',
		id: params.id,
		detail: filled(TEST_CODE_CHANGED_PIN, {
			files: params.files.join(', '),
			lot: params.lot,
			quoted: quotedCase(params.id),
		}),
	})
}

/** The route `BASE_CANNOT_JUDGE_ROUTE` filled for the case. */
export function cannotJudgeRouteOf(params: { id: string; lot: string }): string {
	return filled(CANNOT_JUDGE_ROUTE_PIN, { lot: params.lot, quoted: quotedCase(params.id) })
}

/** A red judged on the base: `detail` is the failure's line (the base's assertion by default). */
export function redOnBaseLineOf(params: { id: string; detail?: string }): string {
	return statusLineOf({
		label: 'red',
		id: params.id,
		detail: `${params.detail ?? BASE_ASSERTION}${RED_ON_BASE_TAIL}`,
	})
}

/** The reason of a base run killed at its bound (the mocked runs' answer). */
export function timedOutReasonOf(): string {
	return filled(TIMED_OUT_PIN, { bound: MOCKED_BOUND })
}

/** The summary of a red run that refused `refused` cases and froze nothing. */
export function nothingFrozenSummaryOf(refused: number): string {
	return filled(NOTHING_FROZEN_SUMMARY, { refused: String(refused) })
}

/** The line of `output` that names `id`. */
export function caseLineOf(params: { output: string; id: string }): string | undefined {
	return params.output
		.split('\n')
		.find((line) => line.includes(`  ${params.id}  `) || line.endsWith(`  ${params.id}`))
}

/** The `count` lines directly under the line that names `id`: where the evidence of a case the base cannot run is printed. */
export function linesUnderCaseOf(params: { output: string; id: string; count: number }): string[] {
	const lines = params.output.split('\n')
	const index = lines.findIndex(
		(line) => line.includes(`  ${params.id}  `) || line.endsWith(`  ${params.id}`),
	)
	return index < 0 ? [] : lines.slice(index + 1, index + 1 + params.count)
}

/** The line directly under the line that names `id`. */
export function lineUnderCaseOf(params: { output: string; id: string }): string | undefined {
	return linesUnderCaseOf({ ...params, count: 1 })[0]
}

/** The evidence line of a case that reads `names` of `target` in `file` (`its exports` for a namespace). */
export function lotSymbolEvidenceLineOf(params: {
	file: string
	names: string
	target: string
}): string {
	return filled(LOT_SYMBOL_EVIDENCE_PIN, params)
}

/** The receipts of the case `id` in a worktree's ledger, oldest first. */
export function receiptsOfCase(params: { root: string; id: string }): TddReceipt[] {
	const ledger = readLedger(params.root)
	if ('failure' in ledger) return []
	return ledger.entries.filter(
		(entry): entry is TddReceipt =>
			entry.kind !== 'freeze' && `${entry.file}::${entry.name}` === params.id,
	)
}

/**
 * The labels each `runCasesOnBase` call that was asked for cases was asked for, sorted (the moved cases' call is made
 * with none). The test file mocks `base-red.ts` as a spy over the real runs.
 */
export function askedLabels(): string[][] {
	return vi
		.mocked(runCasesOnBase)
		.mock.calls.map(([params]) => params.testCases.map((testCase) => caseLabel(testCase)).sort())
		.filter((labels) => labels.length > 0)
}

/** The text as a regular expression source matching it literally. */
export function escaped(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
