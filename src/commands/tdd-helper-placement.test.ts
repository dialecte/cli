/**
 * `tdd red` refuses a new source file outside a test folder that reaches the test runner or test code, before any run
 * and before any receipt holds it: the file would be recorded as production, and moving it later would read as a
 * rollback. Each case runs a real `tdd red` on its own scratch package.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runTdd } from './tdd.ts'

import { describe, expect, it } from 'vitest'

const NOW = new Date('2026-12-20T12:00:00.000Z')

const GATE_CONFIG = { gate: { fast: [{ name: 'check', run: 'true' }] } }

const LEDGER_PATH = ['.git', 'dialecte-tdd.json']

const ADD_STUB = 'export function add(left: number, right: number): number {\n\treturn 0\n}\n'

const ADD_TEST = [
	"import { add } from './add.ts'",
	"import { stepOf } from './steps.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one plus two → three', () => { expect(add(1, 2) + stepOf() - 1).toBe(3) })",
	'})',
	'',
].join('\n')

const OTHER_TEST = [
	"import { add } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('other', () => {",
	"\tit('two plus two → four', () => { expect(add(2, 2)).toBe(4) })",
	'})',
	'',
].join('\n')

const STEPS_WITH_EXPECT = [
	"import { expect } from 'vitest'",
	'export function stepOf(): number {',
	'\texpect(1).toBe(1)',
	'\treturn 1',
	'}',
	'',
].join('\n')

const STEPS_PLAIN = 'export function stepOf(): number {\n\treturn 1\n}\n'

const MORE_STEPS = [
	"import { expect } from 'vitest'",
	'export function moreOf(): number {',
	'\texpect(2).toBe(2)',
	'\treturn 2',
	'}',
	'',
].join('\n')

function tdd(params: { cwd: string; argv: string[] }) {
	return runTdd({ cwd: params.cwd, argv: params.argv, now: () => NOW })
}

function packageWithAdd(): string {
	return createVitestPackage({ dialecte: GATE_CONFIG, files: { 'src/add.ts': ADD_STUB } })
}

function ledgerTextOf(root: string): string | undefined {
	const path = join(root, ...LEDGER_PATH)
	return existsSync(path) ? readFileSync(path, 'utf8') : undefined
}

/** The refusal a red prints: the summary with the count, one line per file with its import, the route. */
function refusalOf(params: { files: { file: string; through: string }[] }): string[] {
	return [
		`tdd red: refused before any run: ${params.files.length} test code file(s) outside a test folder; nothing recorded`,
		...params.files.map(
			({ file, through }) =>
				`refused  ${file}  imports ${through}: test code outside a test folder, which tdd counts as production; a red would hold it there and a later move would read as a rollback`,
		),
		'move each into a test folder (test/, tests/ or __tests__/) and update its imports, then run tdd red again; code the package ships with its tests sits in a narrow folder it declares production: "dialecte": { "tdd": { "production": ["<folder>"] } }',
	]
}

describe(
	'tdd red and a new test helper outside a test folder',
	{ timeout: HELPER_SCENARIO_TIMEOUT },
	() => {
		it('a lot-added steps file calling vitest, imported by the test file → red refuses with the named file, nothing recorded', async () => {
			const root = packageWithAdd()
			writeFiles({
				root,
				files: { 'src/add.test.ts': ADD_TEST, 'src/steps.ts': STEPS_WITH_EXPECT },
			})

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect(red.output.trimEnd().split('\n')).toEqual(
				refusalOf({ files: [{ file: 'src/steps.ts', through: 'vitest' }] }),
			)
			expect(red.exitCode).toBe(1)
			expect(ledgerTextOf(root)).toBeUndefined()
		})

		it('a second test file not importing the helper, a targeted red → refused the same way: the check is about the tree', async () => {
			const root = packageWithAdd()
			writeFiles({
				root,
				files: {
					'src/add.test.ts': ADD_TEST,
					'src/other.test.ts': OTHER_TEST,
					'src/steps.ts': STEPS_WITH_EXPECT,
				},
			})

			const red = await tdd({ cwd: root, argv: ['red', 'src/other.test.ts'] })

			expect(red.output.trimEnd().split('\n')).toEqual(
				refusalOf({ files: [{ file: 'src/steps.ts', through: 'vitest' }] }),
			)
			expect(red.exitCode).toBe(1)
		})

		it('a helper a receipt already holds and a new one → only the new one is named, the ledger unchanged', async () => {
			const root = packageWithAdd()
			writeFiles({ root, files: { 'src/add.test.ts': ADD_TEST, 'src/steps.ts': STEPS_PLAIN } })
			await tdd({ cwd: root, argv: ['red'] })
			const firstLedger = ledgerTextOf(root)
			writeFileSync(join(root, 'src/steps.ts'), STEPS_WITH_EXPECT)
			writeFiles({ root, files: { 'src/more-steps.ts': MORE_STEPS } })

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect(firstLedger).toBeDefined()
			expect(red.output.trimEnd().split('\n')).toEqual(
				refusalOf({ files: [{ file: 'src/more-steps.ts', through: 'vitest' }] }),
			)
			expect(red.exitCode).toBe(1)
			expect(ledgerTextOf(root)).toBe(firstLedger)
		})
	},
)
