/** Scratch packages holding closed cases, and what a `tdd green` prints and adds to their ledger. */
import { realpathSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { runGate } from '../src/commands/gate.ts'
import { runTdd } from '../src/commands/tdd.ts'
import { readLedger } from '../src/lib/tdd/tdd-files.ts'
import {
	BREAK_VARIABLE,
	CALC,
	CALC_STUB,
	GATED_TEST,
	GATED_VARIABLE,
	MOVED_FILE,
	PAIR_BASE_TEST,
	PAIR_TEST,
	TEST_FILE,
} from './failed-green-run.constants.ts'
import { countingStep, createCounter } from './scratch-checks.ts'
import { writeFiles } from './scratch-repository.ts'
import { createVitestPackage } from './scratch-vitest-package.ts'

import { vi } from 'vitest'

import type { TddReceipt } from '../src/lib/tdd/tdd.types.ts'

export async function tdd(params: { root: string; argv: string[] }) {
	const result = await runTdd({
		cwd: params.root,
		argv: params.argv,
		now: () => new Date('2027-01-02T12:00:00.000Z'),
	})
	const output = result.output.replaceAll(`${realpathSync(params.root)}/`, '')
	return { exitCode: result.exitCode, lines: output.trimEnd().split('\n') }
}

export function receiptsOf(root: string): TddReceipt[] {
	const ledger = readLedger(root)
	if (!('entries' in ledger)) throw new Error('unreadable ledger')
	return ledger.entries.filter((entry): entry is TddReceipt => entry.kind !== 'freeze')
}

/** A `tdd green` and the receipts it added, by case name. */
export async function green(params: { root: string; argv?: string[] }) {
	const before = receiptsOf(params.root).length
	const run = await tdd({ root: params.root, argv: ['green', ...(params.argv ?? [])] })
	const added = receiptsOf(params.root)
		.slice(before)
		.map(({ kind, name, reason }) => ({ kind, name, reason }))
		.sort((left, right) => left.name.localeCompare(right.name))
	return { ...run, added }
}

export function refusals(params: { names: readonly string[]; reason: string }) {
	return params.names.map((name) => ({ kind: 'refused', name, reason: params.reason }))
}

/** A vitest package on main holding `files`, its `gate --fast` running one counting step. */
export function gatedPackage(files: Record<string, string>): string {
	const check = countingStep({ counter: createCounter(), name: 'check' })
	return createVitestPackage({ dialecte: { gate: { fast: [check], full: [check] } }, files })
}

/**
 * Two cases closed: `committed` on main, `changed` written, then red, `twice` implemented and green.
 * By default `a` is `unchanged` and `b` goes red then green.
 */
export async function closedPackage(
	params: { committed?: string; changed?: string; files?: Record<string, string> } = {},
): Promise<string> {
	const root = gatedPackage({
		'src/calc.ts': CALC_STUB,
		[TEST_FILE]: params.committed ?? PAIR_BASE_TEST,
	})
	writeFiles({ root, files: { [TEST_FILE]: params.changed ?? PAIR_TEST, ...params.files } })
	await tdd({ root, argv: ['red'] })
	writeFileSync(join(root, 'src/calc.ts'), CALC)
	await tdd({ root, argv: ['green'] })
	return root
}

/** `a` and `gated` closed `unchanged` while the condition of `gated` is true (it stays set). */
export async function gatedCasesPackage(): Promise<string> {
	vi.stubEnv(GATED_VARIABLE, '1')
	const root = gatedPackage({ 'src/calc.ts': CALC, [TEST_FILE]: GATED_TEST })
	writeFiles({ root, files: { [TEST_FILE]: `${GATED_TEST}// edited\n` } })
	await tdd({ root, argv: ['red'] })
	return root
}

/** `a` and `gated` in a test file moved with its bytes: no receipt. */
export function movedPackage(): string {
	const root = gatedPackage({ 'src/calc.ts': CALC, [TEST_FILE]: GATED_TEST })
	renameSync(join(root, TEST_FILE), join(root, MOVED_FILE))
	return root
}

export function breakHook(): void {
	vi.stubEnv(BREAK_VARIABLE, '1')
}

export function mendHook(): void {
	vi.stubEnv(BREAK_VARIABLE, '')
}

/** The gate's tdd step: its line, and every line after it. */
export async function gateOf(root: string) {
	const result = await runGate({ cwd: root, argv: ['--fast'] })
	const lines = result.output.trimEnd().split('\n')
	const start = lines.findIndex((line) => /^(ok|FAIL) +tdd /.test(line))
	return { exitCode: result.exitCode, lines: lines.slice(start) }
}

export function refusedGate(labels: readonly string[]) {
	return {
		exitCode: 1,
		lines: [
			`FAIL  tdd  ${labels.length} case(s) of the change refused at their last run`,
			'--    check  not run: an earlier step failed',
			'gate --fast: failed at tdd',
			'--- last lines of tdd ---',
			...labels.map((label) => `refused  ${label}  its last run refused`),
			'run `dialecte tdd green` again',
		],
	}
}

export function lastReceiptOf(params: { root: string; name: string }) {
	return receiptsOf(params.root)
		.filter((receipt) => receipt.name === params.name)
		.at(-1)
}
