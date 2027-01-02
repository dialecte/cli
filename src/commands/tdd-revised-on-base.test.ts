/**
 * `tdd red` asks the lot base for every case it records `revised` (design RDB-1b D1-D5; rows 1.1-1.13): the receipt
 * holds the base's answer, and after a green only the entry naming the case sends a red case there.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { tddIn } from '../../test/carry-tdd-workspace.ts'
import { TDD_NOW } from '../../test/carry-workspace.constants.ts'
import {
	askedLabels,
	caseLineOf,
	filled,
	receiptsOfCase,
	statusLineOf,
} from '../../test/red-b-lot-lines.ts'
import { PASSES_ON_BASE_PIN } from '../../test/red-b-lot.constants.ts'
import { git } from '../../test/scratch-repository.ts'
import {
	ADDER_FILE,
	ADDER_IMPLEMENTED_TEXT,
	ADDER_STUB_TEXT,
	ADD_ONE_PYTEST_TEXT,
	ADD_PYTEST_FILE,
	PYTHON_PACKAGE_FILES,
} from '../../test/tdd-runners-python-workspace.constants.ts'
import { requirePytest } from '../../test/tdd-runners-python-workspace.ts'
import {
	createLotVitestPackage,
	lotVerbIn,
	startTestWriter,
} from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readPackageJson } from '../lib/package-json.ts'
import { runCasesOnBase } from '../lib/tdd/base-red.ts'
import { caseLabel } from '../lib/tdd/case-id.ts'
import { checkTddReceipts } from '../lib/tdd/check-tdd-receipts.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RevisedOnBase } from '../lib/tdd/revised-on-base.types.ts'

// the real runs, spied on: a row reads which cases each base run was asked for
vi.mock('../lib/tdd/base-red.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../lib/tdd/base-red.ts')>()
	return { ...actual, runCasesOnBase: vi.fn(actual.runCasesOnBase) }
})

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
	vi.mocked(runCasesOnBase).mockReset()
})

const SUM_FILE = 'src/sum.ts'
const HELPER = 'src/test/wanted.ts'
const TEST_FILE = 'src/sum.test.ts'
const CASE = 'src/sum.test.ts::sum > a'
const SIZE_FILE = 'src/size.ts'
const SIZE_TEST = 'src/size.test.ts'
const SIZE_CASE = 'src/size.test.ts::size > a'
const REASON = 'reworded'
const DEEP = 'expect(sum(1, 2)).toEqual(wanted())'
const REWORDED = 'const t = sum(1, 2); expect(t).toEqual(wanted())'
const WEAK_CALL = 'expect(sum(1, 2)).toBeDefined()'
const OTHER_ARGUMENTS = 'expect(sum(2, 1)).toEqual(wanted())'
const ANY_NUMBER = 'expect.any(Number)'
const ABOVE_ONE_AND_A_HALF = 'expect.toSatisfy((n: number) => n > 1.5)'
const OTHER_BASE = 'the run is measured from another base than the lot base'

function sumText(operator: string): string {
	return `export function sum(a: number, b: number): number {\n\treturn a ${operator} b\n}\n`
}

function helperText(body: string): string {
	return `import { expect } from 'vitest'\nexport function wanted(): unknown {\n\tvoid expect\n\treturn ${body}\n}\n`
}

function testText(params: { body: string; imports?: string }): string {
	const { body, imports = '' } = params
	return `import { sum } from './sum.ts'\nimport { describe, expect, it } from 'vitest'\nimport { wanted } from './test/wanted.ts'\n${imports}describe('sum', () => {\n\tit('a', () => { ${body} })\n})\n`
}

function sizeTestText(params: { body: string; from?: string }): string {
	const { body, from = './size.ts' } = params
	return `import { size } from '${from}'\nimport { describe, expect, it } from 'vitest'\nconst LEAST = 2\nvoid LEAST\ndescribe('size', () => {\n\tit('a', () => { ${body} })\n})\n`
}

/** A base that holds the case: `sum` adds, and the case passes there. */
const HELD_BASE = {
	[SUM_FILE]: sumText('+'),
	[HELPER]: helperText('3'),
	[TEST_FILE]: testText({ body: DEEP }),
}
/** A base the lot's case is not on: `sum` is wrong there. */
const WRONG_BASE = { [SUM_FILE]: sumText('-') }

