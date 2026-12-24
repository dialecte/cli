/**
 * `tdd red` gives a ran-green case its evidence: a new or changed case that passes runs once more on
 * the lot base's production (the head's test code laid over the base's production) and its refusal records the verdict,
 * with the case's `caseHash` as every receipt has: passes on the base (existing behaviour), fails there on an assertion
 * (written after the code), or fails before the assertion (the base cannot judge it, with the outcome).
 */
import { basename } from 'node:path'

import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import {
	ADD_CASE,
	BASE_RED_SCENARIO_TIMEOUT,
} from '../../test/tdd-runners-base-red-workspace.constants.ts'
import { createBaseRedPackage } from '../../test/tdd-runners-base-red-workspace.ts'
import {
	REVISED_IN_STATION_AT,
	TEST_WRITER_START,
} from '../../test/tdd-store-lot-package.constants.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { formatDuration } from '../lib/progress/format-duration.ts'
import { BASE_RUN_TIMED_OUT } from '../lib/tdd/base-red.constants.ts'
import { runCaseOnBase, runCasesOnBase } from '../lib/tdd/base-red.ts'
import { runTestCases } from '../lib/tdd/run-test-cases.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import {
	OVERLAID_ADDITIVE_NOTE,
	OVERLAY_DECLINED_ROUTE,
	PASSES_ON_LOT_BASE,
	PROVES_NOTHING,
	RED_ON_BASE_FLAG,
	WRITTEN_AFTER_CODE,
} from '../lib/tdd/tdd.constants.ts'
import { runLot } from './lot.ts'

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

// the runs of the tests `tdd red` asks for, readable: they run as they are
vi.mock('../lib/tdd/run-test-cases.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../lib/tdd/run-test-cases.ts')>()
	return { ...actual, runTestCases: vi.fn(actual.runTestCases) }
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

/** The internal bound of the bound scenarios: past vitest's start, far below the 30 s the looping base runs. */
const SHORT_BOUND_MS = 8_000

const SUM_ONLY_TEST = [
	"import { add } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one plus two → three', () => { expect(add(1, 2)).toBe(3) })",
	'})',
	'',
].join('\n')

/** The buggy `add` that holds the process in a synchronous loop (capped at 30 s) before it answers a negative left operand. */
const LOOPING_BASE = [
	'export function add(left: number, right: number): number {',
	'\tconst endsAt = Date.now() + (left < 0 ? 30_000 : 0)',
	'\twhile (Date.now() < endsAt) {}',
	'\treturn Math.abs(left) + right',
	'}',
	'',
].join('\n')

/** Makes every base run of `tdd red` take the internal bound `floorMs`. */
function boundBaseRuns(floorMs: number): void {
	vi.mocked(runCasesOnBase).mockImplementation(async function boundedRun(params) {
		const actual =
			await vi.importActual<typeof import('../lib/tdd/base-red.ts')>('../lib/tdd/base-red.ts')
		return actual.runCasesOnBase({ ...params, bound: { floorMs, multiple: 0, capMs: floorMs } })
	})
}

