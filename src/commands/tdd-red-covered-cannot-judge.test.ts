import {
	askedLabels,
	cannotJudgeRouteOf,
	caseLineOf,
	escaped,
	receiptsOfCase,
	redOnBaseLineOf,
	statusLineOf,
} from '../../test/red-b-lot-lines.ts'
/**
 * A covered case the lot base cannot judge (design RDB-1a D8; judge rows J5a, J5a', J5b, J19-J19d, step 1 rows
 * 1.7a-1.7e): a test file whose load fails on a missing module the lot adds, or a case that reads a git-ignored input,
 * is refused under a file entry naming the exact-entry route, and recorded `revised` under an exact entry once the
 * base was tried; any other load failure, or a base red, never is.
 */
import {
	HELPER_FILE,
	HELPER_REVISION_REASON,
	LACKS_INPUT_PIN,
	SUM_CASE_ID,
	SUM_CASE_TITLE,
	SUM_TEST_FILE,
	OBJECT_IS_SUFFIX,
} from '../../test/red-b-lot.constants.ts'
import { redBGreen, redBLotRevised, redBRed } from '../../test/red-b-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runCasesOnBase } from '../lib/tdd/base-red.ts'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { RedBFile, RedBLotParts } from '../../test/red-b-lot.types.ts'

// the base runs `tdd red` asks for, counted: an exact entry records `revised` only after its base run
vi.mock('../lib/tdd/base-red.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../lib/tdd/base-red.ts')>()
	return { ...actual, runCasesOnBase: vi.fn(actual.runCasesOnBase) }
})

beforeEach(function clearBaseRuns() {
	vi.mocked(runCasesOnBase).mockClear()
})

// the lots stub XDG_STATE_HOME and git's config into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const REASON = HELPER_REVISION_REASON
/** The refusal's prefix: the failure's kind (whatever the runner reports) and `(not a red)`. */
const NOT_A_RED_PREFIX = '[a-z-]+ \\(not a red\\): '

const TOTAL_MODULE = 'src/total.ts'
const TOTAL_MODULE_TEXT = 'export const TOTAL = 3\n'
function HELPER_IMPORTING_TOTAL(from: string): string {
	return `import { TOTAL } from '${from}'\nexport function expectedTotal(): number {\n\treturn TOTAL\n}\n`
}

/** 1.7a's lot: the corrected helper imports `TOTAL` at top level from `src/total.ts`, which the lot adds. */
const ADDED_MODULE_LOT: RedBLotParts = {
	phase: 3,
	helperAtPhase3: HELPER_IMPORTING_TOTAL('../src/total.ts'),
	phase3Files: { [TOTAL_MODULE]: TOTAL_MODULE_TEXT },
}

/** 1.7b's lot: the case reads `fixtures/total.json`, which git ignores: present at head, absent on the base copy. */
const IGNORED_INPUT_FILE: RedBFile = {
	file: SUM_TEST_FILE,
	imports: ["import { readFileSync } from 'node:fs'"],
	cases: [
		{
			title: SUM_CASE_TITLE,
			expectation:
				"expect(sum(1, 2) + Number(readFileSync('fixtures/total.json', 'utf8'))).toBe(expectedTotal())",
		},
	],
}
const IGNORED_INPUT_LOT: RedBLotParts = {
	phase: 3,
	files: [IGNORED_INPUT_FILE],
	baseFiles: { '.gitignore': 'node_modules\n.dialecte/\nfixtures/\n' },
	headFiles: { 'fixtures/total.json': '0' },
}

