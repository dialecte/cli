/**
 * `tdd red` over a case the lot base cannot run because the lot adds what its test reads (D3-D5):
 * - B3, B11: the lot adds a module its test imports; under an exact `lot revised` entry the case is recorded `revised`
 *   with the entry's reason, on both paths that judge a case on the base (a new case that ran green, a case whose call
 *   was rewritten after its red);
 * - B1-B12 (second describe): the base lacks a name the lot adds and the case reads; the refusal or the revision is
 *   followed by one evidence line per read name's target, directly under the case line; none for a timeout (guard).
 */
import {
	ADD_KEPT_AND_MULTIPLY_TEXT,
	HELPER_FILE as PRODUCT_HELPER_FILE,
	HELPER_TEST_TEXT,
	HELPER_TEXT as PRODUCT_HELPER_TEXT,
} from '../../test/base-red-lot-symbol.constants.ts'
import {
	cannotJudgeRouteOf,
	caseLineOf,
	lineUnderCaseOf,
	linesUnderCaseOf,
	lotSymbolEvidenceLineOf,
	receiptsOfCase,
	statusLineOf,
} from '../../test/red-b-lot-lines.ts'
import {
	HELPER_FILE,
	HELPER_REVISION_REASON,
	LOT_SYMBOL_EVIDENCE_HEAD,
	SUM_CASE_ID,
	SUM_CASE_TITLE,
	SUM_TEST_FILE,
} from '../../test/red-b-lot.constants.ts'
import { redBLotAt, redBRed, redBTestTextOf } from '../../test/red-b-lot.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import {
	ADDED_MODULE,
	ADDED_MODULE_TEXT,
	ADDED_ROW_ID,
	ADDED_ROW_TITLE,
	ADD_READING_ADDED_MODULE_TEST_TEXT,
	ADD_READING_TWO_ADDED_MODULES_TEST_TEXT,
	CANNOT_JUDGE_HEAD,
	HELPER_READING_KINDS_TEXT,
	KINDS_BASE_TEXT,
	KINDS_FILE,
	KINDS_LOT_TEXT,
	SETUP_MODULE,
	SETUP_MODULE_TEXT,
	SUM_IMPORT_OF_ADDED_MODULE,
	SUM_READING_ADDED_MODULE,
	SUM_REWRITTEN_CALL,
	WAITING_ON_MISSING_NAME_TEST_TEXT,
} from '../../test/tdd-red-lot-symbol.constants.ts'
import { ADD_CASE, REVISION_REASON } from '../../test/tdd-runners-base-red-workspace.constants.ts'
import { createBaseRedPackage } from '../../test/tdd-runners-base-red-workspace.ts'
import {
	ADD_FILE,
	ADD_IMPLEMENTED_TEXT,
	ADD_SUBTRACTING_TEXT,
	ADD_TEST_FILE,
} from '../../test/tdd-runners-node-workspace.constants.ts'
import { reviseInStation } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RedBFile } from '../../test/red-b-lot.types.ts'

// the lots stub XDG_STATE_HOME and git's config into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The cycle lot at phase 3 whose helper reads `KINDS`, a name the lot adds to `src/kinds.ts` (the base holds it), and throws on the base. */
async function lotReadingNewExport(params: { phase3Test?: RedBFile } = {}) {
	return await redBLotAt({
		phase: 3,
		baseFiles: { [KINDS_FILE]: KINDS_BASE_TEXT },
		headFiles: { [KINDS_FILE]: KINDS_LOT_TEXT },
		helperAtPhase3: HELPER_READING_KINDS_TEXT,
		...(params.phase3Test && {
			phase3Files: { [SUM_TEST_FILE]: redBTestTextOf(params.phase3Test) },
		}),
	})
}

/** The sum file with its one case's call rewritten after the red. */
const REWRITTEN_CALL_FILE: RedBFile = {
	file: SUM_TEST_FILE,
	cases: [{ title: SUM_CASE_TITLE, expectation: SUM_REWRITTEN_CALL }],
}

