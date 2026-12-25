/**
 * V4, V5, V11 of design FRZ-1: `tdd green` on the rows of a file a red left open (the 3.11 shape: one row revised, two
 * refused) refuses every row with the open note and prints the file's block once, each refused row with its route;
 * after a later edit of the file the note and the block say it was edited since, never "tests are frozen after red";
 * a red-receipted case gone from a file a later red left open is refused with the file-open detail.
 */
import { appendFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import { createLotVitestPackage, reviseInStation } from '../../test/tdd-store-lot-package.ts'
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
import { GREEN_BALANCE_DETAILS } from '../lib/tdd/green-books.constants.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { FROZEN_AFTER_RED } from '../lib/tdd/tdd.constants.ts'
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
const TWICE_STUB =
	"export function twice(value: number): number {\n\tthrow new Error('not implemented: twice')\n}\n"
const TEST_FILE = 'src/add.test.ts'
const ONE_CASE = `${TEST_FILE}::add > one plus two → three`
const TWO_CASE = `${TEST_FILE}::add > two plus two → four`
const THREE_CASE = `${TEST_FILE}::add > three plus three → six`
const TWICE_CASE = `${TEST_FILE}::add > twice two → four`
/** Both open headers begin so: the file's block starts at the first line that does. */
const OPEN_PREFIX = `open  ${TEST_FILE}  `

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
const TWICE_CALL = "\tit('twice two → four', () => { expect(twice(2)).toBe(4) })"

/**
 * The 3.11 shape: the base holds add and its one case; the lot revises that case in a test-writer station and adds two
 * cases that pass on the base too, then runs red, which refuses both and leaves the file open. Its worktree and lot name.
 */
async function openLot(): Promise<{ root: string; lot: string }> {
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

/** The note of a row of the open file: one the red refused, or one with no refusal of its own. */
function noteOf(params: { refused: boolean; edited: boolean }): string {
	const state = params.edited ? OPEN_NOTE_STATES.edited : OPEN_NOTE_STATES.open
	return params.refused
		? fillMessage({ template: OPEN_NOTE_SELF, values: { state } })
		: fillMessage({ template: OPEN_NOTE_OTHER, values: { state, count: '2' } })
}

/**
 * A lot whose red froze the file with a red row (twice, on its stub), then the file edited: that row removed and a row
 * passing on the base too added, so the second red refuses it and leaves the file open. Its worktree.
 */
async function orphanedOnOpenLot(): Promise<string> {
	const { root } = createLotVitestPackage({
		dialecte: GATE_CONFIG,
		files: { 'src/add.ts': ADD, 'src/twice.ts': TWICE_STUB, [TEST_FILE]: addTestOf([ONE_CALL]) },
	})
	writeFiles({ root, files: { [TEST_FILE]: addTestOf([ONE_CALL, TWICE_CALL]) } })
	await runTdd({ cwd: root, argv: ['red'], now: () => NOW })
	writeFiles({ root, files: { [TEST_FILE]: addTestOf([ONE_CALL, TWO_CALL]) } })
	await runTdd({ cwd: root, argv: ['red'], now: () => NOW })
	return root
}

/** Green's exit code and output lines: what each row reads. */
type Green = { exitCode: number; lines: string[] }

/** What a V4/V5 row reads of green: the first three rows, the open block once after them, no frozen-after-red text. */
function openBlockShapeOf(green: Green): unknown {
	const headers = green.lines.filter((line) => line.startsWith(OPEN_PREFIX))
	const start = green.lines.indexOf(headers[0] ?? OPEN_PREFIX)
	const end = green.lines.indexOf(FILE_OPEN_THEN, start)
	return {
		exitCode: green.exitCode,
		rows: green.lines.slice(0, 3),
		block: start < 0 || end < 0 ? [] : green.lines.slice(start, end + 1),
		headers: headers.length,
		blockAfterRows: start >= 3,
		frozenAfterRed: green.lines.some((line) => line.includes(FROZEN_AFTER_RED)),
	}
}

/** What a V4/V5 row expects: each row refused with its open note, the block printed once after them. */
function openBlockExpected(params: { root: string; lot: string; edited: boolean }): unknown {
	return {
		exitCode: 1,
		rows: [
			`refused  ${ONE_CASE}  ${noteOf({ refused: false, edited: params.edited })}`,
			`refused  ${TWO_CASE}  ${noteOf({ refused: true, edited: params.edited })}`,
			`refused  ${THREE_CASE}  ${noteOf({ refused: true, edited: params.edited })}`,
		],
		block: openLinesOf(params),
		headers: 1,
		blockAfterRows: true,
		frozenAfterRed: false,
	}
}

/**
 * `build`: the lot before green, with what the row expects of green (read before green writes its receipts);
 * `read`: what the row reads of green's output.
 */
type Row = {
	title: string
	build: () => Promise<{ root: string; expected: unknown }>
	read: (green: Green) => unknown
}

describe('tdd green on the rows of an open file', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each<Row>([
		{
			title:
				'V4 · the file as red left it open -> every row refused with the open note, the block names each refused row and its route, once',
			build: async () => {
				const { root, lot } = await openLot()
				return { root, expected: openBlockExpected({ root, lot, edited: false }) }
			},
			read: openBlockShapeOf,
		},
		{
			title:
				'V5 · the file edited after the red that left it open -> the edited-since note and block, once, never tests are frozen after red',
			build: async () => {
				const { root, lot } = await openLot()
				const expected = openBlockExpected({ root, lot, edited: true })
				appendFileSync(join(root, TEST_FILE), 'export const editedAfterTheRed = true\n')
				return { root, expected }
			},
			read: openBlockShapeOf,
		},
		{
			title:
				'V11 · a red-receipted case removed from its frozen file, a later red leaving the file open -> its orphan line carries the file-open detail, never tests are frozen after red',
			build: async () => ({
				root: await orphanedOnOpenLot(),
				expected: {
					orphan: [`refused  ${TWICE_CASE}  ${GREEN_BALANCE_DETAILS['file-open']}`],
					frozenAfterRed: false,
				},
			}),
			read: (green) => ({
				orphan: green.lines.filter((line) => line.startsWith(`refused  ${TWICE_CASE}  `)),
				frozenAfterRed: green.lines.some((line) => line.includes(FROZEN_AFTER_RED)),
			}),
		},
	])('$title', async (row) => {
		const { root, expected } = await row.build()

		const green = await runTdd({ cwd: root, argv: ['green'], now: () => NOW })

		expect(row.read({ exitCode: green.exitCode, lines: green.output.split('\n') })).toEqual(
			expected,
		)
	})
})
