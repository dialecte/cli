/**
 * `tdd red` gives a ran-green case its evidence: a new or changed case that passes runs once more on
 * the lot base's production (the head's test code laid over the base's production) and its refusal records the verdict,
 * with the case's `caseHash` as every receipt has: passes on the base (existing behaviour), fails there on an assertion
 * (written after the code), or fails before the assertion (the base cannot judge it, with the outcome).
 */
import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runCaseOnBase, runCasesOnBase } from '../lib/tdd/base-red.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { PASSES_ON_LOT_BASE, PROVES_NOTHING, WRITTEN_AFTER_CODE } from '../lib/tdd/tdd.constants.ts'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { TddReceipt } from '../lib/tdd/tdd.types.ts'

// the base runs `tdd red` asks for, counted: one run for every ran-green case of a red run
vi.mock('../lib/tdd/base-red.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../lib/tdd/base-red.ts')>()
	return {
		...actual,
		runCasesOnBase: vi.fn(actual.runCasesOnBase),
		runCaseOnBase: vi.fn(actual.runCaseOnBase),
	}
})

beforeEach(function clearBaseRuns() {
	vi.mocked(runCasesOnBase).mockClear()
	vi.mocked(runCaseOnBase).mockClear()
})

// the workspaces stub XDG_STATE_HOME into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const FILE = 'src/dataflow/add.test.ts'
const PRODUCTION = 'src/dataflow/add.ts'
const NEGATIVE = `${FILE}::add > minus one plus two → one`
const DONE =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
/** Wrong for a negative left operand. */
const BUGGY =
	'export function add(left: number, right: number): number {\n\treturn Math.abs(left) + right\n}\n'
const STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
const SUB = 'export function sub(left: number, right: number): number {\n\treturn left - right\n}\n'
const NEGATIVE_TEST = [
	"import { add } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('minus one plus two → one', () => { expect(add(-1, 2)).toBe(1) })",
	'})',
	'',
].join('\n')

/** A test file whose one case's title holds the case separator ` > `, `::` and quotes. */
const SEPARATOR_TITLE_TEST = [
	"import { add } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	`\tit("sums 'src/a.test.ts::a > one' → three", () => { expect(add(1, 2)).toBe(3) })`,
	'})',
	'',
].join('\n')

const PASSES_ON_BASE = 'it ran green and passes on the lot base: existing behaviour'
const FAILS_ON_BASE = 'it ran green and fails on the lot base: written after the code'
const BASE_CANNOT_JUDGE = `${PROVES_NOTHING}; the lot base cannot judge it: `

/** The receipts of the case `label` (the negative one unless said) in a worktree's ledger, oldest first. */
function receiptsOf(worktree: string, label: string = NEGATIVE): TddReceipt[] {
	const ledger = readLedger(worktree)
	if ('failure' in ledger) return []
	return ledger.entries.filter(
		(entry): entry is TddReceipt =>
			entry.kind !== 'freeze' && `${entry.file}::${entry.name}` === label,
	)
}

/** The line of `output` that names `label` (the negative case unless said). */
function lineOf(output: string, label: string = NEGATIVE): string | undefined {
	return output.split('\n').find((line) => line.includes(label))
}

type BaseRow = {
	row: string
	/** The production the lot base holds (none: the base has no such module). */
	base: Record<string, string>
	/** The production the lot's worktree holds beside the new case. */
	worktree: Record<string, string>
	/** The reason the refusal records: a text or a matcher. */
	reason: unknown
	/** The matcher of the case's line in the red's output. */
	line: unknown
}

const BASE_ROWS: BaseRow[] = [
	{
		row: 'the base already sums negatives → passes on the base: existing behaviour',
		base: { [PRODUCTION]: DONE },
		worktree: {},
		reason: PASSES_ON_BASE,
		line: expect.stringContaining(PASSES_ON_BASE),
	},
	{
		row: 'the base sums negatives wrong (an assertion fails there) → written after the code',
		base: { [PRODUCTION]: BUGGY },
		worktree: { [PRODUCTION]: DONE },
		reason: FAILS_ON_BASE,
		line: expect.stringContaining(FAILS_ON_BASE),
	},
	{
		row: "the base's stub throws inside the expect → written after the code",
		base: { [PRODUCTION]: STUB },
		worktree: { [PRODUCTION]: DONE },
		reason: FAILS_ON_BASE,
		line: expect.stringContaining(FAILS_ON_BASE),
	},
	{
		row: 'the base has no such module (the import fails before the assertion) → the base cannot judge it, with the outcome',
		base: { 'src/dataflow/sub.ts': SUB },
		worktree: { [PRODUCTION]: DONE },
		reason: expect.stringMatching(new RegExp(`^${escaped(BASE_CANNOT_JUDGE)}.*add\\.ts`)),
		line: expect.stringContaining(BASE_CANNOT_JUDGE),
	},
]