/** A lot's package: its files, runs and verbs, each dated after the one before. */
function lotPackage(files: Record<string, string>) {
	const { root, lot } = createLotVitestPackage({
		dialecte: { gate: { fast: [{ name: 'check', run: 'true' }] } },
		files,
	})
	const base = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
	let ticks = 0
	let inStation = false
	function nextTime(): Date {
		ticks += 1
		return new Date(TDD_NOW.getTime() + ticks * 1000)
	}
	function put(written: Record<string, string>): void {
		for (const [file, text] of Object.entries(written)) {
			mkdirSync(dirname(join(root, file)), { recursive: true })
			writeFileSync(join(root, file), text)
		}
	}
	async function run(argv: string[]) {
		const now = nextTime()
		const result = await tddIn({ cwd: root, argv, now })
		return { ...result, at: now.toISOString() }
	}
	async function revise(entry: string): Promise<void> {
		if (!inStation) await startTestWriter({ root, lot })
		inStation = true
		await lotVerbIn({ root, argv: ['revised', entry, REASON], now: nextTime() })
	}
	async function moved(from: string, to: string): Promise<void> {
		await lotVerbIn({ root, argv: ['moved', from, to, 'the case moves'], now: nextTime() })
	}
	async function gate() {
		return await checkTddReceipts({ root, packageJson: readPackageJson(root), ref: base })
	}
	return {
		root,
		lot,
		base,
		put,
		red: (...extra: string[]) => run(['red', ...extra]),
		green: () => run(['green']),
		revise,
		moved,
		gate,
	}
}

type LotPackage = ReturnType<typeof lotPackage>

/** The case red, then green. */
async function proveCase(pack: LotPackage): Promise<void> {
	pack.put({ [HELPER]: helperText('3'), [TEST_FILE]: testText({ body: DEEP }) })
	await pack.red()
	pack.put({ [SUM_FILE]: sumText('+') })
	await pack.green()
}

/** The case red, green, then red again: it owes a second green. */
async function redGreenRed(pack: LotPackage): Promise<void> {
	await proveCase(pack)
	pack.put({ [SUM_FILE]: sumText('*'), [TEST_FILE]: testText({ body: OTHER_ARGUMENTS }) })
	await pack.red()
}

/** The answer of the case's last `revised` receipt; undefined without such a receipt or answer. */
function answerOf(params: { root: string; id: string }): RevisedOnBase | undefined {
	return receiptsOfCase(params)
		.filter((receipt) => receipt.kind === 'revised')
		.at(-1)?.onBase
}

/** The kind and flags of the case's last receipt. */
function lastProofOf(params: { root: string; id: string }) {
	const receipt = receiptsOfCase(params).at(-1)
	return { kind: receipt?.kind, flags: receipt?.flags ?? [] }
}

/** Nothing run before the edit: the base alone holds the case. */
async function untouched(_pack: LotPackage): Promise<void> {}

type AskedRow = {
	row: string
	baseFiles: Record<string, string>
	/** What the lot did before the row's edit. */
	before: (pack: LotPackage) => Promise<void>
	written: Record<string, string>
	entry: string
	answer: 'passes' | 'red'
}

