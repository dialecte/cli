/**
 * `tdd red`, `tdd green`, `tdd status` and the gate say what the lot base answered for a `revised` case in the same
 * words (design RDB-1b D6 to D8; rows 2.1, 2.3 and 3.1 to 3.3). The words are true when they are printed, and what
 * the base has not answered is asked again.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { tddIn } from '../../test/carry-tdd-workspace.ts'
import { TDD_NOW } from '../../test/carry-workspace.constants.ts'
import {
	askedLabels,
	caseLineOf,
	receiptsOfCase,
	statusLineOf,
} from '../../test/red-b-lot-lines.ts'
import { noRepositoryCli } from '../../test/repository-cli-probe.ts'
import { git, temporaryFolder } from '../../test/scratch-repository.ts'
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
	handToImplementer,
	lotVerbIn,
	startTestWriter,
} from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { buildHandoverCard } from '../lib/handover/handover-card.ts'
import { readPackageJson } from '../lib/package-json.ts'
import { runCasesOnBase } from '../lib/tdd/base-red.ts'
import { caseLabel } from '../lib/tdd/case-id.ts'
import { checkTddReceipts } from '../lib/tdd/check-tdd-receipts.ts'
import { ledgerPath, readLedger } from '../lib/tdd/tdd-files.ts'
import { runGate } from './gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

// the real runs, spied on: one row makes the run of its revised case pass its bound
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
const MOVED_TEST = 'src/y/size.test.ts'
const MOVED_CASE = `${MOVED_TEST}::size > a`
const PYTEST_CASE = `${ADD_PYTEST_FILE}::test_one`
const REASON = 'reworded'
const DEEP = 'expect(sum(1, 2)).toEqual(wanted())'
const REWORDED = 'const t = sum(1, 2); expect(t).toEqual(wanted())'
const WEAK_CALL = 'expect(sum(1, 2)).toBeDefined()'

const PASSES = 'passes on the base too'
const FAILS = 'fails on the base'
const CANT_LOAD_SIZE = "the base can't load src/size.ts"
const OTHER_BASE =
	'the base gives no answer (the run is measured from another base than the lot base)'

function sumText(operator: string): string {
	return `export function sum(a: number, b: number): number {\n\treturn a ${operator} b\n}\n`
}

const WANTED_TEXT = 'export function wanted(): unknown {\n\treturn 3\n}\n'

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
	[HELPER]: WANTED_TEXT,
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
		return await tddIn({ cwd: root, argv, now: nextTime() })
	}
	async function revise(entry: string): Promise<void> {
		if (!inStation) await startTestWriter({ root, lot })
		inStation = true
		await lotVerbIn({
			root,
			argv: ['revised', entry, REASON],
			now: nextTime(),
		})
	}
	async function moved(from: string, to: string): Promise<void> {
		await lotVerbIn({
			root,
			argv: ['moved', from, to, 'the case moves'],
			now: nextTime(),
		})
	}
	async function gateLines(): Promise<string[]> {
		const step = await checkTddReceipts({
			root,
			packageJson: readPackageJson(root),
			ref: base,
		})
		return [...((step.status === 'failed' ? step.lines : step.details) ?? [])]
	}
	return {
		root,
		put,
		red: (...extra: string[]) => run(['red', ...extra]),
		green: () => run(['green']),
		status: () => run(['status']),
		revise,
		moved,
		gateLines,
	}
}

type LotPackage = ReturnType<typeof lotPackage>

/** The case red, then green. */
async function proveCase(pack: LotPackage): Promise<void> {
	pack.put({ [HELPER]: WANTED_TEXT, [TEST_FILE]: testText({ body: DEEP }) })
	await pack.red()
	pack.put({ [SUM_FILE]: sumText('+') })
	await pack.green()
}

/** What the lot did up to its entry: the revised case, and the base its next `tdd red` is given. */
type Arranged = { id: string; redArgs?: string[] }

/** The edit of the case `CASE`, then its exact entry. */
async function editedAndRevised(params: {
	pack: LotPackage
	written: Record<string, string>
}): Promise<Arranged> {
	params.pack.put(params.written)
	await params.pack.revise(CASE)
	return { id: CASE }
}

async function provenAndWeakened(pack: LotPackage): Promise<Arranged> {
	await proveCase(pack)
	return await editedAndRevised({
		pack,
		written: {
			[TEST_FILE]: testText({ body: WEAK_CALL }),
			[SUM_FILE]: sumText('*'),
		},
	})
}