describe(
	'tdd red: a ran-green case judged on the lot base',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each(BASE_ROWS)(
			'$row; one refused receipt at the case hash a later red of the same case records',
			async ({ base, worktree, reason, line }) => {
				const lot = await rebuiltLot({
					committed: base,
					source: { canned: true },
					rebuilt: { ...worktree, [FILE]: NEGATIVE_TEST },
					from: false,
				})

				const red = await tddIn({ cwd: lot.worktree, argv: ['red'] })
				const first = receiptsOf(lot.worktree)
				const [refused] = first
				// the same case, failing on a stub: its red receipt carries the case's own hash
				writeFiles({ root: lot.worktree, files: { [PRODUCTION]: STUB } })
				await tddIn({ cwd: lot.worktree, argv: ['red'] })
				const proven = receiptsOf(lot.worktree).find((receipt) => receipt.kind === 'red')

				expect({
					receipts: first.length,
					kind: refused?.kind,
					reason: refused?.reason,
					caseHash: refused?.caseHash,
					line: lineOf(red.output),
				}).toEqual({
					receipts: 1,
					kind: 'refused',
					reason,
					caseHash: proven?.caseHash ?? 'no red of the same case',
					line,
				})
			},
		)
	},
)

const SUM = `${FILE}::add > one plus two → three`
const TWO_CASES_TEST = [
	"import { add } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('minus one plus two → one', () => { expect(add(-1, 2)).toBe(1) })",
	"\tit('one plus two → three', () => { expect(add(1, 2)).toBe(3) })",
	'})',
	'',
].join('\n')
/** The negative case as the base wrote it: a weaker call that passes on the buggy code. */
const BASE_NEGATIVE_TEST = [
	"import { add } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('minus one plus two → one', () => { expect(add(-1, 2)).toBeTypeOf('number') })",
	'})',
	'',
].join('\n')

describe('tdd red: ran-green cases and the base run', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('two new cases ran green in one red run → one base run carries both, none carries one alone, each refusal with its own verdict', async () => {
		const lot = await rebuiltLot({
			committed: { [PRODUCTION]: BUGGY },
			source: { canned: true },
			rebuilt: { [PRODUCTION]: DONE, [FILE]: TWO_CASES_TEST },
			from: false,
		})

		await tddIn({ cwd: lot.worktree, argv: ['red'] })
		// which ran-green cases each base run carried (a run may also carry other cases, as carry-over's does)
		const carried = vi.mocked(runCasesOnBase).mock.calls.map(([params]) => {
			const labels = params.testCases.map((testCase) => `${testCase.file}::${testCase.name}`)
			return [NEGATIVE, SUM].filter((label) => labels.includes(label)).length
		})

		expect({
			runsWithBoth: carried.filter((count) => count === 2).length,
			runsWithOne: carried.filter((count) => count === 1).length,
			singleRuns: vi.mocked(runCaseOnBase).mock.calls.length,
			negative: receiptsOf(lot.worktree).map((receipt) => receipt.reason),
			sum: receiptsOf(lot.worktree, SUM).map((receipt) => receipt.reason),
		}).toEqual({
			runsWithBoth: 1,
			runsWithOne: 0,
			singleRuns: 0,
			negative: [FAILS_ON_BASE],
			sum: [PASSES_ON_BASE],
		})
	})

	it('a changed case of the base (its call rewritten) that ran green → judged on the base: written after the code', async () => {
		const lot = await rebuiltLot({
			committed: { [PRODUCTION]: BUGGY, [FILE]: BASE_NEGATIVE_TEST },
			source: { canned: true },
			rebuilt: { [PRODUCTION]: DONE, [FILE]: NEGATIVE_TEST },
			from: false,
		})

		const red = await tddIn({ cwd: lot.worktree, argv: ['red'] })

		expect({
			reasons: receiptsOf(lot.worktree).map((receipt) => receipt.reason),
			line: lineOf(red.output),
		}).toEqual({
			reasons: [FAILS_ON_BASE],
			line: expect.stringContaining(FAILS_ON_BASE),
		})
	})

	// a title that itself holds the case separator ` > ` (and `::`, quotes): the base run must still select that case
	it('a new case whose title holds the case separator, `::` and quotes, passing on the lot base → refused as existing behaviour, run there', async () => {
		const label = `${FILE}::add > sums 'src/a.test.ts::a > one' → three`
		const lot = await rebuiltLot({
			committed: { [PRODUCTION]: DONE },
			source: { canned: true },
			rebuilt: { [FILE]: SEPARATOR_TITLE_TEST },
			from: false,
		})

		const red = await tddIn({ cwd: lot.worktree, argv: ['red'] })

		expect({
			reasons: receiptsOf(lot.worktree, label).map((receipt) => receipt.reason),
			line: lineOf(red.output, label),
		}).toEqual({
			reasons: [PASSES_ON_BASE],
			line: expect.stringContaining(PASSES_ON_BASE),
		})
	})
})

