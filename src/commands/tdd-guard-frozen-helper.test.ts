/**
 * `tdd red` and a shared helper it freezes: a green case the red left out, because its helper had changed, stays left
 * out at the production of that red only, so the same red run again answers the same. At any other production it guards
 * as before, and a helper back at the bytes of the case's green counts as proven. The case `sum` is proven red then
 * green over `src/dep.ts` and `test/expected.ts`; `double`, in a file of its own, reads the same helper. Each case runs
 * real test runs on its own scratch package.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { TddLedger } from '../lib/tdd/tdd.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-11-27T12:00:00.000Z')

/** Up to seven `tdd` runs, a guard's runs of its own included. */
const SCENARIO_TIMEOUT = 2 * HELPER_SCENARIO_TIMEOUT

/** The implementation of a two-argument or one-argument function `name`, returning `body`; no body: its stub. */
function source(params: { name: string; args: string[]; body?: string }): string {
	const statement = params.body
		? `return ${params.body}`
		: `throw new Error('not implemented: ${params.name}')`
	const args = params.args.map((arg) => `${arg}: number`).join(', ')
	return `export function ${params.name}(${args}): number {\n\t${statement}\n}\n`
}

const ADD = { name: 'add', args: ['left', 'right'] }
const ADD_STUB = source(ADD)
const ADD_IMPLEMENTED = source({ ...ADD, body: 'left + right' })
const ADD_ONE_BYTE_OFF = source({ ...ADD, body: 'left - right' })

const DOUBLE = { name: 'double', args: ['value'] }
const DOUBLE_STUB = source(DOUBLE)
const DOUBLE_IMPLEMENTED = source({ ...DOUBLE, body: 'value * 2' })

const TRIPLE_STUB = source({ name: 'triple', args: ['value'] })

/** The shared helper: `expectedSum` is read by the `sum` case only, `expectedDouble` by the `double` case only. */
function helper(params: { sum: string; more?: string }): string {
	return [
		`export function expectedSum(): number {\n\t${params.sum}\n}`,
		'export function expectedDouble(): number {\n\treturn 4\n}',
		params.more ?? '',
		'',
	].join('\n')
}

const HELPER = helper({ sum: 'return 3' })
/** The `sum` case fails on a value. */
const HELPER_WRONG_SUM = helper({ sum: 'return 30' })
/** The `sum` case fails on a plain error, no failure a red takes. */
const HELPER_THROWING = helper({ sum: "throw new Error('no sum')" })
/** Both cases still pass. */
const HELPER_ONE_MORE_EXPORT = helper({ sum: 'return 3', more: 'export const UNUSED = 0' })

/** A test file of one case `<title> → <result>`, its call compared with `expected`. */
function testFile(params: {
	title: string
	module: string
	call: string
	expected: string
	helperImport?: string
}): string {
	return [
		`import { ${params.module} } from './${params.module === 'add' ? 'dep' : params.module}.ts'`,
		...(params.helperImport
			? [`import { ${params.helperImport} } from '../test/expected.ts'`]
			: []),
		"import { describe, expect, it } from 'vitest'",
		`describe('${params.module}', () => {`,
		`\tit('${params.title}', () => { expect(${params.call}).toBe(${params.expected}) })`,
		'})',
		'',
	].join('\n')
}

const SUM_TEST = testFile({
	title: 'one plus two → three',
	module: 'add',
	call: 'add(1, 2)',
	expected: 'expectedSum()',
	helperImport: 'expectedSum',
})
const DOUBLE_TEST = testFile({
	title: 'two twice → four',
	module: 'double',
	call: 'double(2)',
	expected: 'expectedDouble()',
	helperImport: 'expectedDouble',
})
const TRIPLE_TEST = testFile({
	title: 'two thrice → six',
	module: 'triple',
	call: 'triple(2)',
	expected: '6',
})

const SUM_CASE = 'src/h.test.ts::add > one plus two → three'
const DOUBLE_FILE = 'src/double.test.ts'
const TRIPLE_FILE = 'src/triple.test.ts'

type Run = { exitCode: number; output: string }

/** A run with the ledger entries it wrote, by kind. */
type RecordedRun = Run & { recorded: string[] }

function ledgerPath(root: string): string {
	return join(root, '.git', 'dialecte-tdd.json')
}