async function provenAndReworded(pack: LotPackage): Promise<Arranged> {
	await proveCase(pack)
	return await editedAndRevised({
		pack,
		written: { [TEST_FILE]: testText({ body: REWORDED }) },
	})
}

async function followsNewBehaviour(pack: LotPackage): Promise<Arranged> {
	return await editedAndRevised({
		pack,
		written: {
			[TEST_FILE]: testText({ body: 'expect(sum(1, 2)).toBe(2)' }),
			[SUM_FILE]: sumText('*'),
		},
	})
}

/** X1: the base's case following a new behaviour, its body reading the helper. */
async function followsThroughTheHelper(pack: LotPackage): Promise<Arranged> {
	return await editedAndRevised({
		pack,
		written: {
			[TEST_FILE]: testText({ body: 'expect(sum(1, 2) + 1).toEqual(wanted())' }),
			[SUM_FILE]: sumText('*'),
		},
	})
}

async function callsAddedExport(pack: LotPackage): Promise<Arranged> {
	return await editedAndRevised({
		pack,
		written: {
			[SUM_FILE]: `${sumText('+')}export const extra = () => 3\n`,
			[TEST_FILE]: testText({
				body: 'expect(extra()).toBeDefined()',
				imports: "import { extra } from './sum.ts'\n",
			}),
		},
	})
}

async function readsAddedFile(pack: LotPackage): Promise<Arranged> {
	return await editedAndRevised({
		pack,
		written: {
			'src/sum.txt': '3\n',
			[TEST_FILE]: testText({
				body: "expect(sum(1, 2)).toBe(Number(readFileSync(new URL('./sum.txt', import.meta.url), 'utf8')))",
				imports: "import { readFileSync } from 'node:fs'\n",
			}),
		},
	})
}

/** S-3: a case of a file the lot adds, red, green, then emptied in place while production is broken. */
async function emptiedInPlace(pack: LotPackage): Promise<Arranged> {
	pack.put({
		[SIZE_FILE]: 'export const size = () => -1\n',
		[SIZE_TEST]: sizeTestText({
			body: 'expect(size()).toBeGreaterThan(LEAST)',
		}),
	})
	await pack.red()
	pack.put({ [SIZE_FILE]: 'export const size = () => 3\n' })
	await pack.green()
	pack.put({
		[SIZE_TEST]: sizeTestText({ body: 'expect(size).toBeDefined()' }),
		[SIZE_FILE]: 'export const size = () => 0\n',
	})
	await pack.revise(SIZE_CASE)
	return { id: SIZE_CASE }
}

/** S-2: the same case moved to another file before its red there, then emptied. */
async function movedThenEmptied(pack: LotPackage): Promise<Arranged> {
	function moved(body: string): string {
		return sizeTestText({ body, from: '../size.ts' })
	}
	pack.put({
		[SIZE_FILE]: 'export const size = () => -1\n',
		[SIZE_TEST]: sizeTestText({
			body: 'expect(size()).toBeGreaterThan(LEAST)',
		}),
	})
	await pack.red()
	pack.put({ [SIZE_FILE]: 'export const size = () => 3\n' })
	await pack.green()
	rmSync(join(pack.root, SIZE_TEST))
	pack.put({
		[MOVED_TEST]: moved('expect(size()).toBeGreaterThan(LEAST)'),
		[SIZE_FILE]: 'export const size = () => -21\n',
	})
	await pack.moved(SIZE_CASE, MOVED_CASE)
	await pack.red()
	pack.put({ [SIZE_FILE]: 'export const size = () => 4\n' })
	await pack.green()
	pack.put({
		[SIZE_FILE]: 'export const size = () => -22\n',
		[MOVED_TEST]: moved('expect(size).toBeDefined()'),
	})
	await pack.revise(MOVED_CASE)
	return { id: MOVED_CASE }
}

/** X5: the weakened case committed, reworded, then judged with `--base HEAD`. */
async function fromAnotherBase(pack: LotPackage): Promise<Arranged> {
	pack.put({ [TEST_FILE]: testText({ body: WEAK_CALL }) })
	git({ root: pack.root, args: ['checkout', '-qb', 'the-lot'] })
	git({ root: pack.root, args: ['commit', '-qam', 'weak', '--no-verify'] })
	const arranged = await editedAndRevised({
		pack,
		written: {
			[SUM_FILE]: sumText('*'),
			[TEST_FILE]: testText({
				body: 'const t = sum(1, 2); expect(t).toBeDefined()',
			}),
		},
	})
	return { ...arranged, redArgs: ['--base', 'HEAD'] }
}

