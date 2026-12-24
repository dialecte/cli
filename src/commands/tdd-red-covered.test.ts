import {
	askedLabels,
	caseLineOf,
	filled,
	receiptsOfCase,
	redOnBaseLineOf,
	statusLineOf,
	timedOutReasonOf,
} from '../../test/red-b-lot-lines.ts'
/**
 * `tdd red` sends a covered red case, whose test code changed around it, to the lot base in one batched run
 * (design RDB-1a D1, D2, D6; judge rows J1-J7, step 1 rows 1.3-1.6 and 1.10-1.16): red there is a red flagged
 * `red on base`, passing there is refused; every covered case of a run shares one `runCasesOnBase` call apart from the
 * ran-green group, and a failure of the whole run refuses them all with one `base run:` line.
 */
import {
	HELPER_FILE,
	SUM_FILE,
	SUM_STUB,
	SUM_TEST_FILE,
	PASSES_ON_BASE_PIN,
	RAN_GREEN_PIN,
	COVERED_RUN_LINE_PIN,
	SUM_CASE_ID,
} from '../../test/red-b-lot.constants.ts'
import { redBLotRevised, redBRed, redBTestTextOf } from '../../test/red-b-lot.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runCasesOnBase } from '../lib/tdd/base-red.ts'
import { caseLabel } from '../lib/tdd/case-id.ts'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { RedBFile } from '../../test/red-b-lot.types.ts'
import type { BaseRedVerdict } from '../lib/tdd/base-red.types.ts'

// the base runs `tdd red` asks for, counted; they run as they are unless a case answers them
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
	vi.mocked(runCasesOnBase).mockReset()
})

const TOTAL_BASE_FAILURE = { kind: 'assertion', message: 'expected -1 to be 3' } as const
const MOCKED_PRODUCTION_HASH = 'mocked-production-hash'

/** Answers a base run for each of its cases with `verdictOf`. */
function answerBaseRuns(verdictOf: (label: string) => BaseRedVerdict): void {
	vi.mocked(runCasesOnBase).mockImplementation(async function answered(params) {
		return new Map(
			params.testCases.map((testCase) => [caseLabel(testCase), verdictOf(caseLabel(testCase))]),
		)
	})
}

const TIMED_OUT: BaseRedVerdict = { kind: 'refused', reason: timedOutReasonOf(), timedOut: true }
const RED_AT_BASE: BaseRedVerdict = {
	kind: 'red',
	failure: TOTAL_BASE_FAILURE,
	productionHash: MOCKED_PRODUCTION_HASH,
}

const TITLES = ['adds two numbers', 'adds again']
const TWO_FILES: RedBFile[] = ['src/a.test.ts', 'src/b.test.ts'].map((file) => ({
	file,
	cases: [
		{ title: TITLES[0] },
		{ title: TITLES[1], expectation: 'expect(sum(2, 1)).toBe(expectedTotal())' },
	],
}))
const TWO_FILE_IDS = TWO_FILES.flatMap(({ file }) =>
	TITLES.map((title) => `${file}::sum > ${title}`),
)

const EXTRA_FILE = 'src/extra.test.ts'
const EXTRA_ID = `${EXTRA_FILE}::sum > adds on its own`
const EXTRA_TEXT = redBTestTextOf({
	file: EXTRA_FILE,
	cases: [{ title: 'adds on its own', expectation: 'expect(sum(1, 2)).toBe(3)' }],
})