/** What the helper reads that the lot adds: the evidence line under the case. */
const KINDS_EVIDENCE_LINE = lotSymbolEvidenceLineOf({
	file: HELPER_FILE,
	names: 'KINDS',
	target: KINDS_FILE,
})

describe(
	'tdd red: the base cannot run a case, an exact revised entry',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT * 5 },
	() => {
		it('B3 a new test file importing a module the lot adds → revised with the entry’s reason, a revised receipt, exit 0', async () => {
			const root = await createBaseRedPackage({
				runner: 'vitest',
				committed: { [ADD_FILE]: ADD_SUBTRACTING_TEXT },
				written: {
					[ADD_FILE]: ADD_IMPLEMENTED_TEXT,
					[ADDED_MODULE]: ADDED_MODULE_TEXT,
					[ADD_TEST_FILE]: ADD_READING_ADDED_MODULE_TEST_TEXT,
				},
				revised: [ADD_CASE],
			})

			const red = await runTdd({ cwd: root, argv: ['red'], now: () => new Date() })

			expect({
				exitCode: red.exitCode,
				line: red.output.split('\n').find((line) => line.includes(`  ${ADD_CASE}`)),
				kinds: receiptsOfCase({ root, id: ADD_CASE }).map((receipt) => receipt.kind),
			}).toEqual({
				exitCode: 0,
				line: statusLineOf({
					label: 'revised',
					id: ADD_CASE,
					detail: `${REVISION_REASON}  the base can't load src/total.ts`,
				}),
				kinds: ['revised'],
			})
		})

		it('B11 a case whose call was rewritten after its red, now reading a module the lot adds → revised with the entry’s reason, a revised receipt', async () => {
			const lot = await redBLotAt({ phase: 2 })
			writeFiles({
				root: lot.root,
				files: {
					[ADDED_MODULE]: ADDED_MODULE_TEXT,
					[SUM_TEST_FILE]: redBTestTextOf({
						file: SUM_TEST_FILE,
						imports: [SUM_IMPORT_OF_ADDED_MODULE],
						cases: [{ title: SUM_CASE_TITLE, expectation: SUM_READING_ADDED_MODULE }],
					}),
				},
			})
			await reviseInStation({
				root: lot.root,
				lot: lot.lot,
				entries: [{ case: SUM_CASE_ID, reason: HELPER_REVISION_REASON }],
			})

			const red = await redBRed({ root: lot.root })

			expect({
				exitCode: red.exitCode,
				line: red.output.split('\n').find((line) => line.includes(`  ${SUM_CASE_ID}`)),
				kinds: receiptsOfCase({ root: lot.root, id: SUM_CASE_ID }).map((receipt) => receipt.kind),
			}).toEqual({
				exitCode: 0,
				line: statusLineOf({
					label: 'revised',
					id: SUM_CASE_ID,
					detail: `${HELPER_REVISION_REASON}  the base can't load src/total.ts`,
				}),
				kinds: ['red', 'revised'],
			})
		})
	},
)

