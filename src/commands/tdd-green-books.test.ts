/**
 * `tdd green` accounts for every red-receipted case of its run, per project: a case the run gave no verdict in its
 * project (its file failed to load there, or it was skipped) is refused with the case and the project named, at every
 * green that runs its file. Two node projects, `a` and `b`; the implementation written after red fails to load in `b`
 * alone, as a browser project's import cycle can.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { GREEN_CANNOT_LIST_DETAIL } from '../../test/case-listing-failure.constants.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { GREEN_BALANCE_REASONS } from '../lib/tdd/green-books.constants.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { FROZEN_AFTER_RED } from '../lib/tdd/tdd.constants.ts'
import { runTdd } from './tdd.ts'

import { describe, expect, it } from 'vitest'

import type { TddReceipt } from '../lib/tdd/tdd.types.ts'

const NOW = new Date('2026-12-20T12:00:00.000Z')

const SCENARIO_TIMEOUT = 240_000

/** Projects `a` and `b` hold every test of src; only `b` sets the variable the implementation fails on. */
const TWO_PROJECTS_CONFIG = [
	"import { defineConfig } from 'vitest/config'",
	'export default defineConfig({ test: { projects: [',
	"\t{ test: { name: 'a', include: ['src/**/*.test.ts'] } },",
	"\t{ test: { name: 'b', include: ['src/**/*.test.ts'], env: { LOAD_FAILS: '1' } } },",
	'] } })',
	'',
].join('\n')

/** One project: the run of the skip scenario. */
const ONE_PROJECT_CONFIG = [
	"import { defineConfig } from 'vitest/config'",
	"export default defineConfig({ test: { projects: [{ test: { name: 'a', include: ['src/**/*.test.ts'] } }] } })",
	'',
].join('\n')

const SUB_STUB =
	"export function sub(left: number, right: number): number {\n\tthrow new Error('not implemented: sub')\n}\n"
/** Loads everywhere. */
const SUB_LOADING =
	'export function sub(left: number, right: number): number {\n\treturn left - right\n}\n'
/** Throws at load where `LOAD_FAILS` is set: project `b`. */
const SUB_FAILING_IN_B = `if (process.env.LOAD_FAILS) throw new Error('cannot load in this project')\n${SUB_LOADING}`
const ADD_STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
const ADD_LOADING =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'

const SUB_TEST = [
	"import { sub } from './sub.ts'",
	"import { expect, it } from 'vitest'",
	"it('five minus two → three', () => { expect(sub(5, 2)).toBe(3) })",
	"it('four minus four → zero', () => { expect(sub(4, 4)).toBe(0) })",
	'',
].join('\n')

/** The two sub cases, the first one renamed. */
const SUB_RENAMED_TEST = SUB_TEST.replace('five minus two → three', 'five less two → three')

/** One sub case only: the other was removed after its red. */
const SUB_REMOVED_TEST = [
	"import { sub } from './sub.ts'",
	"import { expect, it } from 'vitest'",
	"it('five minus two → three', () => { expect(sub(5, 2)).toBe(3) })",
	'',
].join('\n')

const ADD_TEST = [
	"import { add } from './add.ts'",
	"import { expect, it } from 'vitest'",
	"it('one plus two → three', () => { expect(add(1, 2)).toBe(3) })",
	'',
].join('\n')

/** One case skipped where `SKIP_AT_GREEN` is set, and one that always runs. */
const SKIPPING_TEST = [
	"import { sub } from './sub.ts'",
	"import { expect, it } from 'vitest'",
	"it('five minus two → three', () => { expect(sub(5, 2)).toBe(3) })",
	"it.skipIf(process.env.SKIP_AT_GREEN)('four minus four → zero', () => { expect(sub(4, 4)).toBe(0) })",
	'',
].join('\n')

const SUB_FILE = 'src/sub.test.ts'
const ADD_FILE = 'src/add.test.ts'
const FIVE = 'five minus two → three'
const FOUR = 'four minus four → zero'

function labelOf(params: { file: string; name: string; project: string }): string {
	return `${params.file}::${params.name} [${params.project}]`
}

function tdd(params: { root: string; argv: string[] }) {
	return runTdd({ cwd: params.root, argv: params.argv, now: () => NOW })
}

/** The case lines of an output: status, label and detail, in order. */
function caseLines(output: string): Array<{ status: string; label: string; detail: string }> {
	return output
		.split('\n')
		.filter((line) => /^(red|refused|green|unchanged|kept|accepted|revised) /.test(line))
		.map((line) => {
			const [status, ...rest] = line.split(/ {2,}/)
			return { status, label: rest[0], detail: rest.slice(1).join('  ') }
		})
}

function summaryOf(output: string): string {
	return (
		output.split('\n').find((line) => line.startsWith('tdd green: ') && /green, /.test(line)) ?? ''
	)
}

/** The receipts of the package's ledger (its freezes left out), oldest first. */
function receiptsOf(root: string): TddReceipt[] {
	const ledger = readLedger(root)
	if ('failure' in ledger) throw new Error(ledger.failure)
	return ledger.entries.filter((entry): entry is TddReceipt => entry.kind !== 'freeze')
}