const ASKED_ROWS: AskedRow[] = [
	...[CASE, TEST_FILE].map((entry): AskedRow => ({
		row: `1.1 proven, its call weakened, entry ${entry}`,
		baseFiles: WRONG_BASE,
		before: proveCase,
		written: { [TEST_FILE]: testText({ body: WEAK_CALL }), [SUM_FILE]: sumText('*') },
		entry,
		answer: 'passes',
	})),
	{
		row: '1.2 proven, reworded and still strong',
		baseFiles: WRONG_BASE,
		before: proveCase,
		written: { [TEST_FILE]: testText({ body: REWORDED }) },
		entry: CASE,
		answer: 'red',
	},
	...[CASE, TEST_FILE].map((entry): AskedRow => ({
		row: `1.3 a case of the base weakened, entry ${entry}`,
		baseFiles: HELD_BASE,
		before: untouched,
		written: { [TEST_FILE]: testText({ body: WEAK_CALL }), [SUM_FILE]: sumText('*') },
		entry,
		answer: 'passes',
	})),
	{
		row: '1.3 a case of the base following a new behaviour',
		baseFiles: HELD_BASE,
		before: untouched,
		written: {
			[TEST_FILE]: testText({ body: 'expect(sum(1, 2)).toBe(2)' }),
			[SUM_FILE]: sumText('*'),
		},
		entry: CASE,
		answer: 'red',
	},
]

describe(
	'tdd red: a revised case is asked on the lot base',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each(ASKED_ROWS)(
			'$row → revised, exit 0, the receipt holds $answer and the lot base',
			async ({ baseFiles, before, written, entry, answer }) => {
				const pack = lotPackage(baseFiles)
				await before(pack)
				pack.put(written)
				await pack.revise(entry)

				const red = await pack.red()

				expect({
					exitCode: red.exitCode,
					onBase: answerOf({ root: pack.root, id: CASE }),
				}).toEqual({ exitCode: 0, onBase: { answer, base: pack.base, at: red.at } })
			},
		)
	},
)

type UnloadableRow = {
	row: string
	written: Record<string, string>
	why: string
}

const UNLOADABLE_ROWS: UnloadableRow[] = [
	{
		row: '1.4b it calls an export the lot adds',
		written: {
			[SUM_FILE]: `${sumText('+')}export const extra = () => 3\n`,
			[TEST_FILE]: testText({
				body: 'expect(extra()).toBeDefined()',
				imports: "import { extra } from './sum.ts'\n",
			}),
		},
		why: 'missing-export (not a red): extra is not a function',
	},
	{
		row: '1.4b it reads a text file the lot adds',
		written: {
			'src/sum.txt': '3\n',
			[TEST_FILE]: testText({
				body: "expect(sum(1, 2)).toBe(Number(readFileSync(new URL('./sum.txt', import.meta.url), 'utf8')))",
				imports: "import { readFileSync } from 'node:fs'\n",
			}),
		},
		why: 'it lacks a file the test reads',
	},
]

/** S-3: a case of a file the lot adds, red, green, then emptied in place while production is broken. */
async function emptiedInPlace(pack: LotPackage) {
	pack.put({
		[SIZE_FILE]: 'export const size = () => -1\n',
		[SIZE_TEST]: sizeTestText({ body: 'expect(size()).toBeGreaterThan(LEAST)' }),
	})
	await pack.red()
	pack.put({ [SIZE_FILE]: 'export const size = () => 3\n' })
	await pack.green()
	pack.put({
		[SIZE_TEST]: sizeTestText({ body: 'expect(size).toBeDefined()' }),
		[SIZE_FILE]: 'export const size = () => 0\n',
	})
	await pack.revise(SIZE_CASE)
	return SIZE_CASE
}