/** A case that owes a green, which another base than the lot's cannot run. */
async function owedFromAnotherBase(pack: LotPackage): Promise<Arranged> {
	git({ root: pack.root, args: ['checkout', '-qb', 'the-lot'] })
	pack.put({ 'src/other.ts': 'export const other = 1\n' })
	git({ root: pack.root, args: ['add', 'src/other.ts'] })
	git({ root: pack.root, args: ['commit', '-qm', 'other', '--no-verify'] })
	pack.put({
		[SIZE_FILE]: 'export const size = () => -1\n',
		[SIZE_TEST]: sizeTestText({
			body: 'expect(size()).toBeGreaterThan(LEAST)',
		}),
	})
	await pack.red()
	pack.put({
		[SIZE_FILE]: 'export const size = () => 3\n',
		[SIZE_TEST]: sizeTestText({ body: 'expect(size()).toBeGreaterThan(1)' }),
	})
	await pack.revise(SIZE_CASE)
	return { id: SIZE_CASE, redArgs: ['--base', 'HEAD'] }
}

/** The base run of the revised case never ends. */
async function neverEndsOnBase(pack: LotPackage): Promise<Arranged> {
	const arranged = await followsNewBehaviour(pack)
	const { runCasesOnBase: realRun } =
		await vi.importActual<typeof import('../lib/tdd/base-red.ts')>('../lib/tdd/base-red.ts')
	vi.mocked(runCasesOnBase).mockImplementation(async (params) => {
		if (params.testCases.length === 0) return await realRun(params)
		return new Map(
			params.testCases.map((testCase) => [
				caseLabel(testCase),
				{
					kind: 'refused',
					reason: 'timeout (not a red)',
					timedOut: true,
					wholeRun: true,
				},
			]),
		)
	})
	return arranged
}

/** A pytest case proven, then weakened; its module is added by the lot. */
async function pytestWeakened(pack: LotPackage): Promise<Arranged> {
	requirePytest()
	pack.put({
		[ADDER_FILE]: ADDER_STUB_TEXT,
		[ADD_PYTEST_FILE]: ADD_ONE_PYTEST_TEXT,
	})
	await pack.red()
	pack.put({ [ADDER_FILE]: ADDER_IMPLEMENTED_TEXT })
	await pack.green()
	pack.put({
		[ADD_PYTEST_FILE]: ADD_ONE_PYTEST_TEXT.replace(/assert .*/, 'assert add is not None'),
	})
	await pack.revise(PYTEST_CASE)
	return { id: PYTEST_CASE }
}

type WordsRow = {
	row: string
	baseFiles: Record<string, string>
	arrange: (pack: LotPackage) => Promise<Arranged>
	words: string
}

const WORDS_ROWS: WordsRow[] = [
	{
		row: '1.1 proven, its call weakened',
		baseFiles: WRONG_BASE,
		arrange: provenAndWeakened,
		words: PASSES,
	},
	{
		row: '1.2 proven, reworded and still strong',
		baseFiles: WRONG_BASE,
		arrange: provenAndReworded,
		words: FAILS,
	},
	{
		row: '1.3 a case of the base following a new behaviour',
		baseFiles: HELD_BASE,
		arrange: followsNewBehaviour,
		words: FAILS,
	},
	{
		row: '1.4 a case of a file the lot adds, emptied in place',
		baseFiles: { [SUM_FILE]: sumText('+') },
		arrange: emptiedInPlace,
		words: CANT_LOAD_SIZE,
	},
	{
		row: '1.4b it calls an export the lot adds',
		baseFiles: HELD_BASE,
		arrange: callsAddedExport,
		words: 'the base gives no answer (missing-export (not a red): extra is not a function)',
	},
	{
		row: '1.4b it reads a text file the lot adds',
		baseFiles: HELD_BASE,
		arrange: readsAddedFile,
		words: 'the base gives no answer (it lacks a file the test reads)',
	},
	{
		row: '1.7 tdd red --base another commit than the lot base',
		baseFiles: HELD_BASE,
		arrange: fromAnotherBase,
		words: OTHER_BASE,
	},
	{
		row: '1.7 a case that owes a green, which another base cannot run',
		baseFiles: HELD_BASE,
		arrange: owedFromAnotherBase,
		words: OTHER_BASE,
	},
	{
		row: '1.7 its base run passes its bound',
		baseFiles: HELD_BASE,
		arrange: neverEndsOnBase,
		words: 'the base gives no answer (its run there did not end in time)',
	},
	{
		row: '1.10 a pytest case, its module added by the lot',
		baseFiles: {
			...PYTHON_PACKAGE_FILES,
			'.gitignore': `${PYTHON_PACKAGE_FILES['.gitignore']}node_modules\n.dialecte/\n`,
		},
		arrange: pytestWeakened,
		words: "the base gives no answer (error (not a red): No module named 'adder')",
	},
	{
		row: '1.11 the emptied case moved to another file',
		baseFiles: { [SUM_FILE]: sumText('+') },
		arrange: movedThenEmptied,
		words: CANT_LOAD_SIZE,
	},
]

