import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { presenceOf } from '../../../test/presence.ts'
import { createScratchRepository, git, writeFiles } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readPackageJson } from '../package-json.ts'
import { listMisplacedHelpers, misplacedHelperLinesOf } from './helper-placement.ts'
import { createModuleResolver } from './module-resolver.ts'
import { declarationOfManifest } from './package-declaration.ts'
import { readSyncOutputs } from './tdd-files.ts'

import { describe, expect, it } from 'vitest'

import type { MisplacedHelper } from './helper-placement.types.ts'
import type { TddLedger } from './tdd.types.ts'

type Row = {
	base?: Record<string, string>
	packageJson?: Record<string, unknown>
	moves?: [string, string][]
	lot: Record<string, string>
	heldUnder?: 'base' | 'another'
	held?: string[]
	expected: MisplacedHelper[]
}

const OTHER_BASE = '0'.repeat(40)
const VITEST_IMPORT = "import { expect } from 'vitest'\n"
const STEPS = `${VITEST_IMPORT}export const steps = expect\n`
const DECLARATION = "import 'vitest'\ndeclare module 'vitest' {}\n"
const CASES_EXPORT = "export * from './contract.cases.ts'\n"
const SIX_CONSTANTS = [1, 2, 3, 4, 5, 6].map((n) => `export const value${n} = ${n}\n`).join('')

