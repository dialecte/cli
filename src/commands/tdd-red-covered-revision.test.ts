/**
 * `tdd red` and the entries that cover a case whose test code changed around it (design RDB-1a D1, D2; judge rows
 * J8-J11 and the guards J12-J16, step 1 rows 1.2, 1.8, 1.9, 1.13, 1.17): without a covering verified entry the case
 * is refused naming the changed files and the route; an exact entry covers like a file entry; the cases the new
 * branch does not take keep today's lines.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	caseLineOf,
	nothingFrozenSummaryOf,
	receiptsOfCase,
	redOnBaseLineOf,
	statusLineOf,
	testCodeChangedLineOf,
} from '../../test/red-b-lot-lines.ts'
import {
	HELPER_FILE,
	HELPER_REVISION_REASON,
	HELPER_TOTAL_FOUR,
	SUM_CASE_ID,
	SUM_CASE_TITLE,
	SUM_TEST_FILE,
	UNVERIFIED_NOTE_PIN,
} from '../../test/red-b-lot.constants.ts'
import {
	redBGreen,
	redBLotAt,
	redBLotRevised,
	redBRed,
	redBTestTextOf,
} from '../../test/red-b-lot.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { reviseInStation } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RedBLot } from '../../test/red-b-lot.types.ts'

// the lots stub XDG_STATE_HOME and git's config into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The refusal J8 prints for the cycle's case, the helper being what changed. */
function refusalOf(lot: RedBLot): string {
	return testCodeChangedLineOf({ id: SUM_CASE_ID, files: [HELPER_FILE], lot: lot.lot.name })
}

describe(
	'tdd red: no entry covers the changed test code',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('1.2 no entry → refused naming the changed helper and the lot revised route, nothing frozen (J8)', async () => {
			const lot = await redBLotAt({ phase: 3 })

			const red = await redBRed({ root: lot.root })

			expect({
				exitCode: red.exitCode,
				line: caseLineOf({ output: red.output, id: SUM_CASE_ID }),
				summary: red.output.split('\n').find((line) => line.startsWith('tdd red:')),
				reason: receiptsOfCase({ root: lot.root, id: SUM_CASE_ID }).at(-1)?.reason,
			}).toEqual({
				exitCode: 1,
				line: refusalOf(lot),
				summary: nothingFrozenSummaryOf(1),
				reason: 'test code changed since its red and it passes',
			})
		})

		it('1.8 an entry on a file the case does not depend on → refused as without an entry (J9)', async () => {
			const lot = await redBLotRevised({ parts: { phase: 3 }, entries: ['test/other.ts'] })

			const red = await redBRed({ root: lot.root })

			expect(caseLineOf({ output: red.output, id: SUM_CASE_ID })).toBe(refusalOf(lot))
		})

		it('1.9 an entry written into lot.json by hand, no store line → refused as without an entry, with the unverified note (J18)', async () => {
			const lot = await redBLotAt({ phase: 3 })
			writeFiles({
				root: lot.root,
				files: {
					'.dialecte/lot.json': JSON.stringify({
						revised: [{ case: SUM_TEST_FILE, reason: HELPER_REVISION_REASON }],
					}),
				},
			})

			const red = await redBRed({ root: lot.root })

			expect(
				caseLineOf({ output: red.output, id: SUM_CASE_ID })?.startsWith(
					`${refusalOf(lot)}  ${UNVERIFIED_NOTE_PIN}`,
				),
			).toBe(true)
		})
	},
)

describe(
	'tdd red: an exact entry covers like a file entry',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('1.17 lot revised <case> → red on base, no revised receipt (J11)', async () => {
			const lot = await redBLotRevised({ parts: { phase: 3 }, entries: [SUM_CASE_ID] })

			const red = await redBRed({ root: lot.root })

			expect({
				exitCode: red.exitCode,
				line: caseLineOf({ output: red.output, id: SUM_CASE_ID }),
				kinds: receiptsOfCase({ root: lot.root, id: SUM_CASE_ID }).map((receipt) => receipt.kind),
			}).toEqual({
				exitCode: 0,
				line: redOnBaseLineOf({ id: SUM_CASE_ID }),
				kinds: ['red', 'red'],
			})
		})
	},
)

/** The test file with the case's expectation changed (its case hash changes) and still passing at head. */
const EDITED_TEST_TEXT = redBTestTextOf({
	file: SUM_TEST_FILE,
	cases: [{ title: SUM_CASE_TITLE, expectation: 'expect(sum(1, 2)).toBe(3)' }],
})
const SUM_PLUS_ONE = 'export function sum(a: number, b: number): number {\n\treturn a + b + 1\n}\n'
const CHANGED_AND_PASSES_DETAIL =
	'its test changed since its receipt and it passes: this test proves nothing yet'