describe('tdd red: the base run is bounded', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	beforeEach(function clearTestRuns() {
		vi.mocked(runTestCases).mockClear()
	})
	afterEach(function restoreBaseRuns() {
		vi.mocked(runCasesOnBase).mockReset()
	})

	it('a ran-green case judged on the lot base → the head run carries no timeoutMs, the base run does', async () => {
		const lot = await rebuiltLot({
			committed: { [PRODUCTION]: BUGGY },
			source: { canned: true },
			rebuilt: { [PRODUCTION]: DONE, [FILE]: NEGATIVE_TEST },
			from: false,
		})

		await tddIn({ cwd: lot.worktree, argv: ['red'] })
		// a base run is the one that runs in a copy, not in the lot's worktree
		const [baseRuns, headRuns] = [true, false].map((onBase) =>
			vi
				.mocked(runTestCases)
				.mock.calls.map(([params]) => params)
				.filter((params) => (params.root !== lot.worktree) === onBase),
		)

		expect({
			baseRuns: baseRuns.length > 0,
			everyBaseRunBounded: baseRuns.every((params) => typeof params.timeoutMs === 'number'),
			headRuns: headRuns.length > 0,
			anyHeadRunBounded: headRuns.some((params) => params.timeoutMs !== undefined),
			everyBaseCallGotHeadTime: vi
				.mocked(runCasesOnBase)
				.mock.calls.every(([params]) => (params.headRunMs ?? 0) > 0),
		}).toEqual({
			baseRuns: true,
			everyBaseRunBounded: true,
			headRuns: true,
			anyHeadRunBounded: false,
			everyBaseCallGotHeadTime: true,
		})
	})

	it('a ran-green case whose base run outlives the bound → refused as the base cannot judge it, naming the timeout, no red', async () => {
		boundBaseRuns(SHORT_BOUND_MS)
		const lot = await rebuiltLot({
			committed: { [PRODUCTION]: LOOPING_BASE },
			source: { canned: true },
			rebuilt: { [PRODUCTION]: DONE, [FILE]: NEGATIVE_TEST },
			from: false,
		})

		await tddIn({ cwd: lot.worktree, argv: ['red'] })
		const receipts = receiptsOf(lot.worktree)
		const [refused] = receipts

		expect({
			kinds: receipts.map((receipt) => receipt.kind),
			startsWithCannotJudge: refused?.reason?.startsWith(BASE_CANNOT_JUDGE),
			reason: refused?.reason,
		}).toEqual({
			kinds: ['refused'],
			startsWithCannotJudge: true,
			reason: expect.stringContaining(
				BASE_RUN_TIMED_OUT.replace('{bound}', formatDuration(SHORT_BOUND_MS)),
			),
		})
	})

	it('a timed out base run → its refusals carry no onLotBase, the neighbour that passed on the lot base earlier keeps PASSES_ON_LOT_BASE as its last base evidence', async () => {
		const lot = await rebuiltLot({
			committed: { [PRODUCTION]: LOOPING_BASE },
			source: { canned: true },
			rebuilt: { [PRODUCTION]: DONE, [FILE]: SUM_ONLY_TEST },
			from: false,
		})
		await tddIn({ cwd: lot.worktree, argv: ['red'] })
		// the neighbour now shares a base run with a new case, and that run outlives its bound
		boundBaseRuns(SHORT_BOUND_MS)
		writeFiles({ root: lot.worktree, files: { [FILE]: TWO_CASES_TEST } })

		await tddIn({ cwd: lot.worktree, argv: ['red'] })
		const neighbour = receiptsOf(lot.worktree, SUM)
		const added = receiptsOf(lot.worktree, NEGATIVE)

		expect({
			lastNeighbourReceiptOnLotBase: neighbour.at(-1)?.onLotBase,
			lastNeighbourBaseEvidence: neighbour.filter((receipt) => receipt.onLotBase).at(-1)?.reason,
			addedReceiptsOnLotBase: added.filter((receipt) => receipt.onLotBase).length,
			addedReceipts: added.length,
			lastNeighbourReason: neighbour.at(-1)?.reason,
		}).toEqual({
			lastNeighbourReceiptOnLotBase: undefined,
			lastNeighbourBaseEvidence: PASSES_ON_LOT_BASE,
			addedReceiptsOnLotBase: 0,
			addedReceipts: 1,
			lastNeighbourReason: expect.stringContaining(
				BASE_RUN_TIMED_OUT.replace('{bound}', formatDuration(SHORT_BOUND_MS)),
			),
		})
	})

	it('a revised case whose base run outlives the bound → refused naming the timeout, with no onLotBase mark and no red', async () => {
		const lot = await rebuiltLot({
			committed: { [PRODUCTION]: LOOPING_BASE },
			source: { canned: true },
			rebuilt: { [PRODUCTION]: BUGGY, [FILE]: NEGATIVE_TEST },
			from: false,
		})
		await tddIn({ cwd: lot.worktree, argv: ['red'] })
		// the case is corrected before its green: its test call changes, the review revises it, the production is fixed
		boundBaseRuns(SHORT_BOUND_MS)
		// a revised case is judged through `runCaseOnBase`, which the bound of `boundBaseRuns` does not reach
		vi.mocked(runCaseOnBase).mockImplementation(async function boundedRun(params) {
			const actual =
				await vi.importActual<typeof import('../lib/tdd/base-red.ts')>('../lib/tdd/base-red.ts')
			return actual.runCaseOnBase({
				...params,
				bound: { floorMs: SHORT_BOUND_MS, multiple: 0, capMs: SHORT_BOUND_MS },
			})
		})
		writeFiles({
			root: lot.worktree,
			files: {
				[FILE]: NEGATIVE_TEST.replace('.toBe(1) })', '.toBe(1); expect(add(0, 0)).toBe(0) })'),
				[PRODUCTION]: DONE,
			},
		})
		const station = runLot({
			cwd: lot.worktree,
			argv: ['station', basename(lot.lotFolder), 'start', 'test-writer', '--step', '1'],
			now: TEST_WRITER_START,
		})
		const revised = await lotCommand({
			cwd: lot.worktree,
			argv: ['revised', NEGATIVE, 'the review asked for zero'],
			now: REVISED_IN_STATION_AT,
		})

		try {
			await tddIn({ cwd: lot.worktree, argv: ['red'] })
		} finally {
			vi.mocked(runCaseOnBase).mockReset()
		}
		const receipts = receiptsOf(lot.worktree)

		expect({
			verbs: [station.exitCode, revised.exitCode],
			kinds: receipts.map((receipt) => receipt.kind),
			onLotBase: receipts.filter((receipt) => receipt.onLotBase).length,
			lastReason: receipts.at(-1)?.reason,
		}).toEqual({
			verbs: [0, 0],
			kinds: ['red', 'refused'],
			onLotBase: 0,
			lastReason: expect.stringContaining(
				BASE_RUN_TIMED_OUT.replace('{bound}', formatDuration(SHORT_BOUND_MS)),
			),
		})
	})
})