describe('tdd red: a covered case on the lot base', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	type Row = { row: string; entry: string }
	const RED_ROWS: Row[] = [
		{ row: '1.3 a helper entry, the assertion fails on the base (J2)', entry: HELPER_FILE },
		{
			row: '1.4 a file entry on the test file, the assertion fails on the base (J1)',
			entry: SUM_TEST_FILE,
		},
	]

	it.each(RED_ROWS)(
		'$row → red on base, the base production and the same case hash',
		async ({ entry }) => {
			const { root, phase1Output } = await redBLotRevised({ parts: { phase: 3 }, entries: [entry] })

			const red = await redBRed({ root })
			const [first, second] = receiptsOfCase({ root, id: SUM_CASE_ID })

			expect({
				phase1: phase1Output.startsWith('red '),
				exitCode: red.exitCode,
				line: caseLineOf({ output: red.output, id: SUM_CASE_ID }),
				receipt: second && {
					kind: second.kind,
					flags: second.flags,
					productionHash: second.productionHash,
					caseHash: second.caseHash,
				},
			}).toEqual({
				phase1: true,
				exitCode: 0,
				line: redOnBaseLineOf({ id: SUM_CASE_ID }),
				receipt: {
					kind: 'red',
					flags: ['red on base'],
					productionHash: first?.productionHash,
					caseHash: first?.caseHash,
				},
			})
		},
	)

	it('1.5 the base production throws not implemented → red on base: not-implemented (J3)', async () => {
		const { root } = await redBLotRevised({
			parts: { phase: 3, baseFiles: { [SUM_FILE]: SUM_STUB } },
			entries: [HELPER_FILE],
		})

		const red = await redBRed({ root })

		expect(caseLineOf({ output: red.output, id: SUM_CASE_ID })).toBe(
			redOnBaseLineOf({ id: SUM_CASE_ID, detail: 'not-implemented: not implemented: sum' }),
		)
	})

	it('1.6 the corrected helper makes the case pass on the base too → refused, recorded on the lot base (J4)', async () => {
		const helper = `import { sum } from '../src/sum.ts'\nexport function expectedTotal(): number {\n\treturn sum(1, 2)\n}\n`
		const { root } = await redBLotRevised({
			parts: { phase: 3, helperAtPhase3: helper },
			entries: [HELPER_FILE],
		})

		const red = await redBRed({ root })
		const last = receiptsOfCase({ root, id: SUM_CASE_ID }).at(-1)

		expect({
			exitCode: red.exitCode,
			line: caseLineOf({ output: red.output, id: SUM_CASE_ID }),
			receipt: last && { kind: last.kind, onLotBase: last.onLotBase },
		}).toEqual({
			exitCode: 1,
			line: statusLineOf({ label: 'refused', id: SUM_CASE_ID, detail: PASSES_ON_BASE_PIN }),
			receipt: { kind: 'refused', onLotBase: true },
		})
	})
})

describe('tdd red: a covered case off the lot base', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	/** A phase-3 lot whose fix is committed on a branch of its own: `--base` at that commit is not the lot base. */
	async function lotWithCommittedFix(extraFiles: Record<string, string> = {}) {
		const lot = await redBLotRevised({ parts: { phase: 3 }, entries: [HELPER_FILE] })
		git({ root: lot.root, args: ['checkout', '-q', '-b', 'fix/the-sum'] })
		git({ root: lot.root, args: ['add', SUM_FILE] })
		git({ root: lot.root, args: ['commit', '-q', '--no-verify', '-m', 'fix: the sum'] })
		writeFiles({ root: lot.root, files: extraFiles })
		return { ...lot, fix: git({ root: lot.root, args: ['rev-parse', 'HEAD'] }).trim() }
	}

	it('1.10 --base at a commit holding the fix, the case passes there → refused, it ran green (J7)', async () => {
		const { root, fix } = await lotWithCommittedFix()

		const red = await redBRed({ root, extra: ['--base', fix] })
		const last = receiptsOfCase({ root, id: SUM_CASE_ID }).at(-1)

		expect({
			line: caseLineOf({ output: red.output, id: SUM_CASE_ID }),
			receipt: last && { kind: last.kind, onLotBase: last.onLotBase },
		}).toEqual({
			line: statusLineOf({ label: 'refused', id: SUM_CASE_ID, detail: RAN_GREEN_PIN }),
			receipt: { kind: 'refused', onLotBase: undefined },
		})
	})

	it('1.16 the same off-base run → the covered case still gets its base run, a ran-green case none (J7)', async () => {
		const { root, fix } = await lotWithCommittedFix({ [EXTRA_FILE]: EXTRA_TEXT })

		await redBRed({ root, extra: ['--base', fix] })

		expect(askedLabels()).toEqual([[SUM_CASE_ID]])
	})
})

