/**
 * V9, V9b of design FRZ-1, read through the one reader `fileFreezeOf`: a red never turns a file frozen at its hash
 * into an open one (a targeted re-red naming one refused row, a no-edit re-red with one row refused), and a test file
 * its own loop left open but a dependent's red froze is named in `files` only, never in `open`.
 */
import { writeFiles } from '../../test/scratch-repository.ts'
import { createLotVitestPackage } from '../../test/tdd-store-lot-package.ts'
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

const RED_AT = new Date('2026-12-24T12:00:00.000Z')
const AGAIN_AT = new Date('2026-12-24T13:00:00.000Z')
const GATE_CONFIG = { gate: { fast: [{ name: 'check', run: 'true' }] } }
const ADD = 'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const TWICE_STUB =
	"export function twice(value: number): number {\n\tthrow new Error('not implemented: twice')\n}\n"
const TEST_FILE = 'src/add.test.ts'
const TWO_CASE = `${TEST_FILE}::add > two plus two → four`

/** The add test file: one case of the base, a new case passing on the base too (refused), a red case on the stub. */
const ADD_TEST = [
	"import { add } from './add.ts'",
	"import { twice } from './twice.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one plus two → three', () => { expect(add(1, 2)).toBe(3) })",
	"\tit('two plus two → four', () => { expect(add(2, 2)).toBe(4) })",
	"\tit('twice two → four', () => { expect(twice(2)).toBe(4) })",
	'})',
	'',
].join('\n')

/** A test file whose one new case passes on the base too, so its own red leaves it open; it exports a value. */
const SHARED_FILE = 'src/shared.test.ts'
const SHARED_TEST = [
	"import { add } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	'export const LEFT = 2',
	"describe('shared', () => {",
	"\tit('left plus left → four', () => { expect(add(LEFT, LEFT)).toBe(4) })",
	'})',
	'',
].join('\n')

/** A test file importing the shared one, its one case red on the stub: its red freezes the shared file it depends on. */
const DEPENDENT_FILE = 'src/twice.test.ts'
const DEPENDENT_TEST = [
	"import { LEFT } from './shared.test.ts'",
	"import { twice } from './twice.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('twice', () => {",
	"\tit('twice left → four', () => { expect(twice(LEFT)).toBe(4) })",
	'})',
	'',
].join('\n')

/** The lot: the base holds add, the twice stub and the add file's base case. Its worktree. */
function lotPackage(): string {
	return createLotVitestPackage({
		dialecte: GATE_CONFIG,
		files: {
			'src/add.ts': ADD,
			'src/twice.ts': TWICE_STUB,
			[TEST_FILE]: [
				"import { add } from './add.ts'",
				"import { describe, expect, it } from 'vitest'",
				"describe('add', () => {",
				"\tit('one plus two → three', () => { expect(add(1, 2)).toBe(3) })",
				'})',
				'',
			].join('\n'),
		},
	}).root
}

/** The add file frozen by a red that proved its red case and refused its passing one. Its worktree. */
async function frozenWithRefusedRow(): Promise<string> {
	const root = lotPackage()
	writeFiles({ root, files: { [TEST_FILE]: ADD_TEST } })
	await runTdd({ cwd: root, argv: ['red'], now: () => RED_AT })
	return root
}

/** The ledger of the worktree; empty when unreadable (the case then fails on its assertion). */
function ledgerIn(root: string): TddLedger {
	const ledger = readLedger(root)
	return 'failure' in ledger ? { version: 3, entries: [] } : ledger
}

/** The hash of `file` its last receipt carries: its bytes at the last red, unchanged since in every row. */
function hashOf(params: { ledger: TddLedger; file: string }): string {
	return (
		[...params.ledger.entries]
			.reverse()
			.find((entry): entry is TddReceipt => entry.kind !== 'freeze' && entry.file === params.file)
			?.testFileHash ?? ''
	)
}

type Row = {
	title: string
	/** Builds the worktree and runs the red under test; the file whose state is read. */
	scene: () => Promise<{ root: string; file: string }>
	/** The refused rows of `file` the last red wrote. */
	refused: string[]
}

describe(
	'a red never records open a file it freezes or keeps frozen',
	{
		timeout: LOT_TDD_SCENARIO_TIMEOUT,
	},
	() => {
		it.each<Row>([
			{
				title:
					'V9 · a targeted re-red naming the one refused row of a file frozen at its hash -> the refused receipt written, the file stays frozen, no open record',
				scene: async () => {
					const root = await frozenWithRefusedRow()
					await runTdd({ cwd: root, argv: ['red', TWO_CASE], now: () => AGAIN_AT })
					return { root, file: TEST_FILE }
				},
				refused: [TWO_CASE],
			},
			{
				title:
					'V9 · a no-edit re-red of that frozen file, its one passing row refused again -> the refused receipt written, the file stays frozen, no open record',
				scene: async () => {
					const root = await frozenWithRefusedRow()
					await runTdd({ cwd: root, argv: ['red'], now: () => AGAIN_AT })
					return { root, file: TEST_FILE }
				},
				refused: [TWO_CASE],
			},
			{
				title:
					'V9b · a test file its own red left open, frozen by the red of a test file importing it -> named in files only, never in open',
				scene: async () => {
					const root = lotPackage()
					writeFiles({
						root,
						files: { [SHARED_FILE]: SHARED_TEST, [DEPENDENT_FILE]: DEPENDENT_TEST },
					})
					await runTdd({ cwd: root, argv: ['red'], now: () => AGAIN_AT })
					return { root, file: SHARED_FILE }
				},
				refused: [`${SHARED_FILE}::shared > left plus left → four`],
			},
		])('$title', async (row) => {
			const { root, file } = await row.scene()

			const ledger = ledgerIn(root)
			const last = ledger.entries.filter((entry) => entry.at === AGAIN_AT.toISOString())
			const hash = hashOf({ ledger, file })
			expect({
				refused: last
					.filter((entry): entry is TddReceipt => entry.kind === 'refused' && entry.file === file)
					.map((entry) => `${entry.file}::${entry.name}`),
				openNamed: last.some(
					(entry) => entry.kind === 'freeze' && (entry as TddFreeze).open?.[file] !== undefined,
				),
				state: fileFreezeOf({ ledger, file, hash }),
			}).toEqual({ refused: row.refused, openNamed: false, state: { kind: 'frozen' } })
		})
	},
)