/** The `revised` receipts of the case, oldest first. */
function revisedReceiptsOf(params: { root: string; id: string }) {
	return receiptsOfCase(params).filter((receipt) => receipt.kind === 'revised')
}

describe(
	'the words of the base’s answer for a revised case',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each(WORDS_ROWS)(
			'2.1 $row → tdd red, tdd green, tdd status and the gate say them; green keeps the answer',
			async ({ baseFiles, arrange, words }) => {
				const pack = lotPackage(baseFiles)
				const { id, redArgs = [] } = await arrange(pack)

				const red = await pack.red(...redArgs)
				const asked = revisedReceiptsOf({ root: pack.root, id }).at(-1)?.onBase
				await handToImplementer({ root: pack.root })
				// production moved since the red: tdd green records the revised proof again
				pack.put({ 'src/moved-on.ts': 'export const movedOn = 1\n' })
				const green = await pack.green()
				const recorded = revisedReceiptsOf({ root: pack.root, id })
				const status = await pack.status()
				const gate = await pack.gateLines()

				const shortLine = statusLineOf({ label: 'revised', id, detail: words })
				expect({
					red: caseLineOf({ output: red.output, id }),
					green: caseLineOf({ output: green.output, id }),
					status: caseLineOf({ output: status.output, id }),
					gate: gate.filter((line) => line.startsWith(`revised  ${id}`)),
					recordedAgain: recorded.length,
					kept: recorded.at(-1)?.onBase,
				}).toEqual({
					red: `revised  ${id}  ${REASON}  ${words}`,
					green: shortLine,
					status: shortLine,
					gate: [`revised  ${id}  ${REASON}  ${words}`],
					recordedAgain: 2,
					kept: asked,
				})
			},
		)

		it('2.3 a revised receipt of an older cli → tdd green, tdd status and the gate say nothing of the base', async () => {
			const pack = lotPackage(HELD_BASE)
			await followsNewBehaviour(pack)
			await pack.red()
			forgetAnswers(pack.root)
			await handToImplementer({ root: pack.root })
			pack.put({ 'src/moved-on.ts': 'export const movedOn = 1\n' })

			const green = await pack.green()
			const status = await pack.status()
			const gate = await pack.gateLines()

			expect({
				green: caseLineOf({ output: green.output, id: CASE }),
				status: caseLineOf({ output: status.output, id: CASE }),
				gate: gate.filter((line) => line.startsWith(`revised  ${CASE}`)),
			}).toEqual({
				green: `revised  ${CASE}`,
				status: `revised  ${CASE}`,
				gate: [`revised  ${CASE}  ${REASON}`],
			})
		})
	},
)

/** The ledger with the commit each answer was asked at replaced by one that does not exist. */
function loseTheAskedCommit(root: string): void {
	const ledger = readLedger(root)
	if ('failure' in ledger) throw new Error(ledger.failure)
	const entries = ledger.entries.map(function askedElsewhere(entry) {
		if (entry.kind === 'freeze' || !entry.onBase) return entry
		return { ...entry, onBase: { ...entry.onBase, base: 'f'.repeat(40) } }
	})
	writeFileSync(ledgerPath(root), `${JSON.stringify({ ...ledger, entries }, null, '\t')}\n`)
}