/** S-2: the same case moved to another file before its red there, then emptied. */
async function movedThenEmptied(pack: LotPackage) {
	const file = 'src/y/size.test.ts'
	const id = `${file}::size > a`
	function moved(body: string): string {
		return sizeTestText({ body, from: '../size.ts' })
	}
	pack.put({
		[SIZE_FILE]: 'export const size = () => -1\n',
		[SIZE_TEST]: sizeTestText({ body: 'expect(size()).toBeGreaterThan(LEAST)' }),
	})
	await pack.red()
	pack.put({ [SIZE_FILE]: 'export const size = () => 3\n' })
	await pack.green()
	rmSync(join(pack.root, SIZE_TEST))
	pack.put({
		[file]: moved('expect(size()).toBeGreaterThan(LEAST)'),
		[SIZE_FILE]: 'export const size = () => -21\n',
	})
	await pack.moved(SIZE_CASE, id)
	await pack.red()
	pack.put({ [SIZE_FILE]: 'export const size = () => 4\n' })
	await pack.green()
	pack.put({
		[SIZE_FILE]: 'export const size = () => -22\n',
		[file]: moved('expect(size).toBeDefined()'),
	})
	await pack.revise(id)
	return id
}

const WHOLE_LOT_ROWS = [
	{ row: '1.4 S-3: a case of a file the lot adds, emptied in place', scenario: emptiedInPlace },
	{
		row: '1.11 S-2: the same case moved to another file, then emptied',
		scenario: movedThenEmptied,
	},
]

describe(
	'tdd red: the base cannot load the revised test',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each(WHOLE_LOT_ROWS)(
			'$row → revised, no answer, the file the lot adds named, and the gate passes',
			async ({ scenario }) => {
				const pack = lotPackage({ [SUM_FILE]: sumText('+') })
				const id = await scenario(pack)

				const red = await pack.red()
				const onBase = answerOf({ root: pack.root, id })
				await pack.green()
				const gate = await pack.gate()

				expect({ exitCode: red.exitCode, onBase, gate: gate.status }).toEqual({
					exitCode: 0,
					onBase: { answer: 'none', lacks: [SIZE_FILE], base: pack.base, at: red.at },
					gate: 'passed',
				})
			},
		)

		it.each(UNLOADABLE_ROWS)('$row → revised, no answer, its cause', async ({ written, why }) => {
			const pack = lotPackage(HELD_BASE)
			pack.put(written)
			await pack.revise(CASE)

			const red = await pack.red()

			expect({ exitCode: red.exitCode, onBase: answerOf({ root: pack.root, id: CASE }) }).toEqual({
				exitCode: 0,
				onBase: { answer: 'none', why, base: pack.base, at: red.at },
			})
		})
	},
)

/** The refusal of rows 1.8 and 1.12, the helper being what changed; `{lot}` the fixture's lot. */
const AFTER_GREEN_LINE =
	"refused  src/sum.test.ts::sum > a  test code changed since its red, after its green, and it passes (src/test/wanted.ts): in a test-writer station (lot station {lot} start test-writer --step <n>): lot revised 'src/sum.test.ts::sum > a' <reason>, then tdd red judges it on the lot base (or records it revised when the base cannot run it)"