const ROWS: Record<string, Row> = {
	'U-1 steps imports a value from vitest -> named through vitest': {
		lot: { 'src/steps.ts': STEPS },
		expected: [{ file: 'src/steps.ts', through: 'vitest' }],
	},
	'U-2 steps imports only a type from vitest -> named through vitest': {
		lot: {
			'src/steps.ts': "import type { TestContext } from 'vitest'\nexport type T = TestContext\n",
		},
		expected: [{ file: 'src/steps.ts', through: 'vitest' }],
	},
	'U-3 steps imports a lot-added file of a tests folder -> named through it': {
		lot: {
			'src/steps.ts': "import { data } from './__tests__/data.ts'\nexport const steps = data\n",
			'src/__tests__/data.ts': 'export const data = 1\n',
		},
		expected: [{ file: 'src/steps.ts', through: './__tests__/data.ts' }],
	},
	'U-4 steps imports a file of the test folder -> named through it': {
		base: { 'test/shared.ts': 'export const shared = 1\n' },
		lot: {
			'src/steps.ts': "import { shared } from '../test/shared.ts'\nexport const steps = shared\n",
		},
		expected: [{ file: 'src/steps.ts', through: '../test/shared.ts' }],
	},
	'U-5 a imports b and b imports vitest -> both named': {
		lot: {
			'src/a.ts': "import { b } from './b.ts'\nexport const a = b\n",
			'src/b.ts': `${VITEST_IMPORT}export const b = expect\n`,
		},
		expected: [
			{ file: 'src/a.ts', through: './b.ts' },
			{ file: 'src/b.ts', through: 'vitest' },
		],
	},
	'U-6 steps imports only vitest/config -> nothing named': {
		lot: {
			'src/steps.ts':
				"import { defineConfig } from 'vitest/config'\nexport default defineConfig({})\n",
		},
		expected: [],
	},
	'U-7 a file of a tests folder imports vitest -> nothing named': {
		lot: { 'src/__tests__/steps.ts': STEPS },
		expected: [],
	},
	'U-8 a file of a declared production folder imports vitest -> nothing named': {
		packageJson: { dialecte: { tdd: { production: ['src/support'] } } },
		lot: { 'src/support/steps.ts': STEPS },
		expected: [],
	},
	'U-9 a setup file of the vitest config imports vitest -> nothing named': {
		lot: {
			'vitest.config.ts': "export default { test: { setupFiles: ['./src/setup.ts'] } }\n",
			'src/setup.ts': VITEST_IMPORT,
		},
		expected: [],
	},
	'U-10 a modified base file exports the cases file importing vitest -> nothing named': {
		base: { 'src/index.ts': 'export {}\n' },
		lot: { 'src/index.ts': CASES_EXPORT, 'src/contract.cases.ts': STEPS },
		expected: [],
	},
	'U-11 a modified base file importing vitest -> nothing named': {
		base: { 'src/legacy-steps.ts': STEPS },
		lot: { 'src/legacy-steps.ts': `${STEPS}export const more = 1\n` },
		expected: [],
	},
	'U-12 steps held by a state of the base -> nothing named': {
		lot: { 'src/steps.ts': STEPS },
		held: ['src/steps.ts'],
		expected: [],
	},
	'U-12b steps held and a second file importing vitest -> only the second named': {
		lot: { 'src/steps.ts': STEPS, 'src/more-steps.ts': STEPS },
		held: ['src/steps.ts'],
		expected: [{ file: 'src/more-steps.ts', through: 'vitest' }],
	},
	'U-13 steps held by a state of another base -> nothing named': {
		lot: { 'src/steps.ts': STEPS },
		held: ['src/steps.ts'],
		heldUnder: 'another',
		expected: [],
	},
	'U-14 a production stub imported only by its test -> nothing named': {
		lot: {
			'src/sub.ts': 'export function sub(): number {\n\treturn 0\n}\n',
			'src/sub.test.ts': "import { sub } from './sub.ts'\nsub()\n",
		},
		expected: [],
	},
	'U-15 xml and json data files -> nothing named': {
		lot: { 'src/doc.xml': '<a/>\n', 'src/data.json': '{}\n' },
		expected: [],
	},
	'U-16 steps names vitest in a string and a comment only -> nothing named': {
		lot: {
			'src/steps.ts':
				'const note = "import { expect } from \'vitest\'" // vitest\nexport { note }\n',
		},
		expected: [],
	},
	'U-17 a .d.ts declaration for vitest -> nothing named': {
		lot: { 'src/vitest.d.ts': DECLARATION },
		expected: [],
	},
	'U-17b a .d.mts declaration for vitest -> nothing named': {
		lot: { 'src/matchers.d.mts': DECLARATION },
		expected: [],
	},
	'U-18 a constants file importing a lot-added tests folder file -> named': {
		lot: {
			'src/__tests__/rows.ts': 'export const rows = 1\n',
			'src/steps.constants.ts':
				"import { rows } from './__tests__/rows.ts'\nexport const ROWS = rows\n",
		},
		expected: [{ file: 'src/steps.constants.ts', through: './__tests__/rows.ts' }],
	},
	'U-19 a renamed base file gaining a vitest import -> nothing named': {
		base: { 'src/old-steps.ts': SIX_CONSTANTS },
		moves: [['src/old-steps.ts', 'src/steps.ts']],
		lot: { 'src/steps.ts': `${VITEST_IMPORT}${SIX_CONSTANTS}` },
		expected: [],
	},
	'U-20 two files importing node:test -> both named, sorted': {
		lot: {
			'src/z-steps.ts': "import { it } from 'node:test'\nexport { it }\n",
			'src/a-steps.ts': "import { it } from 'node:test'\nexport { it }\n",
		},
		expected: [
			{ file: 'src/a-steps.ts', through: 'node:test' },
			{ file: 'src/z-steps.ts', through: 'node:test' },
		],
	},
	'U-21 a python file importing pytest -> nothing named': {
		lot: { 'src/steps.py': 'import pytest\n' },
		expected: [],
	},
	'U-22 a cli importing a runner file importing node:test -> both named': {
		lot: {
			'src/cli.ts': "import { start } from './runner.ts'\nstart()\n",
			'src/runner.ts': "import { run } from 'node:test'\nexport const start = run\n",
		},
		expected: [
			{ file: 'src/cli.ts', through: './runner.ts' },
			{ file: 'src/runner.ts', through: 'node:test' },
		],
	},
	'U-23 steps importing vitest dynamically -> named through vitest': {
		lot: { 'src/steps.ts': "export const runner = await import('vitest')\n" },
		expected: [{ file: 'src/steps.ts', through: 'vitest' }],
	},
	'U-24 steps mocking a lot-added tests folder file with the global vi -> named through it': {
		lot: {
			'src/__tests__/fake.ts': 'export const fake = 1\n',
			'src/steps.ts': "vi.mock('./__tests__/fake.ts')\nexport {}\n",
		},
		expected: [{ file: 'src/steps.ts', through: './__tests__/fake.ts' }],
	},
	'U-25 steps calling the global expect without an import -> nothing named': {
		lot: { 'src/steps.ts': 'expect(1).toBe(1)\nexport {}\n' },
		expected: [],
	},
	'U-26 a held lot-added index exports the cases file importing vitest -> nothing named': {
		lot: { 'src/index.ts': CASES_EXPORT, 'src/contract.cases.ts': STEPS },
		held: ['src/index.ts'],
		expected: [],
	},
	'U-27 a held index exports cases importing steps importing vitest -> nothing named': {
		lot: {
			'src/index.ts': CASES_EXPORT,
			'src/contract.cases.ts':
				"import { steps } from './contract-steps.ts'\nexport const cases = steps\n",
			'src/contract-steps.ts': STEPS,
		},
		held: ['src/index.ts'],
		expected: [],
	},
	'U-28 c-first imports z-a then m-b, z-a imports m-b, m-b imports vitest -> c-first named through its first import':
		{
			lot: {
				'src/c-first.ts':
					"import { a } from './z-a.ts'\nimport { b } from './m-b.ts'\nexport const c = [a, b]\n",
				'src/z-a.ts': "import { b } from './m-b.ts'\nexport const a = b\n",
				'src/m-b.ts': STEPS,
			},
			expected: [
				{ file: 'src/c-first.ts', through: './z-a.ts' },
				{ file: 'src/m-b.ts', through: 'vitest' },
				{ file: 'src/z-a.ts', through: './m-b.ts' },
			],
		},
}