// the constants file the lot modifies: its base text, the same with an export added, the same with an existing export changed
const BASE_CONSTANTS = 'export const BASE_LIMIT = 9\n'
const ADDED_CONSTANTS = `${BASE_CONSTANTS}export const LIMITS = { negative: 1, sum: 3 }\n`
const CHANGED_CONSTANTS =
	'export const BASE_LIMIT = 8\nexport const LIMITS = { negative: 1, sum: 3 }\n'
const EXTRA_FILE = 'src/dataflow/extra.constants.ts'
const EXTRA_CONSTANTS = 'export const EXTRA = { unit: 1 }\n'

/** A test file of one case asserting `assertion` over `LIMITS`, a new export (undefined on a base without it: it throws), and `imports` besides. */
function limitsTestText(params: { assertion: string; imports?: string[] }): string {
	return [
		"import { add } from './add.ts'",
		...(params.imports ?? []),
		"import { LIMITS } from './limits.constants.ts'",
		"import { describe, expect, it } from 'vitest'",
		"describe('add', () => {",
		`\tit('minus one plus two → one', () => { ${params.assertion} })`,
		'})',
		'',
	].join('\n')
}

/** The assertion reading the new export `LIMITS.negative`. */
const NEGATIVE_ASSERTION = 'expect(add(-1, 2)).toBe(LIMITS.negative)'

/** The route a refusal names for `file`, as the constant fills it. */
function routeOf(file: string): string {
	return OVERLAY_DECLINED_ROUTE.replace('{files}', () => file)
}

type AdditiveRow = {
	row: string
	base: Record<string, string>
	worktree: Record<string, string>
	reason: unknown
	/** The receipt's `overlaid`; none for an absent field. */
	overlaid: string[] | undefined
	/** The receipt's `overlaidAdditive`; none for an absent field. */
	overlaidAdditive: string[] | undefined
	/** The `overlaid` fields the receipt holds: absent when empty, never an empty list. */
	keys: string[]
	/** Whether the reason names the route for the constants file. */
	routed: boolean
	/** Whether the reason starts with WRITTEN_AFTER_CODE (the base's own evidence). */
	writtenAfterCode: boolean
	/** The matcher of the case's line in the red's output. */
	line: unknown
}

const ADDITIVE_NOTE = OVERLAID_ADDITIVE_NOTE.replace('{files}', () => CONSTANTS_FILE)