describe(
	'tdd red: the covered cases of a run share one base run',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('1.11 the covered run times out → the case is refused with the run reason, no onLotBase (J6)', async () => {
			const { root } = await redBLotRevised({ parts: { phase: 3 }, entries: [HELPER_FILE] })
			answerBaseRuns(() => TIMED_OUT)

			const red = await redBRed({ root })
			const last = receiptsOfCase({ root, id: SUM_CASE_ID }).at(-1)

			expect({
				line: caseLineOf({ output: red.output, id: SUM_CASE_ID }),
				receipt: last && { kind: last.kind, onLotBase: last.onLotBase },
			}).toEqual({
				line: statusLineOf({ label: 'refused', id: SUM_CASE_ID, detail: timedOutReasonOf() }),
				receipt: { kind: 'refused', onLotBase: undefined },
			})
		})

		it('1.12 two files, two covered cases each → one runCasesOnBase call, with the 4 cases', async () => {
			const { root } = await redBLotRevised({
				parts: { phase: 3, files: TWO_FILES },
				entries: [HELPER_FILE],
			})

			await redBRed({ root })

			expect(askedLabels()).toEqual([[...TWO_FILE_IDS].sort()])
		})

		it('1.14 that call times out → the 4 cases refused with the reason, then one base run line naming the files (J6)', async () => {
			const { root } = await redBLotRevised({
				parts: { phase: 3, files: TWO_FILES },
				entries: [HELPER_FILE],
			})
			answerBaseRuns(() => TIMED_OUT)

			const red = await redBRed({ root })
			const lines = red.output.split('\n')
			const baseRunLine = filled(COVERED_RUN_LINE_PIN, {
				count: '4',
				reason: timedOutReasonOf(),
				commands: 'dialecte tdd red src/a.test.ts; dialecte tdd red src/b.test.ts',
			})
			const summaryIndex = lines.findIndex((line) => line.startsWith('tdd red:'))
			const lastCaseIndex = lines.map((line) => line.startsWith('refused  ')).lastIndexOf(true)

			expect({
				refused: lines.filter((line) => line.startsWith('refused  ')).sort(),
				beforeSummary: lines[summaryIndex - 1],
				afterCases: lines.indexOf(baseRunLine) > lastCaseIndex,
				onLotBase: TWO_FILE_IDS.map((id) => receiptsOfCase({ root, id }).at(-1)?.onLotBase),
			}).toEqual({
				refused: TWO_FILE_IDS.map((id) =>
					statusLineOf({ label: 'refused', id, detail: timedOutReasonOf() }),
				).sort(),
				beforeSummary: baseRunLine,
				afterCases: true,
				onLotBase: TWO_FILE_IDS.map(() => undefined),
			})
		})

		it('1.15 a ran-green case and a covered case → two calls, one per group; the timed-out group does not refuse the other', async () => {
			const { root } = await redBLotRevised({ parts: { phase: 3 }, entries: [HELPER_FILE] })
			writeFiles({ root, files: { [EXTRA_FILE]: EXTRA_TEXT } })
			answerBaseRuns((label) => (label === EXTRA_ID ? TIMED_OUT : RED_AT_BASE))

			const red = await redBRed({ root })

			expect({
				calls: askedLabels().sort(),
				ranGreen: caseLineOf({ output: red.output, id: EXTRA_ID })?.startsWith(
					`refused  ${EXTRA_ID}  ${RAN_GREEN_PIN}; `,
				),
				ranGreenReason: caseLineOf({ output: red.output, id: EXTRA_ID })?.includes(
					timedOutReasonOf(),
				),
				covered: caseLineOf({ output: red.output, id: SUM_CASE_ID }),
			}).toEqual({
				calls: [[EXTRA_ID], [SUM_CASE_ID]].sort(),
				ranGreen: true,
				ranGreenReason: true,
				covered: redOnBaseLineOf({ id: SUM_CASE_ID, detail: 'assertion: expected -1 to be 3' }),
			})
		})
	},
)
