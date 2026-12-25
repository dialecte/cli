/**
 * V6 of design FRZ-1: the gate's tdd step on a file a red left open fails with the open reason (never "test code
 * changed outside tdd red"): the case lines with the open note, then the file's block naming each refused row and its
 * interim route (no lot named: the gate passes none), then the next steps.
 */
import { basename } from 'node:path'

import { writeFiles } from '../../../test/scratch-repository.ts'
import { createLotVitestPackage } from '../../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { runTdd } from '../../commands/tdd.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readPackageJson } from '../package-json.ts'
import { checkTddReceipts } from './check-tdd-receipts.ts'
import {
	FILE_OPEN_EDITED,
	FILE_OPEN_HEADER,
	FILE_OPEN_REASON,
	FILE_OPEN_ROUTE,
	FILE_OPEN_ROW,
	FILE_OPEN_THEN,
	OPEN_NOTE_OTHER,
	OPEN_NOTE_SELF,
	OPEN_NOTE_STATES,
} from './file-freeze.constants.ts'
import { readLedger } from './tdd-files.ts'
import { TDD_NEXT_STEPS, UNNAMED_LOT } from './tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { TddReceipt } from './tdd.types.ts'

// the lot package stubs XDG_STATE_HOME and git's config into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-12-24T12:00:00.000Z')
const GATE_CONFIG = { gate: { fast: [{ name: 'check', run: 'true' }] } }
const ADD = 'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const TEST_FILE = 'src/add.test.ts'
const ONE_CASE = `${TEST_FILE}::add > one plus two → three`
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

/**
 * The lot: its base holds add and one case; the lot keeps that case and adds two that pass on the base too, so its
 * red refuses both and leaves the file open. Its worktree and lot name.
 */
async function openLot(): Promise<{ root: string; lot: string }> {
	const { root, lot } = createLotVitestPackage({
		dialecte: GATE_CONFIG,
		files: { 'src/add.ts': ADD, [TEST_FILE]: addTestOf([ONE_CALL]) },
	})
	writeFiles({ root, files: { [TEST_FILE]: addTestOf([ONE_CALL, TWO_CALL, THREE_CALL]) } })
	await runTdd({ cwd: root, argv: ['red'], now: () => NOW })
	return { root, lot: basename(lot.lotFolder) }
}

/** The block of the open file, from the refused receipts its red wrote: header, each row with its route, the tail. */
function openLinesOf(params: { root: string; lot: string; edited: boolean }): string[] {
	const ledger = readLedger(params.root)
	const rows =
		'failure' in ledger
			? []
			: ledger.entries.filter(
					(entry): entry is TddReceipt => entry.kind === 'refused' && entry.file === TEST_FILE,
				)
	const route = fillMessage({ template: FILE_OPEN_ROUTE, values: { lot: params.lot } })
	return [
		fillMessage({
			template: params.edited ? FILE_OPEN_EDITED : FILE_OPEN_HEADER,
			values: { file: TEST_FILE, count: String(rows.length) },
		}),
		...rows.map((entry) =>
			fillMessage({
				template: FILE_OPEN_ROW,
				values: { row: `${entry.file}::${entry.name}`, reason: entry.reason ?? '', route },
			}),
		),
		FILE_OPEN_THEN,
	]
}

/** The case lines of the open file: each row with its open note, the two refused rows with theirs. */
function caseLinesOf(edited: boolean): string[] {
	const state = edited ? OPEN_NOTE_STATES.edited : OPEN_NOTE_STATES.open
	const self = fillMessage({ template: OPEN_NOTE_SELF, values: { state } })
	return [
		`test edited after red  ${ONE_CASE}  ${fillMessage({ template: OPEN_NOTE_OTHER, values: { state, count: '2' } })}`,
		`missing receipt  ${TWO_CASE}  ${self}`,
		`missing receipt  ${THREE_CASE}  ${self}`,
	]
}

describe("the gate's tdd step on an open file", { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('V6 · the gate on an open file -> failed with the open reason; the case lines with the open note, the block with each refused row and its route, the next steps', async () => {
		const { root } = await openLot()
		const block = openLinesOf({ root, lot: UNNAMED_LOT, edited: false })

		const check = await checkTddReceipts({
			root,
			packageJson: readPackageJson(root),
			measureLot: true,
		})

		expect({ status: check.status, reason: check.reason, lines: check.lines }).toEqual({
			status: 'failed',
			reason: `3 of 3 case(s) of the change without a red receipt then a green one; ${fillMessage({ template: FILE_OPEN_REASON, values: { count: '1', files: TEST_FILE } })}`,
			lines: [...caseLinesOf(false), ...block, TDD_NEXT_STEPS],
		})
	})
})