describe(
	'tdd red: a case red, green, red, then its test code changed',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('1.5 exact entry, passing on the base → refused; the helper put back, red and green, corrected again → revised, passes', async () => {
			function added(extra: number): string {
				return `export function sum(a: number, b: number): number {\n\treturn a + b + ${extra}\n}\n`
			}
			const pack = lotPackage(HELD_BASE)
			pack.put({ [TEST_FILE]: testText({ body: REWORDED }), [SUM_FILE]: added(1) })
			await pack.red()
			pack.put({ [SUM_FILE]: added(0) })
			await pack.green()
			pack.put({
				[SUM_FILE]: added(2),
				[TEST_FILE]: testText({ body: 'const t = sum(2, 1); expect(t).toEqual(wanted())' }),
			})
			await pack.red()
			pack.put({
				[SUM_FILE]: 'export function sum(a: number, b: number): number {\n\treturn b + a\n}\n',
				[HELPER]: helperText('1 + 2'),
			})
			await pack.revise(CASE)

			const refused = await pack.red()
			pack.put({ [HELPER]: helperText('3') })
			await pack.red()
			await pack.green()
			pack.put({ [HELPER]: helperText('1 + 2') })
			const corrected = await pack.red()

			expect({
				refused: {
					exitCode: refused.exitCode,
					line: caseLineOf({ output: refused.output, id: CASE }),
				},
				corrected: {
					exitCode: corrected.exitCode,
					onBase: answerOf({ root: pack.root, id: CASE }),
				},
			}).toEqual({
				refused: {
					exitCode: 1,
					line: statusLineOf({ label: 'refused', id: CASE, detail: PASSES_ON_BASE_PIN }),
				},
				corrected: { exitCode: 0, onBase: { answer: 'passes', base: pack.base, at: corrected.at } },
			})
		})

		it.each([
			{
				row: '1.8 a helper weakened to pass on the base, a whole-file entry',
				entries: [TEST_FILE],
			},
			{ row: '1.8 the same with no entry', entries: [] },
		])('$row → refused, naming the exact entry', async ({ entries }) => {
			const pack = lotPackage(WRONG_BASE)
			await redGreenRed(pack)
			pack.put({ [HELPER]: helperText(ANY_NUMBER) })
			for (const entry of entries) await pack.revise(entry)

			const red = await pack.red()

			expect({
				exitCode: red.exitCode,
				line: caseLineOf({ output: red.output, id: CASE }),
			}).toEqual({ exitCode: 1, line: filled(AFTER_GREEN_LINE, { lot: pack.lot.name }) })
		})

		it.each([
			{ row: '1.12 a helper weakened in part, an entry on the helper', entry: HELPER },
			{ row: '1.12 the same, a whole-file entry', entry: TEST_FILE },
		])(
			'$row → refused and the gate fails; the command as printed, then tdd red → red on base',
			async ({ entry }) => {
				const pack = lotPackage(WRONG_BASE)
				await redGreenRed(pack)
				pack.put({ [HELPER]: helperText(ABOVE_ONE_AND_A_HALF) })
				await pack.revise(entry)

				const refused = await pack.red()
				const line = caseLineOf({ output: refused.output, id: CASE })
				const gate = await pack.gate()
				const printed = /lot revised '([^']+)' <reason>/.exec(line ?? '')?.[1]
				if (printed !== undefined) await pack.revise(printed)
				const red = await pack.red()

				expect({
					refused: { exitCode: refused.exitCode, line, gate: gate.status },
					followed: { exitCode: red.exitCode, ...lastProofOf({ root: pack.root, id: CASE }) },
				}).toEqual({
					refused: {
						exitCode: 1,
						line: filled(AFTER_GREEN_LINE, { lot: pack.lot.name }),
						gate: 'failed',
					},
					followed: { exitCode: 0, kind: 'red', flags: ['red on base'] },
				})
			},
		)

		it('1.13 the call itself weakened in part, a whole-file entry → red on base, as before', async () => {
			const pack = lotPackage(WRONG_BASE)
			await redGreenRed(pack)
			pack.put({ [TEST_FILE]: testText({ body: 'expect(sum(2, 1)).toBeGreaterThan(1.5)' }) })
			await pack.revise(TEST_FILE)

			const red = await pack.red()

			expect({ exitCode: red.exitCode, ...lastProofOf({ root: pack.root, id: CASE }) }).toEqual({
				exitCode: 0,
				kind: 'red',
				flags: ['red on base'],
			})
		})
	},
)

const TWICE_FILE = 'src/twice.ts'
const TWICE_TEST = 'src/twice.test.ts'
const SECOND_CASE = `${TWICE_TEST}::b`
const THIRD_CASE = `${TWICE_TEST}::c`

function twiceTestText(matcherOfTwo: string, matcherOfThree: string): string {
	return `import { twice } from './twice.ts'\nimport { expect, it } from 'vitest'\nit('b', () => { expect(twice(2)).${matcherOfTwo} })\nit('c', () => { expect(twice(3)).${matcherOfThree} })\n`
}

const TWICE_BASE = {
	...WRONG_BASE,
	[TWICE_FILE]: 'export const twice = (n: number) => n * 2\n',
	[TWICE_TEST]: twiceTestText('toBe(4)', 'toBe(6)'),
}

