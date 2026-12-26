/**
 * V4b of design FRZ-1: once the refused rows of an open file are settled (rewritten into rows that fail on a stub)
 * and `tdd red` runs again, the file reads frozen, the row revised at the first red reads revised, and after the
 * production is written `tdd green` refuses none of its rows.
 */
import { writeFiles } from '../../test/scratch-repository.ts'
import {
	createLotVitestPackage,
	handToImplementer,
	reviseInStation,
} from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fileFreezeOf } from '../lib/tdd/file-freeze.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CaseStatusLine, TddLedger, TddReceipt } from '../lib/tdd/tdd.types.ts'

// the lot package stubs XDG_STATE_HOME and git's config into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const RED_AT = new Date('2026-12-24T12:00:00.000Z')
const SETTLED_AT = new Date('2026-12-24T13:00:00.000Z')
const GREEN_AT = new Date('2026-12-24T14:00:00.000Z')
const GATE_CONFIG = { gate: { fast: [{ name: 'check', run: 'true' }] } }
const ADD = 'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const TWICE_STUB =
	"export function twice(value: number): number {\n\tthrow new Error('not implemented: twice')\n}\n"
const TWICE_DONE = 'export function twice(value: number): number {\n\treturn 2 * value\n}\n'
const TEST_FILE = 'src/add.test.ts'
const ONE_CASE = `${TEST_FILE}::add > one plus two → three`

/** The add test file holding `calls` under `describe('add')`. */
function addTestOf(calls: string[]): string {
	return [
		"import { add } from './add.ts'",
		"import { twice } from './twice.ts'",
		"import { describe, expect, it } from 'vitest'",
		"describe('add', () => {",
		...calls,
		'})',
		'',
	].join('\n')
}

const ONE_CALL = "\tit('one plus two → three', () => { expect(add(1, 2)).toBe(3) })"
const ONE_REVISED_CALL =
	"\tit('one plus two → three', () => { expect(add(1, 2)).toBe(3); expect(add(0, 0)).toBe(0) })"
const TWO_CALL = "\tit('two plus two → four', () => { expect(add(2, 2)).toBe(4) })"
const THREE_CALL = "\tit('three plus three → six', () => { expect(add(3, 3)).toBe(6) })"
/** The two refused rows settled: each now proves the stubbed twice, so it fails red. */
const TWO_SETTLED_CALL = "\tit('two plus two → four', () => { expect(twice(2)).toBe(4) })"
const THREE_SETTLED_CALL = "\tit('three plus three → six', () => { expect(twice(3)).toBe(6) })"

/** The ledger of the worktree; empty when unreadable (the case then fails on its assertion). */
function ledgerIn(root: string): TddLedger {
	const ledger = readLedger(root)
	return 'failure' in ledger ? { version: 3, entries: [] } : ledger
}

/** The test file's hash the last red saw: the one its last receipt carries. */
function lastHashOf(ledger: TddLedger): string {
	return (
		[...ledger.entries]
			.reverse()
			.find((entry): entry is TddReceipt => entry.kind !== 'freeze' && entry.file === TEST_FILE)
			?.testFileHash ?? ''
	)
}

/**
 * The 3.11 shape left open by its red, then settled: the refused rows rewritten to fail on the stub, red run again,
 * then the production written. The worktree.
 */
async function settledLot(): Promise<string> {
	const { root, lot } = createLotVitestPackage({
		dialecte: GATE_CONFIG,
		files: { 'src/add.ts': ADD, 'src/twice.ts': TWICE_STUB, [TEST_FILE]: addTestOf([ONE_CALL]) },
	})
	writeFiles({ root, files: { [TEST_FILE]: addTestOf([ONE_REVISED_CALL, TWO_CALL, THREE_CALL]) } })
	await reviseInStation({
		root,
		lot,
		entries: [{ case: ONE_CASE, reason: 'the review asked for the zero case' }],
	})
	await runTdd({ cwd: root, argv: ['red'], now: () => RED_AT })
	writeFiles({
		root,
		files: { [TEST_FILE]: addTestOf([ONE_REVISED_CALL, TWO_SETTLED_CALL, THREE_SETTLED_CALL]) },
	})
	await runTdd({ cwd: root, argv: ['red'], now: () => SETTLED_AT })
	await handToImplementer({ root })
	writeFiles({ root, files: { 'src/twice.ts': TWICE_DONE } })
	return root
}

describe('an open file settled and red again', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('V4b · the refused rows settled into red rows, tdd red again -> the file reads frozen, the revised row reads revised, green refuses none of its rows', async () => {
		const root = await settledLot()
		const ledger = ledgerIn(root)

		const green = await runTdd({ cwd: root, argv: ['green'], now: () => GREEN_AT })
		const status = await runTdd({ cwd: root, argv: ['status', '--json'], now: () => GREEN_AT })

		const state = JSON.parse(status.output) as { cases: CaseStatusLine[] }
		expect({
			freeze: fileFreezeOf({ ledger, file: TEST_FILE, hash: lastHashOf(ledger) }),
			revised: state.cases.find((line) => `${line.file}::${line.name}` === ONE_CASE)?.status,
			greenExit: green.exitCode,
			greenRefused: green.output.split('\n').filter((line) => line.startsWith('refused')),
		}).toEqual({
			freeze: { kind: 'frozen' },
			revised: 'revised',
			greenExit: 0,
			greenRefused: [],
		})
	})
})
