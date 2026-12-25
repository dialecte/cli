/**
 * V5b of design FRZ-1: the gate on a file edited since the red that left it open fails with the open reason and prints
 * the block under the edited-since header, after the case lines; never "test code changed outside tdd red".
 */
import { appendFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import { createLotVitestPackage } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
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
} from '../lib/tdd/file-freeze.constants.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { UNNAMED_LOT } from '../lib/tdd/tdd.constants.ts'
import { runGate } from './gate.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { TddReceipt } from '../lib/tdd/tdd.types.ts'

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

describe(
	'the gate on an open file edited since its red',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('V5b · the gate on an open file edited since its red -> FAIL tdd with the open reason, the case lines then the edited-since block, no changed outside tdd red', async () => {
			const { root } = await openLot()
			const block = openLinesOf({ root, lot: UNNAMED_LOT, edited: true })
			appendFileSync(join(root, TEST_FILE), 'export const editedAfterTheRed = true\n')

			// the gate's hygiene step wants the new files declared; the lot's files are under src/
			const gate = await runGate({ cwd: root, argv: ['--declare', 'src/'] })

			const lines = gate.output.split('\n')
			const cases = caseLinesOf(true)
			const start = lines.indexOf(cases[0])
			expect({
				step: lines.find((line) => line.includes('  tdd  ')),
				shown: lines.slice(start, start + cases.length + block.length),
				changedOutside: lines.some((line) => line.includes('changed outside tdd red')),
			}).toEqual({
				step: `FAIL  tdd  3 of 3 case(s) of the change without a red receipt then a green one; ${fillMessage({ template: FILE_OPEN_REASON, values: { count: '1', files: TEST_FILE } })}`,
				shown: [...cases, ...block],
				changedOutside: false,
			})
		})
	},
)
