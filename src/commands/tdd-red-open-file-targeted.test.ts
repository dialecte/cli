/**
 * V10 of design FRZ-1: a targeted re-red of one refused row of an open file records the file open again with the
 * union of its refused rows: the row it re-judged and the prior record's rows it did not, so no refused row drops out.
 */
import { writeFiles } from '../../test/scratch-repository.ts'
import { createLotVitestPackage } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { TddFreeze, TddReceipt } from '../lib/tdd/tdd.types.ts'

// the lot package stubs XDG_STATE_HOME and git's config into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const RED_AT = new Date('2026-12-24T12:00:00.000Z')
const TARGETED_AT = new Date('2026-12-24T13:00:00.000Z')
const GATE_CONFIG = { gate: { fast: [{ name: 'check', run: 'true' }] } }
const ADD = 'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const TEST_FILE = 'src/add.test.ts'
const TWO_CASE = `${TEST_FILE}::add > two plus two → four`
const THREE_CASE = `${TEST_FILE}::add > three plus three → six`

/** The add test file holding `calls` under `describe('add')`. */
function addTestOf(calls: string[]): string {
	return [
		"import { add } from './add.ts'",
		"import { describe, expect, it } from 'vitest'",
		"describe('add', () => {",
		...calls,
		'})',
		'',
	].join('\n')
}

const ONE_CALL = "\tit('one plus two → three', () => { expect(add(1, 2)).toBe(3) })"
const TWO_CALL = "\tit('two plus two → four', () => { expect(add(2, 2)).toBe(4) })"
const THREE_CALL = "\tit('three plus three → six', () => { expect(add(3, 3)).toBe(6) })"

/** The lot: the base case kept, two new cases that pass on the base too; red leaves the file open. Its worktree. */
async function openLot(): Promise<string> {
	const { root } = createLotVitestPackage({
		dialecte: GATE_CONFIG,
		files: { 'src/add.ts': ADD, [TEST_FILE]: addTestOf([ONE_CALL]) },
	})
	writeFiles({ root, files: { [TEST_FILE]: addTestOf([ONE_CALL, TWO_CALL, THREE_CALL]) } })
	await runTdd({ cwd: root, argv: ['red'], now: () => RED_AT })
	return root
}

describe('a targeted re-red of an open file', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('V10 · tdd red naming one refused row of an open file -> its freeze entry records the file open with both refused rows, at the hash', async () => {
		const root = await openLot()

		await runTdd({ cwd: root, argv: ['red', TWO_CASE], now: () => TARGETED_AT })

		const ledger = readLedger(root)
		const entries = 'failure' in ledger ? [] : ledger.entries
		const targeted = entries.filter((entry) => entry.at === TARGETED_AT.toISOString())
		const open = targeted.find((entry): entry is TddFreeze => entry.kind === 'freeze')?.open?.[
			TEST_FILE
		]
		expect({
			rejudged: targeted
				.filter((entry): entry is TddReceipt => entry.kind === 'refused')
				.map((entry) => `${entry.file}::${entry.name}`),
			hash: open?.hash,
			rows: [...(open?.refused ?? [])].map(({ row }) => row).sort(),
		}).toEqual({
			rejudged: [TWO_CASE],
			hash: targeted.find((entry): entry is TddReceipt => entry.kind === 'refused')?.testFileHash,
			rows: [THREE_CASE, TWO_CASE].sort(),
		})
	})
})
