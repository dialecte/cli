/**
 * `tdd red`, `green` and `status` refuse a run whose runner ended non-zero for no reported failure; `green` also
 * refuses an error outside the cases beside a failed case. Nothing is recorded by a refused run.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runTdd } from './tdd.ts'

import { describe, expect, it } from 'vitest'

import type { TddLedger, TddReceipt } from '../lib/tdd/tdd.types.ts'

const NOW = new Date('2026-12-26T12:00:00.000Z')

const TEST_FILE = 'src/calc.test.ts'

const UNEXPLAINED = 'vitest ended with exit 1, which no failed case and no unloaded file explains:'
const OUTSIDE_ITS_CASES = 'vitest ended with exit 1, with an error outside its cases:'

/** A `globalSetup` whose teardown fails the run after every case passed, as a suite guard does. */
const GUARDED_FILES: Record<string, string> = {
	'vitest.config.js': "export default { test: { globalSetup: './global-setup.js' } }\n",
	'global-setup.js': [
		'export default function setup() {',
		'\treturn function teardown() {',
		'\t\tprocess.exitCode = 1',
		"\t\tthrow new Error('teardown boom')",
		'\t}',
		'}',
		'',
	].join('\n'),
}

const ADD_STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
const ADD = 'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const TWICE_STUB =
	"export function twice(value: number): number {\n\tthrow new Error('not implemented: twice')\n}\n"

const ADDS_CASE = "\tit('adds', () => { expect(add(1, 2)).toBe(3) })"

/** A floating rejection, heard before the case ends. */
const ADDS_LEAKING_CASE = [
	"\tit('adds', async () => {",
	"\t\tvoid Promise.reject(new Error('floating'))",
	'\t\tawait new Promise((resolve) => setTimeout(resolve, 20))',
	'\t\texpect(add(1, 2)).toBe(3)',
	'\t})',
].join('\n')

/** A test file of `calc`: `outer` lines beside the describe, `inner` lines in it. */
function testText(params: { outer?: string[]; inner: string[]; imports?: string }): string {
	return [
		`import { ${params.imports ?? 'add'} } from './calc.ts'`,
		"import { afterAll, describe, expect, it } from 'vitest'",
		...(params.outer ?? []),
		"describe('calc', () => {",
		...params.inner,
		'})',
		'',
	].join('\n')
}

const PLAIN_TEST = testText({ inner: [ADDS_CASE] })

const SUITE_AFTER_HOOK = "\tafterAll(() => { throw new Error('suite after') })"

/** A vitest package holding `committed`, then the test file written as the change. */
function packageWith(params: { committed: Record<string, string>; test: string }): string {
	const root = createVitestPackage({ files: params.committed })
	writeFiles({ root, files: { [TEST_FILE]: params.test } })
	return root
}

async function tdd(params: { root: string; argv: string[] }) {
	const result = await runTdd({ cwd: params.root, argv: params.argv, now: () => NOW })
	return { exitCode: result.exitCode, lines: result.output.split('\n') }
}

/** The receipts of the ledger (its freezes left out), as `<kind> <name>`. */
function receiptLines(root: string): string[] {
	const path = join(root, '.git', 'dialecte-tdd.json')
	if (!existsSync(path)) return []
	const ledger = JSON.parse(readFileSync(path, 'utf8')) as TddLedger
	return ledger.entries
		.filter((entry): entry is TddReceipt => entry.kind !== 'freeze')
		.map((receipt) => `${receipt.kind} ${receipt.name}`)
}

