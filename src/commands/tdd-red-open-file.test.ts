/**
 * V1, V2 of design FRZ-1: a red run that leaves a test file with a refused row and no red row records it open, with
 * its hash and its refused rows, in the run's freeze entry, and its summary names it open; a file with a red row
 * beside its refused one is frozen, never open.
 */
import { writeFiles } from '../../test/scratch-repository.ts'
import { createLotVitestPackage, reviseInStation } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fileFreezeOf } from '../lib/tdd/file-freeze.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { TddFreeze, TddLedger, TddReceipt } from '../lib/tdd/tdd.types.ts'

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

/** The add test file holding `calls` under `describe('add')`, with the imports its calls need. */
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

/** The test file's hash the last red saw: the one its receipts carry. */
function hashOf(ledger: TddLedger): string | undefined {
	return [...ledger.entries]
		.reverse()
		.find((entry): entry is TddReceipt => entry.kind !== 'freeze' && entry.file === TEST_FILE)
		?.testFileHash
}

/** The ledger of the worktree; fails the case on an unreadable one. */
function ledgerIn(root: string): TddLedger {
	const ledger = readLedger(root)
	if ('failure' in ledger) throw new Error(ledger.failure)
	return ledger
}

/** The refused receipts the last red wrote for the test file, each as its row and reason. */
function refusedRowsOf(ledger: TddLedger): Array<{ row: string; reason: string }> {
	return ledger.entries
		.filter((entry): entry is TddReceipt => entry.kind === 'refused' && entry.file === TEST_FILE)
		.map((entry) => ({ row: `${entry.file}::${entry.name}`, reason: entry.reason ?? '' }))
}

/** The freeze entries of the ledger. */
function freezesOf(ledger: TddLedger): TddFreeze[] {
	return ledger.entries.filter((entry): entry is TddFreeze => entry.kind === 'freeze')
}

/** A lot whose base holds add and its one case; the lot's test file written with `calls`, `revised` declared. Its worktree. */
async function lotWith(params: { calls: string[]; revised?: string }): Promise<string> {
	const { root, lot } = createLotVitestPackage({
		dialecte: GATE_CONFIG,
		files: { 'src/add.ts': ADD, 'src/twice.ts': TWICE_STUB, [TEST_FILE]: addTestOf([ONE_CALL]) },
	})
	writeFiles({ root, files: { [TEST_FILE]: addTestOf(params.calls) } })
	if (params.revised)
		await reviseInStation({
			root,
			lot,
			entries: [{ case: params.revised, reason: 'the review asked for the zero case' }],
		})
	return root
}

/** Red's last summary line. */
function summaryOf(output: string): string {
	return (
		output
			.split('\n')
			.filter((line) => line.startsWith('tdd red:'))
			.at(-1) ?? ''
	)
}

/**
 * What a row reads after red, and what it must be (with the file's `fileFreezeOf` state, which the act reads for
 * every row): read from the ledger and red's output.
 */
type Check = (params: { ledger: TddLedger; output: string }) => {
	actual: Record<string, unknown>
	expected: unknown
}

/** `calls`: the lot's test file; `revised`: the case declared revised; `check`: the row's expected shape. */
type Row = { title: string; calls: string[]; revised?: string; check: Check }

describe('tdd red records a file it leaves open', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each<Row>([
		{
			title:
				'V1 · a red on a file with two refused rows and one revised row -> its freeze entry holds open[file] with the hash and both rows; files does not name it; it reads open; the summary says nothing frozen; open: the file',
			calls: [ONE_REVISED_CALL, TWO_CALL, THREE_CALL],
			revised: ONE_CASE,
			check: ({ ledger, output }) => {
				const summary = summaryOf(output)
				return {
					actual: {
						entries: freezesOf(ledger).map((entry) => ({
							frozen: TEST_FILE in entry.files,
							open: entry.open?.[TEST_FILE],
						})),
						summaryTail: summary.slice(summary.indexOf('nothing frozen')),
					},
					expected: {
						entries: [
							{
								frozen: false,
								open: { hash: hashOf(ledger), refused: refusedRowsOf(ledger) },
							},
						],
						summaryTail: `nothing frozen; open: ${TEST_FILE}`,
						state: { kind: 'open', refused: refusedRowsOf(ledger) },
					},
				}
			},
		},
		{
			title:
				'V2 · a red on a file with a refused row and a red row -> the file is in files, not in open, and reads frozen',
			calls: [ONE_CALL, TWO_CALL, TWICE_CALL],
			check: ({ ledger }) => {
				const [entry] = freezesOf(ledger)
				return {
					actual: {
						refused: refusedRowsOf(ledger).map(({ row }) => row),
						frozen: entry?.files[TEST_FILE],
						open: entry?.open?.[TEST_FILE],
					},
					expected: {
						refused: [TWO_CASE],
						frozen: hashOf(ledger),
						open: undefined,
						state: { kind: 'frozen' },
					},
				}
			},
		},
	])('$title', async (row) => {
		const root = await lotWith(row)

		const red = await runTdd({ cwd: root, argv: ['red'], now: () => NOW })

		const ledger = ledgerIn(root)
		const { actual, expected } = row.check({ ledger, output: red.output })
		expect({
			...actual,
			state: fileFreezeOf({ ledger, file: TEST_FILE, hash: hashOf(ledger) ?? '' }),
		}).toEqual(expected)
	})
})
