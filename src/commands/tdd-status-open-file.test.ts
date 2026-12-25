/**
 * V7, V5c of design FRZ-1: `tdd status` on a file a red left open prints each row with the open note, read from the
 * recorded rows, then the file's block naming each refused row and its route; never "changed outside tdd red". On a
 * file edited since that red it prints the same lines as the gate: the edited-since note and header. `--json` carries
 * the file in `openFiles` with its recorded rows (`editedSince: true` when edited), never in `unfrozen`.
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
	FILE_OPEN_ROUTE,
	FILE_OPEN_ROW,
	FILE_OPEN_THEN,
	OPEN_NOTE_OTHER,
	OPEN_NOTE_SELF,
	OPEN_NOTE_STATES,
} from '../lib/tdd/file-freeze.constants.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { OpenFileRead, TddReceipt } from '../lib/tdd/tdd.types.ts'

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

/** The refused rows the red recorded for the open file, read from its refused receipts: each row and its reason. */
function refusedRowsOf(root: string): OpenFileRead['refused'] {
	const ledger = readLedger(root)
	if ('failure' in ledger) return []
	return ledger.entries
		.filter((entry): entry is TddReceipt => entry.kind === 'refused' && entry.file === TEST_FILE)
		.map((entry) => ({ row: `${entry.file}::${entry.name}`, reason: entry.reason ?? '' }))
}

/** What a `--json` row reads: the open files, and whether `unfrozen` names the test file. */
function jsonShapeOf(output: string): unknown {
	const state = JSON.parse(output) as { openFiles?: unknown; unfrozen?: string[] }
	return { openFiles: state.openFiles, unfrozenNamesIt: state.unfrozen?.includes(TEST_FILE) }
}

/** What a `--json` row expects: the file open with its recorded rows, edited since or not; `unfrozen` without it. */
function jsonExpected(params: { root: string; edited: boolean }): unknown {
	const open: OpenFileRead = {
		file: TEST_FILE,
		refused: refusedRowsOf(params.root),
		...(params.edited && { editedSince: true as const }),
	}
	return { openFiles: [open], unfrozenNamesIt: false }
}

/** `argv`: the status command; `edited`: the file edited since its red; `read`: what the row reads of its output; `expected`: what that must be. */
type Row = {
	title: string
	argv: string[]
	edited: boolean
	/** The text written at the end of the test file after the red (none: the file as red left it). */
	appended: string
	read: (output: string) => unknown
	expected: (params: { root: string; lot: string; edited: boolean }) => unknown
}

const TEXT = {
	read: (output: string): unknown => output.split('\n'),
	expected: (params: { root: string; lot: string; edited: boolean }): unknown => [
		...caseLinesOf(params.edited),
		...openLinesOf(params),
	],
}

const JSON_FORM = { read: jsonShapeOf, expected: jsonExpected }

describe('tdd status on an open file', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each<Row>([
		{
			title:
				'V7 · tdd status on an open file -> each row with the open note, then the block with each refused row and its route',
			argv: ['status'],
			edited: false,
			appended: '',
			...TEXT,
		},
		{
			title:
				'V7 · tdd status --json on an open file -> openFiles holds the file with its recorded rows; unfrozen does not name it',
			argv: ['status', '--json'],
			edited: false,
			appended: '',
			...JSON_FORM,
		},
		{
			title:
				'V5c · tdd status on an open file edited since its red -> each row with the edited-since note, then the edited-since block',
			argv: ['status'],
			edited: true,
			appended: 'export const editedAfterTheRed = true\n',
			...TEXT,
		},
		{
			title:
				'V5c · tdd status --json on an open file edited since its red -> openFiles holds the file with its recorded rows and editedSince; unfrozen does not name it',
			argv: ['status', '--json'],
			edited: true,
			appended: 'export const editedAfterTheRed = true\n',
			...JSON_FORM,
		},
	])('$title', async (row) => {
		const { root, lot } = await openLot()
		appendFileSync(join(root, TEST_FILE), row.appended)

		const status = await runTdd({ cwd: root, argv: row.argv, now: () => NOW })

		expect(row.read(status.output)).toEqual(row.expected({ root, lot, edited: row.edited }))
	})
})