const ADDITIVE_ROWS: AdditiveRow[] = [
	{
		row: 'a modified constants file adding an export the base logic already satisfies → refused PASSES_ON_LOT_BASE, overlaid and overlaidAdditive name the file',
		base: { [PRODUCTION]: DONE, [CONSTANTS_FILE]: BASE_CONSTANTS },
		worktree: {
			[CONSTANTS_FILE]: ADDED_CONSTANTS,
			[FILE]: limitsTestText({ assertion: NEGATIVE_ASSERTION }),
		},
		reason: PASSES_ON_LOT_BASE,
		overlaid: [CONSTANTS_FILE],
		overlaidAdditive: [CONSTANTS_FILE],
		keys: ['overlaid', 'overlaidAdditive'],
		routed: false,
		writtenAfterCode: false,
		line: expect.any(String),
	},
	{
		row: 'the same file and the base logic wrong → refused WRITTEN_AFTER_CODE, overlaid and overlaidAdditive name the file',
		base: { [PRODUCTION]: BUGGY, [CONSTANTS_FILE]: BASE_CONSTANTS },
		worktree: {
			[PRODUCTION]: DONE,
			[CONSTANTS_FILE]: ADDED_CONSTANTS,
			[FILE]: limitsTestText({ assertion: NEGATIVE_ASSERTION }),
		},
		reason: WRITTEN_AFTER_CODE,
		overlaid: [CONSTANTS_FILE],
		overlaidAdditive: [CONSTANTS_FILE],
		keys: ['overlaid', 'overlaidAdditive'],
		routed: false,
		writtenAfterCode: true,
		line: expect.any(String),
	},
	{
		row: 'a modified constants file that also changes an existing export, the case reading its new export → the refusal names OVERLAY_DECLINED_ROUTE, nothing overlaid',
		base: { [PRODUCTION]: DONE, [CONSTANTS_FILE]: BASE_CONSTANTS },
		worktree: {
			[CONSTANTS_FILE]: CHANGED_CONSTANTS,
			[FILE]: limitsTestText({ assertion: NEGATIVE_ASSERTION }),
		},
		reason: expect.stringContaining(routeOf(CONSTANTS_FILE)),
		overlaid: undefined,
		overlaidAdditive: undefined,
		keys: [],
		routed: true,
		writtenAfterCode: false,
		line: expect.any(String),
	},
	{
		row: 'a declined constants file the case never imports, refused as the base lacks a module → that reason, without the route',
		base: { 'src/dataflow/sub.ts': SUB, [CONSTANTS_FILE]: BASE_CONSTANTS },
		worktree: {
			[PRODUCTION]: DONE,
			[CONSTANTS_FILE]: CHANGED_CONSTANTS,
			[FILE]: NEGATIVE_TEST,
		},
		reason: expect.stringContaining(BASE_CANNOT_JUDGE),
		overlaid: undefined,
		overlaidAdditive: undefined,
		keys: [],
		routed: false,
		writtenAfterCode: false,
		line: expect.any(String),
	},
	{
		row: 'a lot-added constants file and an additive modified one in one lot → overlaid lists both (the added first), overlaidAdditive only the modified one',
		base: { [PRODUCTION]: DONE, [CONSTANTS_FILE]: BASE_CONSTANTS },
		worktree: {
			[EXTRA_FILE]: EXTRA_CONSTANTS,
			[CONSTANTS_FILE]: ADDED_CONSTANTS,
			[FILE]: limitsTestText({
				assertion: 'expect(add(-1, 2)).toBe(LIMITS.negative * EXTRA.unit)',
				imports: ["import { EXTRA } from './extra.constants.ts'"],
			}),
		},
		reason: PASSES_ON_LOT_BASE,
		overlaid: [EXTRA_FILE, CONSTANTS_FILE],
		overlaidAdditive: [CONSTANTS_FILE],
		keys: ['overlaid', 'overlaidAdditive'],
		routed: false,
		writtenAfterCode: false,
		line: expect.stringContaining(ADDITIVE_NOTE),
	},
	{
		row: 'a case judged with an additive file overlaid → its status line names the file with OVERLAID_ADDITIVE_NOTE',
		base: { [PRODUCTION]: DONE, [CONSTANTS_FILE]: BASE_CONSTANTS },
		worktree: {
			[CONSTANTS_FILE]: ADDED_CONSTANTS,
			[FILE]: limitsTestText({ assertion: NEGATIVE_ASSERTION }),
		},
		reason: PASSES_ON_LOT_BASE,
		overlaid: [CONSTANTS_FILE],
		overlaidAdditive: [CONSTANTS_FILE],
		keys: ['overlaid', 'overlaidAdditive'],
		routed: false,
		writtenAfterCode: false,
		line: expect.stringContaining(ADDITIVE_NOTE),
	},
	{
		row: 'a ran-green case asserting only on the new export of a declined file (base logic done) → refused with the route, never WRITTEN_AFTER_CODE',
		base: { [PRODUCTION]: DONE, [CONSTANTS_FILE]: BASE_CONSTANTS },
		worktree: {
			[CONSTANTS_FILE]: CHANGED_CONSTANTS,
			[FILE]: limitsTestText({ assertion: 'expect(LIMITS).toEqual({ negative: 1, sum: 3 })' }),
		},
		reason: expect.stringContaining(routeOf(CONSTANTS_FILE)),
		overlaid: undefined,
		overlaidAdditive: undefined,
		keys: [],
		routed: true,
		writtenAfterCode: false,
		line: expect.any(String),
	},
	{
		row: 'a case importing only a base name from a declined constants file, refused as the base lacks a module → that reason, without the route',
		base: { 'src/dataflow/sub.ts': SUB, [CONSTANTS_FILE]: BASE_CONSTANTS },
		worktree: {
			[PRODUCTION]: DONE,
			[CONSTANTS_FILE]: CHANGED_CONSTANTS,
			[FILE]: [
				"import { add } from './add.ts'",
				"import { BASE_LIMIT } from './limits.constants.ts'",
				"import { describe, expect, it } from 'vitest'",
				"describe('add', () => {",
				"\tit('minus one plus two → one', () => { expect(add(-1, 2)).toBe(BASE_LIMIT - 7) })",
				'})',
				'',
			].join('\n'),
		},
		reason: expect.stringContaining(BASE_CANNOT_JUDGE),
		overlaid: undefined,
		overlaidAdditive: undefined,
		keys: [],
		routed: false,
		writtenAfterCode: false,
		line: expect.any(String),
	},
]