/** The ledger as an older cli wrote it: no receipt holds the base's answer. */
function forgetAnswers(root: string): void {
	const ledger = readLedger(root)
	if ('failure' in ledger) throw new Error(ledger.failure)
	const entries = ledger.entries.map(function withoutAnswer(entry) {
		if (entry.kind === 'freeze') return entry
		const { onBase: _onBase, ...older } = entry
		return older
	})
	writeFileSync(ledgerPath(root), `${JSON.stringify({ ...ledger, entries }, null, '\t')}\n`)
}

const TEST_CODE_CHANGED_SINCE_ASKED =
	'its test code changed after the base was asked: run dialecte tdd red'
const BASE_CHANGED_SINCE_ASKED = 'the lot base changed after it was asked: run dialecte tdd red'
const NOT_NEEDED = `revision not needed (nothing changed since its proof): ${REASON}`
const TWICE_FILE = 'src/twice.ts'
const TWICE_TEST = 'src/twice.test.ts'

/** What `tdd green`, `tdd status` and the gate print of the case, as they are. */
async function printedOfCase(pack: LotPackage) {
	const green = await pack.green()
	const status = await pack.status()
	const gate = await pack.gateLines()
	return {
		green: caseLineOf({ output: green.output, id: CASE }),
		status: caseLineOf({ output: status.output, id: CASE }),
		gate: gate.filter((line) => line.startsWith(`revised  ${CASE}`)),
	}
}

/** The three lines when each says `words` of the base. */
function saidEverywhere(words: string) {
	const shortLine = statusLineOf({ label: 'revised', id: CASE, detail: words })
	return {
		green: shortLine,
		status: shortLine,
		gate: [`revised  ${CASE}  ${REASON}  ${words}`],
	}
}

/** One `tdd red`: the line of the case and what the base was asked. */
async function redAsking(params: { pack: LotPackage; args?: string[] }) {
	const { pack, args = [] } = params
	vi.mocked(runCasesOnBase).mockClear()
	const red = await pack.red(...args)
	return {
		line: caseLineOf({ output: red.output, id: CASE }),
		asked: askedLabels(),
	}
}

const ASKED_ONCE = [[CASE]]

function revisedLine(words: string): string {
	return `revised  ${CASE}  ${REASON}  ${words}`
}

/** The card's lines after a gate run on the tree as it is. */
async function cardLinesOf(root: string): Promise<string[]> {
	await runGate({ cwd: root, argv: ['--declare', 'src/'] })
	const card = buildHandoverCard({
		root,
		folder: temporaryFolder('dialecte-card-folder-'),
		branch: 'main',
		head: git({ root, args: ['rev-parse', 'HEAD'] }).trim(),
		notes: undefined,
		lots: [],
		commits: [],
		probe: noRepositoryCli,
	})
	return (card.tdd ?? []).map((line) => line.text.trim())
}

function commitAll(params: { root: string; message: string }): void {
	git({
		root: params.root,
		args: ['commit', '-qam', params.message, '--no-verify'],
	})
}

/** RB: revised on a branch, then main, which now holds the behaviour, is merged in. */
async function mainMergedIn(pack: LotPackage): Promise<void> {
	git({ root: pack.root, args: ['checkout', '-qb', 'the-lot'] })
	await followsNewBehaviour(pack)
	await pack.red()
	commitAll({ root: pack.root, message: 'the lot' })
	git({ root: pack.root, args: ['checkout', '-q', 'main'] })
	pack.put({ [SUM_FILE]: sumText('*') })
	commitAll({ root: pack.root, message: 'main moves' })
	git({ root: pack.root, args: ['checkout', '-q', 'the-lot'] })
	git({ root: pack.root, args: ['merge', '-q', '--no-verify', 'main'] })
}

/** BG: the commit the answer was asked at is gone. */
async function askedAtAGoneCommit(pack: LotPackage): Promise<void> {
	await editedAndRevised({
		pack,
		written: {
			[TEST_FILE]: testText({ body: WEAK_CALL }),
			[SUM_FILE]: sumText('*'),
		},
	})
	await pack.red()
	loseTheAskedCommit(pack.root)
}