describe(
	'tdd red: the base lacks a name the lot adds and the case reads',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT * 5 },
	() => {
		it('B1 the helper throws on a new export of a modified module, the call rewritten after the red, an exact entry → revised, the evidence under its line', async () => {
			const lot = await lotReadingNewExport({ phase3Test: REWRITTEN_CALL_FILE })
			await reviseInStation({
				root: lot.root,
				lot: lot.lot,
				entries: [{ case: SUM_CASE_ID, reason: HELPER_REVISION_REASON }],
			})

			const red = await redBRed({ root: lot.root })

			expect({
				exitCode: red.exitCode,
				lines: [
					caseLineOf({ output: red.output, id: SUM_CASE_ID }),
					lineUnderCaseOf({ output: red.output, id: SUM_CASE_ID }),
				],
				kinds: receiptsOfCase({ root: lot.root, id: SUM_CASE_ID }).map((receipt) => receipt.kind),
			}).toEqual({
				exitCode: 0,
				lines: [
					statusLineOf({
						label: 'revised',
						id: SUM_CASE_ID,
						detail: `${HELPER_REVISION_REASON}  the base gives no answer (type-error (not a red): Cannot read properties of undefined (reading 'total'))`,
					}),
					KINDS_EVIDENCE_LINE,
				],
				kinds: ['red', 'revised'],
			})
		})

		it('B1b a row added to an existing file, the helper the culprit, an exact entry → revised, the evidence under its line', async () => {
			const lot = await lotReadingNewExport({
				phase3Test: {
					file: SUM_TEST_FILE,
					cases: [{ title: SUM_CASE_TITLE }, { title: ADDED_ROW_TITLE }],
				},
			})
			await reviseInStation({
				root: lot.root,
				lot: lot.lot,
				entries: [{ case: ADDED_ROW_ID, reason: HELPER_REVISION_REASON }],
			})

			const red = await redBRed({ root: lot.root })

			expect([
				caseLineOf({ output: red.output, id: ADDED_ROW_ID }),
				lineUnderCaseOf({ output: red.output, id: ADDED_ROW_ID }),
			]).toEqual([
				statusLineOf({
					label: 'revised',
					id: ADDED_ROW_ID,
					detail: `${HELPER_REVISION_REASON}  the base gives no answer (type-error (not a red): Cannot read properties of undefined (reading 'total'))`,
				}),
				KINDS_EVIDENCE_LINE,
			])
		})

		it('B2 the same under a file entry → refused with the exact-entry route, the evidence under its line', async () => {
			const lot = await lotReadingNewExport({ phase3Test: REWRITTEN_CALL_FILE })
			await reviseInStation({
				root: lot.root,
				lot: lot.lot,
				entries: [{ case: SUM_TEST_FILE, reason: HELPER_REVISION_REASON }],
			})

			const red = await redBRed({ root: lot.root })

			const line = caseLineOf({ output: red.output, id: SUM_CASE_ID })
			expect({
				refused: line?.startsWith(`refused  ${SUM_CASE_ID}  type-error (not a red): `),
				route: line?.endsWith(`; ${cannotJudgeRouteOf({ id: SUM_CASE_ID, lot: lot.lot.name })}`),
				under: lineUnderCaseOf({ output: red.output, id: SUM_CASE_ID }),
			}).toEqual({ refused: true, route: true, under: KINDS_EVIDENCE_LINE })
		})

		it('B5 the call unchanged, only the helper reads a new export of a modified module and throws, an exact entry → revised, the evidence under its line', async () => {
			const lot = await lotReadingNewExport()
			await reviseInStation({
				root: lot.root,
				lot: lot.lot,
				entries: [{ case: SUM_CASE_ID, reason: HELPER_REVISION_REASON }],
			})

			const red = await redBRed({ root: lot.root })

			expect([
				caseLineOf({ output: red.output, id: SUM_CASE_ID }),
				lineUnderCaseOf({ output: red.output, id: SUM_CASE_ID }),
			]).toEqual([
				statusLineOf({
					label: 'revised',
					id: SUM_CASE_ID,
					detail: `${HELPER_REVISION_REASON}  the base gives no answer (type-error (not a red): Cannot read properties of undefined (reading 'total'))`,
				}),
				KINDS_EVIDENCE_LINE,
			])
		})

		it('B4 a new test file of a module the lot adds, no entry → refused as the base cannot judge it, the evidence under its line', async () => {
			const root = await createBaseRedPackage({
				runner: 'vitest',
				committed: { [ADD_FILE]: ADD_SUBTRACTING_TEXT },
				written: {
					[ADD_FILE]: ADD_IMPLEMENTED_TEXT,
					[ADDED_MODULE]: ADDED_MODULE_TEXT,
					[ADD_TEST_FILE]: ADD_READING_ADDED_MODULE_TEST_TEXT,
				},
			})

			const red = await runTdd({ cwd: root, argv: ['red'], now: () => new Date() })

			expect({
				refused: caseLineOf({ output: red.output, id: ADD_CASE })?.startsWith(
					`refused  ${ADD_CASE}  ${CANNOT_JUDGE_HEAD}`,
				),
				under: lineUnderCaseOf({ output: red.output, id: ADD_CASE }),
			}).toEqual({
				refused: true,
				under: lotSymbolEvidenceLineOf({
					file: ADD_TEST_FILE,
					names: 'TOTAL',
					target: ADDED_MODULE,
				}),
			})
		})

		it('B4b a new test file reading two modules the lot adds, one by a side-effect import, no entry → refused, one evidence line per target, sorted, its exports for the side-effect import', async () => {
			const root = await createBaseRedPackage({
				runner: 'vitest',
				committed: { [ADD_FILE]: ADD_SUBTRACTING_TEXT },
				written: {
					[ADD_FILE]: ADD_IMPLEMENTED_TEXT,
					[ADDED_MODULE]: ADDED_MODULE_TEXT,
					[SETUP_MODULE]: SETUP_MODULE_TEXT,
					[ADD_TEST_FILE]: ADD_READING_TWO_ADDED_MODULES_TEST_TEXT,
				},
			})

			const red = await runTdd({ cwd: root, argv: ['red'], now: () => new Date() })

			expect({
				refused: caseLineOf({ output: red.output, id: ADD_CASE })?.startsWith(
					`refused  ${ADD_CASE}  ${CANNOT_JUDGE_HEAD}`,
				),
				under: linesUnderCaseOf({ output: red.output, id: ADD_CASE, count: 2 }),
			}).toEqual({
				refused: true,
				under: [
					lotSymbolEvidenceLineOf({
						file: ADD_TEST_FILE,
						names: 'its exports',
						target: SETUP_MODULE,
					}),
					lotSymbolEvidenceLineOf({ file: ADD_TEST_FILE, names: 'TOTAL', target: ADDED_MODULE }),
				],
			})
		})

		it('B12 a new test file, no entry, whose helper throws on a new export of a modified module → refused as the base cannot judge it, the evidence under its line', async () => {
			const root = await createBaseRedPackage({
				runner: 'vitest',
				committed: { [ADD_FILE]: ADD_SUBTRACTING_TEXT },
				written: {
					[ADD_FILE]: ADD_KEPT_AND_MULTIPLY_TEXT,
					[PRODUCT_HELPER_FILE]: PRODUCT_HELPER_TEXT,
					[ADD_TEST_FILE]: HELPER_TEST_TEXT,
				},
			})

			const red = await runTdd({ cwd: root, argv: ['red'], now: () => new Date() })

			expect({
				refused: caseLineOf({ output: red.output, id: ADD_CASE })?.startsWith(
					`refused  ${ADD_CASE}  ${CANNOT_JUDGE_HEAD}`,
				),
				under: lineUnderCaseOf({ output: red.output, id: ADD_CASE }),
			}).toEqual({
				refused: true,
				under: lotSymbolEvidenceLineOf({
					file: PRODUCT_HELPER_FILE,
					names: 'multiply',
					target: ADD_FILE,
				}),
			})
		})

		it('B7 the case reads the new name and fails by a timeout → refused as the base cannot judge it, no evidence line (guard)', async () => {
			const root = await createBaseRedPackage({
				runner: 'vitest',
				committed: { [ADD_FILE]: ADD_SUBTRACTING_TEXT },
				written: {
					[ADD_FILE]: ADD_KEPT_AND_MULTIPLY_TEXT,
					[ADD_TEST_FILE]: WAITING_ON_MISSING_NAME_TEST_TEXT,
				},
			})

			const red = await runTdd({ cwd: root, argv: ['red'], now: () => new Date() })

			expect({
				refused: caseLineOf({ output: red.output, id: ADD_CASE })?.startsWith(
					`refused  ${ADD_CASE}  ${CANNOT_JUDGE_HEAD}`,
				),
				evidence: red.output.includes(LOT_SYMBOL_EVIDENCE_HEAD),
			}).toEqual({ refused: true, evidence: false })
		})
	},
)