function sourceFrom(row: Row): Record<string, string> {
	const packageJson = { name: 'demo', type: 'module', ...row.packageJson }
	return {
		'package.json': `${JSON.stringify(packageJson)}\n`,
		'src/add.ts': 'export function add(): number {\n\treturn 0\n}\n',
		...row.base,
	}
}

function ledgerOf(params: { base: string; row: Row }): TddLedger {
	const { base, row } = params
	if (!row.held) return { version: 3, entries: [] }
	const files = Object.fromEntries(row.held.map((file) => [file, 'x']))
	const under = row.heldUnder === 'another' ? OTHER_BASE : base
	return { version: 3, entries: [], production: { [under]: { h: files } } }
}

function listFor(row: Row): MisplacedHelper[] {
	const root = createScratchRepository(sourceFrom(row))
	const base = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
	for (const [from, to] of row.moves ?? []) {
		mkdirSync(dirname(join(root, to)), { recursive: true })
		git({ root, args: ['mv', from, to] })
	}
	writeFiles({ root, files: { 'src/add.test.ts': "import './steps.ts'\n", ...row.lot } })
	return listMisplacedHelpers({
		root,
		base,
		presence: presenceOf({ root, base }),
		declaration: declarationOfManifest(readPackageJson(root)),
		syncOutputs: readSyncOutputs(root),
		resolveModule: createModuleResolver({ root }),
		ledger: ledgerOf({ base, row }),
	})
}

describe('listMisplacedHelpers', () => {
	it.each(Object.entries(ROWS))(
		'%s',
		(_name, row) => {
			expect(listFor(row)).toStrictEqual(row.expected)
		},
		SCRATCH_GIT_CASE_TIMEOUT,
	)
})

const SUMMARY_ONE =
	'tdd red: refused before any run: 1 test code file(s) outside a test folder; nothing recorded'
const SUMMARY_TWO =
	'tdd red: refused before any run: 2 test code file(s) outside a test folder; nothing recorded'
const LINE_TAIL =
	': test code outside a test folder, which tdd counts as production; a red would hold it there and a later move would read as a rollback'
const ROUTE =
	'move each into a test folder (test/, tests/ or __tests__/) and update its imports, then run tdd red again; code the package ships with its tests sits in a narrow folder it declares production: "dialecte": { "tdd": { "production": ["<folder>"] } }'

const TEXT_ROWS: Record<string, { helpers: MisplacedHelper[]; lines: string[] }> = {
	'T-1 one helper -> the summary with 1, the file line, the route': {
		helpers: [{ file: 'src/steps.ts', through: 'vitest' }],
		lines: [SUMMARY_ONE, `refused  src/steps.ts  imports vitest${LINE_TAIL}`, ROUTE],
	},
	'T-2 two helpers -> the summary with 2, both lines in the given order, the route once last': {
		helpers: [
			{ file: 'src/b.ts', through: 'node:test' },
			{ file: 'src/a.ts', through: './b.ts' },
		],
		lines: [
			SUMMARY_TWO,
			`refused  src/b.ts  imports node:test${LINE_TAIL}`,
			`refused  src/a.ts  imports ./b.ts${LINE_TAIL}`,
			ROUTE,
		],
	},
}

describe('misplacedHelperLinesOf', () => {
	it.each(Object.entries(TEXT_ROWS))('%s', (_name, row) => {
		expect(misplacedHelperLinesOf({ helpers: row.helpers })).toStrictEqual(row.lines)
	})
})