describe(
	'the base’s words stay true, and it is asked again',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('3.1 a helper weakened beside the red of another file → green, status and the gate say the test code changed; tdd red asks, and the gate and the card say the new answer', async () => {
			const pack = lotPackage({
				...HELD_BASE,
				[TWICE_FILE]: 'export const twice = (n: number) => n\n',
			})
			await followsThroughTheHelper(pack)
			await pack.red()
			pack.put({
				[HELPER]:
					"import { expect } from 'vitest'\nexport function wanted(): unknown {\n\treturn expect.any(Number)\n}\n",
				[TWICE_TEST]:
					"import { twice } from './twice.ts'\nimport { expect, it } from 'vitest'\nimport { wanted } from './test/wanted.ts'\nvoid wanted\nit('n', () => { expect(twice(2)).toBe(4) })\n",
			})
			await pack.red(TWICE_TEST)
			await handToImplementer({ root: pack.root })
			pack.put({ [TWICE_FILE]: 'export const twice = (n: number) => n * 2\n' })

			const stale = await printedOfCase(pack)
			const again = await redAsking({ pack })
			const gate = await pack.gateLines()
			const card = await cardLinesOf(pack.root)

			expect({
				stale,
				again,
				gate: gate.filter((line) => line.startsWith(`revised  ${CASE}`)),
				card: card.filter((line) => line === PASSES || line === FAILS),
			}).toEqual({
				stale: saidEverywhere(TEST_CODE_CHANGED_SINCE_ASKED),
				again: { line: revisedLine(PASSES), asked: ASKED_ONCE },
				gate: [revisedLine(PASSES)],
				card: [PASSES],
			})
		})

		it.each([
			{
				row: 'main, which holds the behaviour, merged in',
				arrange: mainMergedIn,
			},
			{ row: 'the commit asked is gone', arrange: askedAtAGoneCommit },
		])(
			'3.2 $row → green, status and the gate say the lot base changed; tdd red asks',
			async ({ arrange }) => {
				const pack = lotPackage(HELD_BASE)
				await arrange(pack)

				const stale = await printedOfCase(pack)
				const again = await redAsking({ pack })

				expect({ stale, again }).toEqual({
					stale: saidEverywhere(BASE_CHANGED_SINCE_ASKED),
					again: { line: revisedLine(PASSES), asked: ASKED_ONCE },
				})
			},
		)

		it('3.3 a revised receipt with no answer, nothing changed → asked once at the lot base, never with --base', async () => {
			const pack = lotPackage(HELD_BASE)
			git({ root: pack.root, args: ['checkout', '-qb', 'the-lot'] })
			pack.put({ 'src/other.ts': 'export const other = 1\n' })
			git({ root: pack.root, args: ['add', 'src/other.ts'] })
			commitAll({ root: pack.root, message: 'other' })
			await followsNewBehaviour(pack)
			await pack.red()
			forgetAnswers(pack.root)

			const otherBase = await redAsking({ pack, args: ['--base', 'HEAD'] })
			const asked = await redAsking({ pack })
			const after = await redAsking({ pack })

			expect({
				otherBase: {
					notNeeded: otherBase.line?.includes(NOT_NEEDED),
					asked: otherBase.asked,
				},
				asked,
				after: {
					notNeeded: after.line?.includes(NOT_NEEDED),
					asked: after.asked,
				},
			}).toEqual({
				otherBase: { notNeeded: true, asked: [] },
				asked: { line: revisedLine(FAILS), asked: ASKED_ONCE },
				after: { notNeeded: true, asked: [] },
			})
		})

		it('3.3 a revised case the lot base gave no answer for, nothing changed → not asked again', async () => {
			const pack = lotPackage(HELD_BASE)
			await callsAddedExport(pack)
			await pack.red()

			const again = await redAsking({ pack })

			expect({ notNeeded: again.line?.includes(NOT_NEEDED), asked: again.asked }).toEqual({
				notNeeded: true,
				asked: [],
			})
		})

		it('3.3 a revised case asked with --base, nothing changed → asked once at the lot base', async () => {
			const pack = lotPackage(HELD_BASE)
			const { redArgs = [] } = await fromAnotherBase(pack)
			await pack.red(...redArgs)

			const otherBase = await redAsking({ pack, args: redArgs })
			const asked = await redAsking({ pack })
			const after = await redAsking({ pack })

			expect({
				otherBase: {
					notNeeded: otherBase.line?.includes(NOT_NEEDED),
					asked: otherBase.asked,
				},
				asked,
				after: {
					notNeeded: after.line?.includes(NOT_NEEDED),
					asked: after.asked,
				},
			}).toEqual({
				otherBase: { notNeeded: true, asked: [] },
				asked: { line: revisedLine(PASSES), asked: ASKED_ONCE },
				after: { notNeeded: true, asked: [] },
			})
		})
	},
)