type Guard = {
	row: string
	/** The lot at the state the guard starts from. */
	lot: () => Promise<RedBLot>
	line: (lot: RedBLot) => string
}

type EnteredGuard = Guard & {
	/** The entry covering the case: a test file or the case id. */
	entry: string
}

/** A lot whose case passes at head with the helper as frozen: `sum` returns `a + b + 1` for the helper's 4. */
async function passingAtHead(): Promise<RedBLot> {
	return await redBLotAt({ phase: 2, sumAtPhase2: SUM_PLUS_ONE })
}

/** The lot of `passingAtHead` after its green and a helper edit that leaves the case passing. */
async function greenThenHelperEdited(): Promise<RedBLot> {
	const lot = await passingAtHead()
	await redBGreen(lot.root)
	writeFileSync(join(lot.root, HELPER_FILE), HELPER_TOTAL_FOUR.replace('return 4', 'return 2 * 2'))
	return lot
}

/** The lot at phase 2 whose test file then changes the case's call, the case passing at head. */
async function caseCallEdited(): Promise<RedBLot> {
	const lot = await redBLotAt({ phase: 2 })
	writeFileSync(join(lot.root, SUM_TEST_FILE), EDITED_TEST_TEXT)
	return lot
}

const REASON = HELPER_REVISION_REASON
const GUARDS_WITHOUT_ENTRY: Guard[] = [
	{
		row: 'J13 the case call changed, no entry → CHANGED_AND_PASSES',
		lot: caseCallEdited,
		line: () =>
			statusLineOf({ label: 'refused', id: SUM_CASE_ID, detail: CHANGED_AND_PASSES_DETAIL }),
	},
	{
		row: 'J14 the test code as frozen, the case passing → kept, proven before (red)',
		lot: passingAtHead,
		line: () => statusLineOf({ label: 'kept', id: SUM_CASE_ID, detail: 'proven before (red)' }),
	},
	{
		row: 'J16 red then green, the helper edited, no entry → kept, flagged test code changed around it',
		lot: greenThenHelperEdited,
		line: () =>
			statusLineOf({
				label: 'kept',
				id: SUM_CASE_ID,
				detail: 'proven before (green)  flags: test code changed around it',
			}),
	},
]

const GUARDS_WITH_ENTRY: EnteredGuard[] = [
	{
		row: 'J12 the case call changed (a new case hash), a test file entry → judged on the base as today (:2016)',
		lot: caseCallEdited,
		entry: SUM_TEST_FILE,
		line: () => redOnBaseLineOf({ id: SUM_CASE_ID }),
	},
	{
		row: 'J12 the case call changed, an exact entry → judged on the base as today',
		lot: caseCallEdited,
		entry: SUM_CASE_ID,
		line: () => redOnBaseLineOf({ id: SUM_CASE_ID }),
	},
	{
		row: 'J15 red then green, the helper edited, a test file entry → revised with the reason',
		lot: greenThenHelperEdited,
		entry: SUM_TEST_FILE,
		line: () =>
			statusLineOf({ label: 'revised', id: SUM_CASE_ID, detail: `${REASON}  fails on the base` }),
	},
	{
		row: 'an exact entry on a case with a green and changed test code → revised (:2021 unchanged)',
		lot: greenThenHelperEdited,
		entry: SUM_CASE_ID,
		line: () =>
			statusLineOf({ label: 'revised', id: SUM_CASE_ID, detail: `${REASON}  fails on the base` }),
	},
]

describe("tdd red: the guards, today's lines", { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each(GUARDS_WITHOUT_ENTRY)('1.13 $row', async ({ lot: build, line }) => {
		const lot = await build()

		const red = await redBRed({ root: lot.root })

		expect(caseLineOf({ output: red.output, id: SUM_CASE_ID })).toBe(line(lot))
	})

	it.each(GUARDS_WITH_ENTRY)('1.13 $row', async ({ lot: build, entry, line }) => {
		const lot = await build()
		await reviseInStation({
			root: lot.root,
			lot: lot.lot,
			entries: [{ case: entry, reason: REASON }],
		})

		const red = await redBRed({ root: lot.root })

		expect(caseLineOf({ output: red.output, id: SUM_CASE_ID })).toBe(line(lot))
	})
})