/** The case red against a total of 4, then corrected to 3 with `sum` right: a covered red. */
async function correctSumAfterItsRed(pack: LotPackage): Promise<void> {
	pack.put({ [HELPER]: helperText('4'), [TEST_FILE]: testText({ body: DEEP }) })
	await pack.red()
	pack.put({ [HELPER]: helperText('3'), [SUM_FILE]: sumText('+') })
	await pack.revise(CASE)
}

describe(
	'tdd red: the base runs of the revised cases',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('1.6 a covered case and two revised ones → one run per kind; a plain red, or nothing changed → none', async () => {
			const pack = lotPackage(TWICE_BASE)
			pack.put({ [HELPER]: helperText('4'), [TEST_FILE]: testText({ body: DEEP }) })
			await pack.red()
			const plain = askedLabels()
			pack.put({
				[HELPER]: helperText('3'),
				[SUM_FILE]: sumText('+'),
				[TWICE_TEST]: twiceTestText('toBeDefined()', 'toBeDefined()'),
			})
			for (const entry of [CASE, SECOND_CASE, THIRD_CASE]) await pack.revise(entry)
			vi.mocked(runCasesOnBase).mockClear()
			await pack.red()
			const both = askedLabels().sort((left, right) => left[0].localeCompare(right[0]))
			vi.mocked(runCasesOnBase).mockClear()
			await pack.red()

			expect({ plain, both, unchanged: askedLabels() }).toEqual({
				plain: [],
				both: [[CASE], [SECOND_CASE, THIRD_CASE]],
				unchanged: [],
			})
		})

		it('1.6 revised cases alone → one run', async () => {
			const pack = lotPackage(TWICE_BASE)
			pack.put({ [TWICE_TEST]: twiceTestText('toBeDefined()', 'toBeDefined()') })
			for (const entry of [SECOND_CASE, THIRD_CASE]) await pack.revise(entry)

			await pack.red()

			expect(askedLabels()).toEqual([[SECOND_CASE, THIRD_CASE]])
		})

		it('1.7 tdd red --base another commit than the lot base → no answer, that cause, no base run', async () => {
			const pack = lotPackage(HELD_BASE)
			pack.put({ [TEST_FILE]: testText({ body: WEAK_CALL }) })
			git({ root: pack.root, args: ['checkout', '-qb', 'the-lot'] })
			git({ root: pack.root, args: ['commit', '-qam', 'weak', '--no-verify'] })
			const other = git({ root: pack.root, args: ['rev-parse', 'HEAD'] }).trim()
			pack.put({
				[SUM_FILE]: sumText('*'),
				[TEST_FILE]: testText({ body: 'const t = sum(1, 2); expect(t).toBeDefined()' }),
			})
			await pack.revise(CASE)

			const red = await pack.red('--base', 'HEAD')

			expect({
				exitCode: red.exitCode,
				onBase: answerOf({ root: pack.root, id: CASE }),
				runs: askedLabels(),
			}).toEqual({
				exitCode: 0,
				onBase: { answer: 'none', why: OTHER_BASE, base: other, at: red.at },
				runs: [],
			})
		})

		it('1.7 a case that owes a green, which another base cannot run → revised, that same cause', async () => {
			const pack = lotPackage(HELD_BASE)
			git({ root: pack.root, args: ['checkout', '-qb', 'the-lot'] })
			pack.put({ 'src/other.ts': 'export const other = 1\n' })
			git({ root: pack.root, args: ['add', 'src/other.ts'] })
			git({ root: pack.root, args: ['commit', '-qm', 'other', '--no-verify'] })
			const other = git({ root: pack.root, args: ['rev-parse', 'HEAD'] }).trim()
			pack.put({
				[SIZE_FILE]: 'export const size = () => -1\n',
				[SIZE_TEST]: sizeTestText({ body: 'expect(size()).toBeGreaterThan(LEAST)' }),
			})
			await pack.red()
			pack.put({
				[SIZE_FILE]: 'export const size = () => 3\n',
				[SIZE_TEST]: sizeTestText({ body: 'expect(size()).toBeGreaterThan(1)' }),
			})
			await pack.revise(SIZE_CASE)

			const red = await pack.red('--base', 'HEAD')

			expect({
				exitCode: red.exitCode,
				onBase: answerOf({ root: pack.root, id: SIZE_CASE }),
			}).toEqual({
				exitCode: 0,
				onBase: { answer: 'none', why: OTHER_BASE, base: other, at: red.at },
			})
		})

		it('1.7 a revised case whose base run passes its bound, beside a covered one → the time-out cause, the covered one red on base', async () => {
			const { runCasesOnBase: realRun } =
				await vi.importActual<typeof import('../lib/tdd/base-red.ts')>('../lib/tdd/base-red.ts')
			const pack = lotPackage(TWICE_BASE)
			await correctSumAfterItsRed(pack)
			pack.put({ [TWICE_TEST]: twiceTestText('toBeDefined()', 'toBe(6)') })
			await pack.revise(SECOND_CASE)
			// the run that holds the revised case never ends: every case of it gets the time-out
			vi.mocked(runCasesOnBase).mockImplementation(async (params) => {
				if (!params.testCases.some((testCase) => testCase.file === TWICE_TEST))
					return await realRun(params)
				return new Map(
					params.testCases.map((testCase) => [
						caseLabel(testCase),
						{ kind: 'refused', reason: 'timeout (not a red)', timedOut: true, wholeRun: true },
					]),
				)
			})

			const red = await pack.red()

			expect({
				onBase: answerOf({ root: pack.root, id: SECOND_CASE }),
				covered: lastProofOf({ root: pack.root, id: CASE }),
				exitCode: red.exitCode,
			}).toEqual({
				onBase: {
					answer: 'none',
					why: 'its run there did not end in time',
					base: pack.base,
					at: red.at,
				},
				covered: { kind: 'red', flags: ['red on base'] },
				exitCode: 0,
			})
		})
	},
)