describe(
	'tdd red: the base run lays over the additions a lot makes to a constants file',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each(ADDITIVE_ROWS)(
			'$row',
			async ({
				base,
				worktree,
				reason,
				overlaid,
				overlaidAdditive,
				keys,
				routed,
				writtenAfterCode,
				line,
			}) => {
				const lot = await rebuiltLot({
					committed: base,
					source: { canned: true },
					rebuilt: worktree,
					from: false,
				})

				const red = await tddIn({ cwd: lot.worktree, argv: ['red'] })
				const receipts = receiptsOf(lot.worktree)
				const [refused] = receipts

				expect({
					receipts: receipts.length,
					kind: refused?.kind,
					reason: refused?.reason,
					overlaid: refused?.overlaid,
					overlaidAdditive: refused?.overlaidAdditive,
					keys: Object.keys(refused ?? {})
						.filter((key) => key.startsWith('overlaid'))
						.sort(),
					routed: refused?.reason?.includes(routeOf(CONSTANTS_FILE)) ?? false,
					writtenAfterCode: refused?.reason?.startsWith(WRITTEN_AFTER_CODE) ?? false,
					line: lineOf(red.output),
				}).toEqual({
					receipts: 1,
					kind: 'refused',
					reason,
					overlaid,
					overlaidAdditive,
					keys: [...keys].sort(),
					routed,
					writtenAfterCode,
					line,
				})
			},
		)
	},
)

const REVISED_TEST_FILE = 'src/add.test.ts'
const REVISED_SUBTRACTING =
	'export function add(left: number, right: number): number {\n\treturn left - right\n}\n'
const REVISED_IMPLEMENTED =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'

/** A test file of one revised case `add > one` over `imports`, asserting `assertion`. */
function revisedTestText(params: { imports: string[]; assertion: string }): string {
	return [
		...params.imports,
		"import { describe, expect, it } from 'vitest'",
		"describe('add', () => {",
		`\tit('one', () => { ${params.assertion} })`,
		'})',
		'',
	].join('\n')
}