function readLedger(root: string): TddLedger {
	return JSON.parse(readFileSync(ledgerPath(root), 'utf8')) as TddLedger
}

/** `tdd` in the package, its receipts dated NOW. */
function tdd(params: { root: string; argv: string[] }): Promise<Run> {
	return runTdd({ cwd: params.root, argv: params.argv, now: () => NOW })
}

async function recordedRed(params: { root: string; file: string }): Promise<RecordedRun> {
	const before = readLedger(params.root).entries.length
	const run = await tdd({ root: params.root, argv: ['red', params.file] })
	const recorded = readLedger(params.root)
		.entries.slice(before)
		.map((entry) => entry.kind)
	return { ...run, recorded }
}

/** A package where the `sum` case is red on the stub, then green. */
async function proveSum(): Promise<string> {
	const root = createVitestPackage({})
	writeFiles({
		root,
		files: { 'src/dep.ts': ADD_STUB, 'test/expected.ts': HELPER, 'src/h.test.ts': SUM_TEST },
	})
	await tdd({ root, argv: ['red'] })
	writeFiles({ root, files: { 'src/dep.ts': ADD_IMPLEMENTED } })
	await tdd({ root, argv: ['green'] })
	return root
}

/** The `double` case and its stub written, the helper as given. */
function writeDouble(params: { root: string; helperText: string }): void {
	writeFiles({
		root: params.root,
		files: {
			'test/expected.ts': params.helperText,
			'src/double.ts': DOUBLE_STUB,
			[DOUBLE_FILE]: DOUBLE_TEST,
		},
	})
}

/** The implementation of `add` broken and a third test file with its stub written. */
function breakSumAndWriteTriple(root: string): void {
	writeFiles({
		root,
		files: {
			'src/dep.ts': ADD_ONE_BYTE_OFF,
			'src/triple.ts': TRIPLE_STUB,
			[TRIPLE_FILE]: TRIPLE_TEST,
		},
	})
}

/** The lines of a run that judge or refuse a case. */
function caseLines(output: string): string[] {
	return output.split('\n').filter((line) => /^(red|kept|unchanged|refused)\s/.test(line))
}

function hasRefusalOfWholeRun(output: string): boolean {
	return /^red refused: /m.test(output)
}

/** Whether the run refused naming the `sum` case as a green that fails at this production. */
function namesSumGuard(output: string): boolean {
	return output
		.split('\n')
		.some(
			(line) =>
				line.startsWith(`red refused: ${SUM_CASE}, green at `) &&
				line.endsWith('fails at this production: production went back on a green'),
		)
}

/** A red as the refusal cases compare it. */
function asRefusal(run: RecordedRun): {
	exitCode: number
	namesSum: boolean
	recorded: string[]
} {
	return { exitCode: run.exitCode, namesSum: namesSumGuard(run.output), recorded: run.recorded }
}

const REFUSED = { exitCode: 1, namesSum: true, recorded: ['refused'] }

/** An older engine's ledger: no freeze says at which production it was taken. */
function dropFreezeProduction(root: string): void {
	const ledger = readLedger(root)
	const entries = ledger.entries.map((entry) =>
		entry.kind === 'freeze'
			? Object.fromEntries(Object.entries(entry).filter(([key]) => key !== 'productionHash'))
			: entry,
	)
	writeFileSync(ledgerPath(root), JSON.stringify({ ...ledger, entries }))
}

type GuardScenario = {
	/** The red that freezes the edited helper and leaves `sum` out, then what moves on. */
	arrange: (root: string) => Promise<{ freezing: Run; file: string }>
}

async function moveToAnotherProduction(root: string): Promise<{ freezing: Run; file: string }> {
	writeDouble({ root, helperText: HELPER_WRONG_SUM })
	const freezing = await tdd({ root, argv: ['red', DOUBLE_FILE] })
	await tdd({ root, argv: ['red', DOUBLE_FILE] })
	writeFiles({ root, files: { 'src/extra.ts': 'export const EXTRA = 1\n' } })
	return { freezing, file: DOUBLE_FILE }
}

async function breakAfterHarmlessEdit(root: string): Promise<{ freezing: Run; file: string }> {
	writeDouble({ root, helperText: HELPER_ONE_MORE_EXPORT })
	const freezing = await tdd({ root, argv: ['red', DOUBLE_FILE] })
	breakSumAndWriteTriple(root)
	return { freezing, file: TRIPLE_FILE }
}