const PYTEST_CASE = `${ADD_PYTEST_FILE}::test_one`

type PytestRow = {
	row: string
	baseFiles: Record<string, string>
	answer: Pick<RevisedOnBase, 'answer' | 'why'>
}

const PYTEST_ROWS: PytestRow[] = [
	{
		row: '1.10 a pytest case proven and weakened, its module on the base',
		baseFiles: { [ADDER_FILE]: ADDER_STUB_TEXT },
		answer: { answer: 'passes' },
	},
	{
		row: '1.10 the same, its module added by the lot',
		baseFiles: {},
		answer: { answer: 'none', why: "error (not a red): No module named 'adder'" },
	},
]

describe('tdd red: a revised pytest case', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each(PYTEST_ROWS)('$row → revised, the receipt holds the answer', async (row) => {
		requirePytest()
		const pack = lotPackage({
			...PYTHON_PACKAGE_FILES,
			'.gitignore': `${PYTHON_PACKAGE_FILES['.gitignore']}node_modules\n.dialecte/\n`,
			...row.baseFiles,
		})
		pack.put({ [ADDER_FILE]: ADDER_STUB_TEXT, [ADD_PYTEST_FILE]: ADD_ONE_PYTEST_TEXT })
		await pack.red()
		pack.put({ [ADDER_FILE]: ADDER_IMPLEMENTED_TEXT })
		await pack.green()
		pack.put({
			[ADD_PYTEST_FILE]: ADD_ONE_PYTEST_TEXT.replace(/assert .*/, 'assert add is not None'),
		})
		await pack.revise(PYTEST_CASE)

		const red = await pack.red()

		expect({
			exitCode: red.exitCode,
			onBase: answerOf({ root: pack.root, id: PYTEST_CASE }),
		}).toEqual({ exitCode: 0, onBase: { ...row.answer, base: pack.base, at: red.at } })
	})
})