type RevisedRow = {
	row: string
	committed: Record<string, string>
	written: Record<string, string>
	kind: 'red' | 'refused'
	/** The refusal's reason; none for a red. */
	reason: unknown
	overlaid: string[] | undefined
	overlaidAdditive: string[] | undefined
	/** The `overlaid` fields the receipt holds: absent when empty, never an empty list. */
	keys: string[]
}

const LIMITS_IMPORT = "import { LIMITS } from './limits.constants.ts'"
const LIMITS_CONSTANTS_FILE = 'src/limits.constants.ts'

const REVISED_ROWS: RevisedRow[] = [
	{
		row: 'a revised case calling a new export of an additively modified constants file, the base logic wrong → red on its assertion on the base, overlaid and overlaidAdditive name the file',
		committed: {
			'src/add.ts': REVISED_SUBTRACTING,
			[LIMITS_CONSTANTS_FILE]: BASE_CONSTANTS,
		},
		written: {
			'src/add.ts': REVISED_IMPLEMENTED,
			[LIMITS_CONSTANTS_FILE]: ADDED_CONSTANTS,
			[REVISED_TEST_FILE]: revisedTestText({
				imports: ["import { add } from './add.ts'", LIMITS_IMPORT],
				assertion: 'expect(add(1, 2)).toBe(LIMITS.sum)',
			}),
		},
		kind: 'red',
		reason: undefined,
		overlaid: [LIMITS_CONSTANTS_FILE],
		overlaidAdditive: [LIMITS_CONSTANTS_FILE],
		keys: ['overlaid', 'overlaidAdditive'],
	},
	{
		row: 'a revised case asserting only on the new export of a declined file (undefined on the base) → refused with the route, never a red',
		committed: {
			'src/add.ts': REVISED_IMPLEMENTED,
			[LIMITS_CONSTANTS_FILE]: BASE_CONSTANTS,
		},
		written: {
			[LIMITS_CONSTANTS_FILE]: CHANGED_CONSTANTS,
			[REVISED_TEST_FILE]: revisedTestText({
				imports: [LIMITS_IMPORT],
				assertion: 'expect(LIMITS).toEqual({ negative: 1, sum: 3 })',
			}),
		},
		kind: 'refused',
		reason: expect.stringContaining(routeOf(LIMITS_CONSTANTS_FILE)),
		overlaid: undefined,
		overlaidAdditive: undefined,
		keys: [],
	},
	{
		row: 'a revised case asserting the changed value of an existing constant of a declined file, importing no new name → a genuine red on the base, kept',
		committed: {
			'src/add.ts': REVISED_IMPLEMENTED,
			[LIMITS_CONSTANTS_FILE]: BASE_CONSTANTS,
		},
		written: {
			[LIMITS_CONSTANTS_FILE]: CHANGED_CONSTANTS,
			[REVISED_TEST_FILE]: revisedTestText({
				imports: ["import { BASE_LIMIT } from './limits.constants.ts'"],
				assertion: 'expect(BASE_LIMIT).toBe(8)',
			}),
		},
		kind: 'red',
		reason: undefined,
		overlaid: undefined,
		overlaidAdditive: undefined,
		keys: [],
	},
]

describe(
	'tdd red: a revised case judged on the base beside a constants file the lot modifies',
	{ timeout: BASE_RED_SCENARIO_TIMEOUT },
	() => {
		it.each(REVISED_ROWS)(
			'$row',
			async ({ committed, written, kind, reason, overlaid, overlaidAdditive, keys }) => {
				const worktree = await createBaseRedPackage({
					runner: 'vitest',
					committed,
					written,
					revised: [ADD_CASE],
				})

				await tddIn({ cwd: worktree, argv: ['red'] })
				const receipts = receiptsOf(worktree, ADD_CASE)
				const [judged] = receipts

				expect({
					kinds: receipts.map((receipt) => receipt.kind),
					redOnBase: judged?.flags?.includes(RED_ON_BASE_FLAG) ?? false,
					reason: judged?.reason,
					overlaid: judged?.overlaid,
					overlaidAdditive: judged?.overlaidAdditive,
					keys: Object.keys(judged ?? {})
						.filter((key) => key.startsWith('overlaid'))
						.sort(),
				}).toEqual({
					kinds: [kind],
					redOnBase: kind === 'red',
					reason,
					overlaid,
					overlaidAdditive,
					keys: [...keys].sort(),
				})
			},
		)
	},
)