/** A package with the sub cases red in both projects: the stubs, the test file, one `tdd red`. */
async function redSubPackage(): Promise<string> {
	const root = createVitestPackage({
		files: { 'vitest.config.ts': TWO_PROJECTS_CONFIG, 'src/sub.ts': SUB_STUB },
	})
	writeFiles({ root, files: { [SUB_FILE]: SUB_TEST } })
	const red = await tdd({ root, argv: ['red'] })
	expect(red.exitCode).toBe(0)
	return root
}

/** A test file failing to load in one project is unlisted: its file line, then every case of both projects refused, in label order. */
const UNLISTED_SUB_LINES = [
	{ status: 'refused', label: SUB_FILE, detail: GREEN_CANNOT_LIST_DETAIL },
	...[FIVE, FOUR].flatMap((name) =>
		['a', 'b'].map((project) => ({
			status: 'refused',
			label: labelOf({ file: SUB_FILE, name, project }),
			detail: GREEN_BALANCE_REASONS.notRun,
		})),
	),
]

describe(
	'tdd green refuses a red case that ran no test at green',
	{ timeout: SCENARIO_TIMEOUT },
	() => {
		it('red in projects a and b, the implementation failing to load in b, tdd green → the file refused as unlisted and every case of a and b refused, nothing green, exit 1, no receipt', async () => {
			const root = await redSubPackage()
			const before = receiptsOf(root).length
			writeFileSync(join(root, 'src/sub.ts'), SUB_FAILING_IN_B)

			const green = await tdd({ root, argv: ['green'] })

			expect({
				exitCode: green.exitCode,
				lines: caseLines(green.output),
				summary: summaryOf(green.output),
				added: receiptsOf(root)
					.slice(before)
					.map((receipt) => `${receipt.kind} ${receipt.project}`),
			}).toEqual({
				exitCode: 1,
				lines: UNLISTED_SUB_LINES,
				summary: 'tdd green: 0 green, 0 unchanged, 5 refused',
				added: [],
			})
		})

		it('green in both projects, then the implementation failing to load in b and a second tdd green → the file refused as unlisted with every case of a and b, exit 1 (the earlier green does not account for them)', async () => {
			const root = await redSubPackage()
			writeFileSync(join(root, 'src/sub.ts'), SUB_LOADING)
			const first = await tdd({ root, argv: ['green'] })
			writeFileSync(join(root, 'src/sub.ts'), SUB_FAILING_IN_B)

			const second = await tdd({ root, argv: ['green'] })

			expect({
				first: first.exitCode,
				second: {
					exitCode: second.exitCode,
					refused: caseLines(second.output).filter((line) => line.status === 'refused'),
				},
			}).toEqual({ first: 0, second: { exitCode: 1, refused: UNLISTED_SUB_LINES } })
		})

		it('a first green refused for the unlisted file, then the load fixed and tdd green again → the first exits 1 refusing the unlisted file and every case, the second records all four cases green, exit 0', async () => {
			const root = await redSubPackage()
			writeFileSync(join(root, 'src/sub.ts'), SUB_FAILING_IN_B)
			const first = await tdd({ root, argv: ['green'] })
			writeFileSync(join(root, 'src/sub.ts'), SUB_LOADING)

			const second = await tdd({ root, argv: ['green'] })

			expect({
				first: {
					exitCode: first.exitCode,
					refused: caseLines(first.output).filter((line) => line.status === 'refused'),
				},
				second: {
					exitCode: second.exitCode,
					statuses: caseLines(second.output).map((line) => line.status),
				},
			}).toEqual({
				first: { exitCode: 1, refused: UNLISTED_SUB_LINES },
				second: { exitCode: 0, statuses: ['green', 'green', 'green', 'green'] },
			})
		})

		it('the file unlisted, tdd green --json → refused is 5 and the lines hold the file line and every case line of a and b', async () => {
			const root = await redSubPackage()
			writeFileSync(join(root, 'src/sub.ts'), SUB_FAILING_IN_B)

			const green = await tdd({ root, argv: ['green', '--json'] })

			const report = JSON.parse(green.output) as { refused: number; lines: string[] }
			expect({
				exitCode: green.exitCode,
				refused: report.refused,
				lines: caseLines(report.lines.join('\n')),
			}).toEqual({ exitCode: 1, refused: 5, lines: UNLISTED_SUB_LINES })
		})

		it('a red case skipped at green, its file holding another case that runs → the running case green, the skipped one refused as not run, exit 1', async () => {
			const root = createVitestPackage({
				files: { 'vitest.config.ts': ONE_PROJECT_CONFIG, 'src/sub.ts': SUB_STUB },
			})
			writeFiles({ root, files: { [SUB_FILE]: SKIPPING_TEST } })
			await tdd({ root, argv: ['red'] })
			writeFileSync(join(root, 'src/sub.ts'), SUB_LOADING)
			process.env.SKIP_AT_GREEN = '1'

			let green
			try {
				green = await tdd({ root, argv: ['green'] })
			} finally {
				delete process.env.SKIP_AT_GREEN
			}

			expect({ exitCode: green.exitCode, lines: caseLines(green.output) }).toEqual({
				exitCode: 1,
				lines: [
					{
						status: 'green',
						label: labelOf({ file: SUB_FILE, name: FIVE, project: 'a' }),
						detail: '',
					},
					{
						status: 'refused',
						label: labelOf({ file: SUB_FILE, name: FOUR, project: 'a' }),
						detail: GREEN_BALANCE_REASONS.notRun,
					},
				],
			})
		})

		it('a red case removed from its file after red, the file re-frozen by a second red → the removed case refused with the left-file route, the other green', async () => {
			const root = await redSubPackage()
			writeFileSync(join(root, SUB_FILE), SUB_REMOVED_TEST)
			await tdd({ root, argv: ['red'] })
			writeFileSync(join(root, 'src/sub.ts'), SUB_LOADING)

			const green = await tdd({ root, argv: ['green'] })

			expect({
				exitCode: green.exitCode,
				refused: caseLines(green.output)
					.filter((line) => line.status === 'refused')
					.map((line) => ({ label: line.label, detail: line.detail })),
			}).toEqual({
				exitCode: 1,
				refused: ['a', 'b'].map((project) => ({
					label: labelOf({ file: SUB_FILE, name: FOUR, project }),
					detail: GREEN_BALANCE_REASONS.leftFile,
				})),
			})
		})

		it('a red case renamed in its file after red, no new red → the old label refused as frozen after red', async () => {
			const root = await redSubPackage()
			writeFileSync(join(root, SUB_FILE), SUB_RENAMED_TEST)
			writeFileSync(join(root, 'src/sub.ts'), SUB_LOADING)

			const green = await tdd({ root, argv: ['green'] })

			expect(
				caseLines(green.output).filter(
					(line) => line.label === labelOf({ file: SUB_FILE, name: FIVE, project: 'a' }),
				),
			).toEqual([
				{
					status: 'refused',
					label: labelOf({ file: SUB_FILE, name: FIVE, project: 'a' }),
					detail: FROZEN_AFTER_RED,
				},
			])
		})

		it('the implementation loading in both projects → every case green, exit 0, no balance line', async () => {
			const root = await redSubPackage()
			writeFileSync(join(root, 'src/sub.ts'), SUB_LOADING)

			const green = await tdd({ root, argv: ['green'] })

			expect({
				exitCode: green.exitCode,
				statuses: caseLines(green.output).map((line) => line.status),
				summary: summaryOf(green.output),
			}).toEqual({
				exitCode: 0,
				statuses: ['green', 'green', 'green', 'green'],
				summary: 'tdd green: 4 green, 0 unchanged, 0 refused',
			})
		})

		it('tdd green naming the add file while the sub cases are unaccounted in b → no sub line, the add case green, exit 0', async () => {
			const root = createVitestPackage({
				files: {
					'vitest.config.ts': TWO_PROJECTS_CONFIG,
					'src/sub.ts': SUB_STUB,
					'src/add.ts': ADD_STUB,
				},
			})
			writeFiles({ root, files: { [SUB_FILE]: SUB_TEST, [ADD_FILE]: ADD_TEST } })
			await tdd({ root, argv: ['red'] })
			writeFileSync(join(root, 'src/sub.ts'), SUB_FAILING_IN_B)
			writeFileSync(join(root, 'src/add.ts'), ADD_LOADING)

			const green = await tdd({ root, argv: ['green', ADD_FILE] })

			expect({
				exitCode: green.exitCode,
				files: [...new Set(caseLines(green.output).map((line) => line.label.split('::')[0]))],
			}).toEqual({ exitCode: 0, files: [ADD_FILE] })
		})

		it('the red taken in every project, CI then running project a only, tdd green → the b cases refused as their project not run, exit 1', async () => {
			const root = await redSubPackage()
			writeFileSync(
				join(root, 'package.json'),
				JSON.stringify(
					{
						name: 'demo',
						type: 'module',
						scripts: { 'test:node': 'vitest run --project a' },
						devDependencies: { vitest: '^4.1.8' },
					},
					null,
					'\t',
				),
			)
			writeFiles({
				root,
				files: {
					'.github/workflows/_test.yml': [
						'name: _test',
						'on:',
						'  workflow_call:',
						'jobs:',
						'  test:',
						'    runs-on: ubuntu-24.04',
						'    steps:',
						'      - run: npm run test:node',
						'',
					].join('\n'),
				},
			})
			writeFileSync(join(root, 'src/sub.ts'), SUB_LOADING)

			const green = await tdd({ root, argv: ['green'] })

			expect({
				exitCode: green.exitCode,
				refused: caseLines(green.output)
					.filter((line) => line.status === 'refused')
					.map((line) => ({ label: line.label, detail: line.detail })),
			}).toEqual({
				exitCode: 1,
				refused: [FIVE, FOUR].map((name) => ({
					label: labelOf({ file: SUB_FILE, name, project: 'b' }),
					detail: GREEN_BALANCE_REASONS.projectNotRun,
				})),
			})
		})
	},
)