async function breakAfterNewGreen(root: string): Promise<{ freezing: Run; file: string }> {
	writeDouble({ root, helperText: HELPER_ONE_MORE_EXPORT })
	const freezing = await tdd({ root, argv: ['red', DOUBLE_FILE] })
	writeFiles({ root, files: { 'src/double.ts': DOUBLE_IMPLEMENTED } })
	await tdd({ root, argv: ['green'] })
	breakSumAndWriteTriple(root)
	return { freezing, file: TRIPLE_FILE }
}

async function rerunOnOlderLedger(root: string): Promise<{ freezing: Run; file: string }> {
	writeDouble({ root, helperText: HELPER_WRONG_SUM })
	const freezing = await tdd({ root, argv: ['red', DOUBLE_FILE] })
	dropFreezeProduction(root)
	return { freezing, file: DOUBLE_FILE }
}

describe('tdd red: a case a red left out for its helper', { timeout: SCENARIO_TIMEOUT }, () => {
	it('the helper edited so that the green case fails, the same named red run again → the same exit and case lines, no refusal', async () => {
		const root = await proveSum()
		writeDouble({ root, helperText: HELPER_WRONG_SUM })

		const first = await tdd({ root, argv: ['red', DOUBLE_FILE] })
		const second = await tdd({ root, argv: ['red', DOUBLE_FILE] })
		const third = await tdd({ root, argv: ['red', DOUBLE_FILE] })

		const expected = { exitCode: 0, refused: false, lines: caseLines(first.output) }
		expect(expected.lines).toHaveLength(1)
		expect(
			[first, second, third].map((run) => ({
				exitCode: run.exitCode,
				refused: hasRefusalOfWholeRun(run.output),
				lines: caseLines(run.output),
			})),
		).toEqual([expected, expected, expected])
	})

	it('the green case in the run failing on a plain error, the same whole red run again → the same refused line of it, never a refusal of the whole run', async () => {
		const root = await proveSum()
		writeDouble({ root, helperText: HELPER_THROWING })

		const first = await tdd({ root, argv: ['red'] })
		const second = await tdd({ root, argv: ['red'] })

		const lines = caseLines(first.output)
		expect(lines).toEqual(
			expect.arrayContaining([
				expect.stringMatching(/^refused\s+src\/h\.test\.ts::/),
				expect.stringMatching(/^red\s+src\/double\.test\.ts::/),
			]),
		)
		const expected = { exitCode: 1, refused: false, lines }
		expect(
			[first, second].map((run) => ({
				exitCode: run.exitCode,
				refused: hasRefusalOfWholeRun(run.output),
				lines: caseLines(run.output),
			})),
		).toEqual([expected, expected])
	})

	it('the helper back at the bytes of the green, production broken → refused at the first run and at the second', async () => {
		const root = await proveSum()
		writeDouble({ root, helperText: HELPER_WRONG_SUM })
		writeFiles({ root, files: { 'src/dep.ts': ADD_ONE_BYTE_OFF } })
		const freezing = await tdd({ root, argv: ['red', DOUBLE_FILE] })
		writeFiles({ root, files: { 'test/expected.ts': HELPER } })

		const first = await recordedRed({ root, file: DOUBLE_FILE })
		const second = await recordedRed({ root, file: DOUBLE_FILE })

		expect(freezing.exitCode).toBe(0)
		expect([asRefusal(first), asRefusal(second)]).toEqual([REFUSED, REFUSED])
	})

	it.each<GuardScenario & { title: string }>([
		{
			title: 'the case failing at a production other than that of the freezing red',
			arrange: moveToAnotherProduction,
		},
		{ title: 'a harmless helper edit, then production broken', arrange: breakAfterHarmlessEdit },
		{ title: 'the case green again, then production broken', arrange: breakAfterNewGreen },
		{ title: 'a freeze that does not say its production', arrange: rerunOnOlderLedger },
	])('$title → the next red is refused naming the case', async ({ arrange }) => {
		const root = await proveSum()
		const { freezing, file } = await arrange(root)

		const red = await recordedRed({ root, file })

		expect(freezing.exitCode).toBe(0)
		expect(asRefusal(red)).toEqual(REFUSED)
	})
})