describe(
	'tdd green refuses a run that fails outside its cases',
	{ timeout: HELPER_SCENARIO_TIMEOUT },
	() => {
		const ROWS: Record<
			string,
			{ committed: Record<string, string>; test: string; message: string }
		> = {
			'a globalSetup teardown that sets the exit code and throws → refused, only the red recorded':
				{ committed: GUARDED_FILES, test: PLAIN_TEST, message: 'teardown boom' },
			'a file-level afterAll that throws → refused, only the red recorded': {
				committed: {},
				test: testText({
					outer: ["afterAll(() => { throw new Error('file after') })"],
					inner: [ADDS_CASE],
				}),
				message: 'file after',
			},
			'an afterAll of the describe that throws → refused, only the red recorded': {
				committed: {},
				test: testText({ inner: [SUITE_AFTER_HOOK, ADDS_CASE] }),
				message: 'suite after',
			},
			'a floating rejection → refused, only the red recorded': {
				committed: {},
				test: testText({ inner: [ADDS_LEAKING_CASE] }),
				message: 'floating',
			},
		}

		for (const [name, row] of Object.entries(ROWS))
			it(name, async () => {
				const root = packageWith({
					committed: { ...row.committed, 'src/calc.ts': ADD_STUB },
					test: row.test,
				})
				await expect(tdd({ root, argv: ['red'] })).resolves.toMatchObject({ exitCode: 0 })
				writeFiles({ root, files: { 'src/calc.ts': ADD } })

				const green = await tdd({ root, argv: ['green'] })

				expect(green.lines[0]).toBe(`tdd green: ${UNEXPLAINED}`)
				expect(green.exitCode).toBe(1)
				expect(green.lines.slice(1).join('\n')).toContain(row.message)
				expect(receiptLines(root)).toEqual(['red calc > adds'])
			})
	},
)

describe(
	'tdd red and status refuse a run that fails outside its cases',
	{ timeout: HELPER_SCENARIO_TIMEOUT },
	() => {
		const ROWS: Record<string, { argv: string }> = {
			'red, a new passing case under a failing globalSetup teardown → refused, no receipt': {
				argv: 'red',
			},
			'status, a new test file under a failing globalSetup teardown → refused': { argv: 'status' },
		}

		for (const [name, row] of Object.entries(ROWS))
			it(name, async () => {
				const root = packageWith({
					committed: { ...GUARDED_FILES, 'src/calc.ts': ADD },
					test: PLAIN_TEST,
				})

				const result = await tdd({ root, argv: [row.argv] })

				expect(result.lines[0]).toBe(`tdd ${row.argv}: ${UNEXPLAINED}`)
				expect(result.exitCode).toBe(1)
				expect(receiptLines(root)).toEqual([])
			})
	},
)

describe(
	'tdd red records a failing case whatever else fails in the run',
	{ timeout: HELPER_SCENARIO_TIMEOUT },
	() => {
		const ROWS: Record<string, { committed: Record<string, string>; test: string }> = {
			'a stubbed case under a failing globalSetup teardown → the red recorded': {
				committed: GUARDED_FILES,
				test: PLAIN_TEST,
			},
			'a stubbed case under a describe whose afterAll throws → the red recorded': {
				committed: {},
				test: testText({ inner: [SUITE_AFTER_HOOK, ADDS_CASE] }),
			},
		}

		for (const [name, row] of Object.entries(ROWS))
			it(name, async () => {
				const root = packageWith({
					committed: { ...row.committed, 'src/calc.ts': ADD_STUB },
					test: row.test,
				})

				const red = await tdd({ root, argv: ['red'] })

				expect(red.exitCode).toBe(0)
				expect(receiptLines(root)).toEqual(['red calc > adds'])
			})
	},
)

describe(
	'tdd green refuses an error outside the cases beside a failing case',
	{ timeout: HELPER_SCENARIO_TIMEOUT },
	() => {
		const ROWS: Record<string, string[]> = {
			'green of every case → refused, no green of the implemented case': ['green'],
			'green naming the implemented case alone → refused, no green of it': [
				'green',
				`${TEST_FILE}::calc > adds`,
			],
		}

		for (const [name, argv] of Object.entries(ROWS))
			it(name, async () => {
				const root = packageWith({
					committed: { 'src/calc.ts': ADD_STUB + TWICE_STUB },
					test: testText({
						imports: 'add, twice',
						inner: [
							SUITE_AFTER_HOOK,
							ADDS_CASE,
							"\tit('doubles', () => { expect(twice(2)).toBe(4) })",
						],
					}),
				})
				await expect(tdd({ root, argv: ['red'] })).resolves.toMatchObject({ exitCode: 0 })
				writeFiles({ root, files: { 'src/calc.ts': ADD + TWICE_STUB } })

				const green = await tdd({ root, argv })

				expect(green.lines[0]).toBe(`tdd green: ${OUTSIDE_ITS_CASES}`)
				expect(green.exitCode).toBe(1)
				expect(green.lines.join('\n')).toContain('suite after')
				expect(green.lines).toContainEqual(expect.stringMatching(/^failed: .* > calc > doubles: /))
				expect(receiptLines(root)).toEqual(['red calc > adds', 'red calc > doubles'])
			})
	},
)