describe(
	'tdd red: the base cannot run a covered case',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('1.7a a lot-added module the helper imports, a helper entry → refused (not a red) with the exact-entry route (J5a)', async () => {
			const lot = await redBLotRevised({ parts: ADDED_MODULE_LOT, entries: [HELPER_FILE] })

			const red = await redBRed({ root: lot.root })
			const last = receiptsOfCase({ root: lot.root, id: SUM_CASE_ID }).at(-1)

			expect({
				line: caseLineOf({ output: red.output, id: SUM_CASE_ID }),
				receipt: last && { kind: last.kind, onLotBase: last.onLotBase },
			}).toEqual({
				line: expect.stringMatching(
					new RegExp(
						`^refused {2}${escaped(SUM_CASE_ID)} {2}${NOT_A_RED_PREFIX}.+; ${escaped(
							cannotJudgeRouteOf({ id: SUM_CASE_ID, lot: lot.lot.name }),
						)}$`,
					),
				),
				receipt: { kind: 'refused', onLotBase: true },
			})
		})

		it('1.7c the same lot with an exact entry → revised with the entry’s reason after one base run; green then runs revised (J19, G9)', async () => {
			const lot = await redBLotRevised({ parts: ADDED_MODULE_LOT, entries: [SUM_CASE_ID] })

			const red = await redBRed({ root: lot.root })
			const green = await redBGreen(lot.root)

			expect({
				redLine: caseLineOf({ output: red.output, id: SUM_CASE_ID }),
				baseRuns: askedLabels(),
				greenLine: caseLineOf({ output: green.output, id: SUM_CASE_ID }),
				greenExit: green.exitCode,
			}).toEqual({
				redLine: statusLineOf({
					label: 'revised',
					id: SUM_CASE_ID,
					detail: `${REASON}  the base can't load src/total.ts`,
				}),
				baseRuns: [[SUM_CASE_ID]],
				greenLine: statusLineOf({
					label: 'revised',
					id: SUM_CASE_ID,
					detail: "the base can't load src/total.ts",
				}),
				greenExit: 0,
			})
		})

		it('1.7b a git-ignored input the base copy lacks, a helper entry → refused, the missing input, the exact-entry route (J5b)', async () => {
			const lot = await redBLotRevised({ parts: IGNORED_INPUT_LOT, entries: [HELPER_FILE] })

			const red = await redBRed({ root: lot.root })
			const last = receiptsOfCase({ root: lot.root, id: SUM_CASE_ID }).at(-1)

			expect({
				line: caseLineOf({ output: red.output, id: SUM_CASE_ID }),
				receipt: last && { kind: last.kind, onLotBase: last.onLotBase },
			}).toEqual({
				line: statusLineOf({
					label: 'refused',
					id: SUM_CASE_ID,
					detail: `${LACKS_INPUT_PIN}; ${cannotJudgeRouteOf({ id: SUM_CASE_ID, lot: lot.lot.name })}`,
				}),
				receipt: { kind: 'refused', onLotBase: true },
			})
		})

		it('1.7b the same lot with an exact entry → revised after one base run (J19b)', async () => {
			const lot = await redBLotRevised({ parts: IGNORED_INPUT_LOT, entries: [SUM_CASE_ID] })

			const red = await redBRed({ root: lot.root })

			expect({
				line: caseLineOf({ output: red.output, id: SUM_CASE_ID }),
				baseRuns: askedLabels(),
			}).toEqual({
				line: statusLineOf({
					label: 'revised',
					id: SUM_CASE_ID,
					detail: `${REASON}  the base gives no answer (it lacks a file the test reads)`,
				}),
				baseRuns: [[SUM_CASE_ID]],
			})
		})
	},
)

describe(
	'tdd red: what an exact entry never turns into revised',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('1.7d a module the lot modifies to add TOTAL, an exact entry → the case runs on the base and is red there, not revised (J19d)', async () => {
			const lot = await redBLotRevised({
				parts: {
					phase: 3,
					sumAtPhase2: `export const TOTAL = 3\nexport function sum(a: number, b: number): number {\n\treturn a + b\n}\n`,
					helperAtPhase3: HELPER_IMPORTING_TOTAL('../src/sum.ts'),
				},
				entries: [SUM_CASE_ID],
			})

			const red = await redBRed({ root: lot.root })

			expect({
				line: caseLineOf({ output: red.output, id: SUM_CASE_ID }),
				kinds: receiptsOfCase({ root: lot.root, id: SUM_CASE_ID }).map((receipt) => receipt.kind),
			}).toEqual({
				line: redOnBaseLineOf({
					id: SUM_CASE_ID,
					detail: `assertion: expected -1 to be undefined${OBJECT_IS_SUFFIX}`,
				}),
				kinds: ['red', 'red'],
			})
		})

		it('1.7e a base module throws at load before the lot-added one, an exact entry → refused with that error, no route, no revised (J5a′, J19c)', async () => {
			const lot = await redBLotRevised({
				parts: {
					phase: 3,
					files: [
						{
							file: SUM_TEST_FILE,
							imports: ["import './config.ts'", "import './total.ts'"],
							cases: [{ title: SUM_CASE_TITLE }],
						},
					],
					baseFiles: {
						'src/config.ts':
							"throw new Error('config broken on the base')\nexport const CONFIG = 0\n",
					},
					headFiles: {
						'src/config.ts': 'export const CONFIG = 1\n',
						'src/total.ts': TOTAL_MODULE_TEXT,
					},
				},
				entries: [SUM_CASE_ID],
			})

			const red = await redBRed({ root: lot.root })
			const last = receiptsOfCase({ root: lot.root, id: SUM_CASE_ID }).at(-1)

			expect({
				line: caseLineOf({ output: red.output, id: SUM_CASE_ID }),
				receipt: last && { kind: last.kind, onLotBase: last.onLotBase },
			}).toEqual({
				line: statusLineOf({
					label: 'refused',
					id: SUM_CASE_ID,
					detail: 'error (not a red): config broken on the base',
				}),
				receipt: { kind: 'refused', onLotBase: true },
			})
		})
	},
)