const CONSTANTS_FILE = 'src/dataflow/limits.constants.ts'
const BEHAVIOUR_FILE = 'src/dataflow/offset.ts'
function constantsText(value: number): string {
	return `export const OFFSET = ${value}\n`
}
/** The negative case, its expectation read from the module `from` exports as `OFFSET`. */
function offsetTestText(from: string): string {
	return [
		"import { add } from './add.ts'",
		`import { OFFSET } from '${from}'`,
		"import { describe, expect, it } from 'vitest'",
		"describe('add', () => {",
		"\tit('minus one plus two → one', () => { expect(add(-1, 2)).toBe(OFFSET) })",
		'})',
		'',
	].join('\n')
}

type OverlayRow = {
	row: string
	base: Record<string, string>
	worktree: Record<string, string>
	/** The refusal's reason: a constant or the prefix the lot base cannot judge starts with. */
	reason: unknown
	/** The production files the receipt names as laid over the base; none for an absent field. */
	overlaid: string[] | undefined
}

const OVERLAY_ROWS: OverlayRow[] = [
	{
		row: 'a lot-added constants file the base logic already satisfies → refused PASSES_ON_LOT_BASE, the file named overlaid',
		base: { [PRODUCTION]: DONE },
		worktree: {
			[CONSTANTS_FILE]: constantsText(1),
			[FILE]: offsetTestText('./limits.constants.ts'),
		},
		reason: PASSES_ON_LOT_BASE,
		overlaid: [CONSTANTS_FILE],
	},
	{
		row: 'a lot-added constants file and the base logic wrong → refused WRITTEN_AFTER_CODE, the file named overlaid',
		base: { [PRODUCTION]: BUGGY },
		worktree: {
			[PRODUCTION]: DONE,
			[CONSTANTS_FILE]: constantsText(1),
			[FILE]: offsetTestText('./limits.constants.ts'),
		},
		reason: WRITTEN_AFTER_CODE,
		overlaid: [CONSTANTS_FILE],
	},
	{
		row: 'a lot-added behaviour module → still a missing module on the base: the base cannot judge it, nothing overlaid',
		base: { [PRODUCTION]: DONE },
		worktree: {
			[BEHAVIOUR_FILE]: 'export const OFFSET = 1\n',
			[FILE]: offsetTestText('./offset.ts'),
		},
		reason: expect.stringMatching(new RegExp(`^${escaped(BASE_CANNOT_JUDGE)}`)),
		overlaid: undefined,
	},
	{
		row: 'a modified constants file whose base value differs → judged against the base value (WRITTEN_AFTER_CODE), nothing overlaid',
		base: { [PRODUCTION]: DONE, [CONSTANTS_FILE]: constantsText(2) },
		worktree: {
			[CONSTANTS_FILE]: constantsText(1),
			[FILE]: offsetTestText('./limits.constants.ts'),
		},
		reason: WRITTEN_AFTER_CODE,
		overlaid: undefined,
	},
]

describe(
	'tdd red: the base run lays over the constants a lot adds',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each(OVERLAY_ROWS)('$row', async ({ base, worktree, reason, overlaid }) => {
			const lot = await rebuiltLot({
				committed: base,
				source: { canned: true },
				rebuilt: worktree,
				from: false,
			})

			await tddIn({ cwd: lot.worktree, argv: ['red'] })
			const [refused] = receiptsOf(lot.worktree)

			expect({
				receipts: receiptsOf(lot.worktree).length,
				kind: refused?.kind,
				reason: refused?.reason,
				overlaid: refused?.overlaid,
				overlaidKeyPresent: refused !== undefined && 'overlaid' in refused,
			}).toEqual({
				receipts: 1,
				kind: 'refused',
				reason,
				overlaid,
				overlaidKeyPresent: overlaid !== undefined,
			})
		})
	},
)

/** The text as a regular expression matching it literally. */
function escaped(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
