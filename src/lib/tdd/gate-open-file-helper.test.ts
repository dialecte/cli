/**
 * V6b of design FRZ-1: a helper (test code that is not a test file) changed outside any red keeps its own text at the
 * gate, "test code changed outside tdd red", while the test file that depends on it stays frozen at its bytes: the
 * open state is a test file's, never a helper's.
 */
import { writeFiles } from '../../../test/scratch-repository.ts'
import { createLotVitestPackage } from '../../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { runTdd } from '../../commands/tdd.ts'
import { readPackageJson } from '../package-json.ts'
import { checkTddReceipts } from './check-tdd-receipts.ts'
import { fileFreezeOf } from './file-freeze.ts'
import { readLedger } from './tdd-files.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { TddLedger, TddReceipt } from './tdd.types.ts'

// the lot package stubs XDG_STATE_HOME and git's config into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-12-24T12:00:00.000Z')
const GATE_CONFIG = { gate: { fast: [{ name: 'check', run: 'true' }] } }
const TWICE_STUB =
	"export function twice(value: number): number {\n\tthrow new Error('not implemented: twice')\n}\n"
const TEST_FILE = 'src/twice.test.ts'
const HELPER = 'test/expected.ts'
const TWICE_TEST = [
	"import { EXPECTED } from '../test/expected.ts'",
	"import { twice } from './twice.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('twice', () => {",
	"\tit('twice two → four', () => { expect(twice(2)).toBe(EXPECTED) })",
	'})',
	'',
].join('\n')

/** The lot: a red case on the stub reading the helper; red freezes both, then the helper is edited. Its worktree. */
async function helperEditedLot(): Promise<string> {
	const { root } = createLotVitestPackage({
		dialecte: GATE_CONFIG,
		files: { 'src/twice.ts': TWICE_STUB },
	})
	writeFiles({ root, files: { [TEST_FILE]: TWICE_TEST, [HELPER]: 'export const EXPECTED = 4\n' } })
	await runTdd({ cwd: root, argv: ['red'], now: () => NOW })
	writeFiles({ root, files: { [HELPER]: 'export const EXPECTED = 2 + 2\n' } })
	return root
}

/** The ledger of the worktree; empty when unreadable (the case then fails on its assertion). */
function ledgerIn(root: string): TddLedger {
	const ledger = readLedger(root)
	return 'failure' in ledger ? { version: 3, entries: [] } : ledger
}

describe(
	'the gate on a helper changed outside any red',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('V6b · a helper edited after the red that froze it -> the gate keeps test code changed outside tdd red for it, no open line; its test file reads frozen', async () => {
			const root = await helperEditedLot()
			const ledger = ledgerIn(root)
			const hash =
				[...ledger.entries]
					.reverse()
					.find((entry): entry is TddReceipt => entry.kind !== 'freeze' && entry.file === TEST_FILE)
					?.testFileHash ?? ''

			const check = await checkTddReceipts({
				root,
				packageJson: readPackageJson(root),
				measureLot: true,
			})

			expect({
				reason: check.reason,
				openLine: (check.lines ?? []).some((line) => line.startsWith('open  ')),
				testFile: fileFreezeOf({ ledger, file: TEST_FILE, hash }),
			}).toEqual({
				reason: `test code changed outside tdd red: ${HELPER}`,
				openLine: false,
				testFile: { kind: 'frozen' },
			})
		})
	},
)
