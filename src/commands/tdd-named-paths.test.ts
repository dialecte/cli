/**
 * `tdd red` and `tdd green` read a named file as a package path, whatever form it is written in (`./`, absolute,
 * through a link, from the repository top); a name matching no test file of the change is refused, a path outside the
 * package too; `tdd status` takes no name.
 */
import { existsSync, mkdirSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'

import {
	git,
	initializeRepository,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { VITEST_FOLDER } from '../../test/scratch-vitest-package.constants.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { COMMAND_MAP } from '../lib/command-map/command-map.constants.ts'
import { renderCommandSection } from '../lib/command-map/render-help.ts'
import { realPathOf } from '../lib/file-system.ts'
import { ledgerPath } from '../lib/tdd/tdd-files.ts'
import { runTdd } from './tdd.ts'

import { describe, expect, it } from 'vitest'

const NOW = new Date('2026-12-02T12:00:00.000Z')

/** The package's folder in the repository: the package is not the repository, so the repository-top form exists. */
const PACKAGE_FOLDER = 'create'

const FIXTURE_FILE = 'test/fixtures/shared.ts'
const FIXTURE = 'export const shared = 1\n'
const EDITED_FIXTURE = 'export const shared = 2\n'

const ADD = 'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'

const PASSING_TEST = [
	"import { add } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one plus two → three', () => { expect(add(1, 2)).toBe(3) })",
	'})',
	'',
].join('\n')

const ADD_STUB = 'export function add(left: number, right: number): number {\n\treturn 0\n}\n'

function testText(name: string): string {
	return [
		"import { add } from './add.ts'",
		"import { shared } from '../test/fixtures/shared.ts'",
		"import { describe, expect, it } from 'vitest'",
		`describe('${name}', () => {`,
		`\tit('one plus shared → ${name}', () => { expect(add(1, shared)).toBe(3) })`,
		'})',
		'',
	].join('\n')
}

type Scratch = { root: string; repository: string; link: string }

/**
 * A repository with the vitest package in its `create` folder, `files` written in the package and the fixture
 * changed after the commit; `root` is the package as the machine's real path, `link` a symbolic link to the repository.
 */
function createScratch(params: {
	files?: Record<string, string>
	committed?: Record<string, string>
}): Scratch {
	const base = realPathOf(temporaryFolder('dialecte-named-paths-'))
	const repository = join(base, 'repo')
	const root = join(repository, PACKAGE_FOLDER)
	const committed: Record<string, string> = {
		'package.json': `${JSON.stringify({ name: 'demo', type: 'module', devDependencies: { vitest: '^4.1.8' } }, null, '\t')}\n`,
		'.gitignore': 'node_modules\n',
		'src/add.ts': ADD_STUB,
		[FIXTURE_FILE]: FIXTURE,
		...params.committed,
	}
	initializeRepository({
		root: repository,
		files: Object.fromEntries(
			Object.entries(committed).map(([file, text]) => [`${PACKAGE_FOLDER}/${file}`, text]),
		),
	})
	mkdirSync(join(root, 'node_modules', '.bin'), { recursive: true })
	symlinkSync(VITEST_FOLDER, join(root, 'node_modules', 'vitest'))
	symlinkSync(join('..', 'vitest', 'vitest.mjs'), join(root, 'node_modules', '.bin', 'vitest'))
	const link = join(base, 'link')
	symlinkSync(repository, link)
	writeFiles({ root, files: params.files ?? {} })
	return { root, repository, link }
}

function tdd(params: { cwd: string; argv: string[] }) {
	return runTdd({ cwd: params.cwd, argv: params.argv, now: () => NOW })
}

/** The files the summary line of a red run says it froze, sorted. */
function frozenFilesOf(output: string): string[] {
	const summary = output.split('\n').at(-1) ?? ''
	return (/; frozen: (.*)$/.exec(summary)?.[1] ?? '').split(', ').sort()
}

const FOUR_TESTS = ['a', 'b', 'c', 'd'].map((name) => `src/${name}.test.ts`)

const CHANGED_TESTS = ['add', 'sub', 'mul', 'div'].map((name) => `src/${name}.test.ts`)

/** A changed test file in another folder whose basename is the one a name below is closest to. */
const OTHER_FOLDER_TEST = 'test/aa.test.ts'

function changedTestFiles(): Record<string, string> {
	return Object.fromEntries(
		[...CHANGED_TESTS, OTHER_FOLDER_TEST].map((file) => [file, testText(file)]),
	)
}

describe('tdd red and green naming files in another form than the package form', () => {
	it(
		'four new red test files named ./, absolute, from the repository top and absolute through a link, sharing a changed fixture → all four judged, the fixture frozen with their red',
		{ timeout: HELPER_SCENARIO_TIMEOUT },
		async () => {
			const { root, link } = createScratch({
				files: {
					...Object.fromEntries(FOUR_TESTS.map((file) => [file, testText(file)])),
					[FIXTURE_FILE]: EDITED_FIXTURE,
				},
			})

			const red = await tdd({
				cwd: root,
				argv: [
					'red',
					'./src/a.test.ts',
					join(root, 'src/b.test.ts'),
					`${PACKAGE_FOLDER}/src/c.test.ts`,
					join(link, PACKAGE_FOLDER, 'src/d.test.ts'),
				],
			})

			expect({ exitCode: red.exitCode, frozen: frozenFilesOf(red.output) }).toEqual({
				exitCode: 0,
				frozen: [...FOUR_TESTS, FIXTURE_FILE].sort(),
			})
		},
	)

	it('a case word written ./ → its case judged', { timeout: HELPER_SCENARIO_TIMEOUT }, async () => {
		const { root } = createScratch({ files: { 'src/a.test.ts': testText('src/a.test.ts') } })

		const red = await tdd({
			cwd: root,
			argv: ['red', `./src/a.test.ts::src/a.test.ts > one plus shared → src/a.test.ts`],
		})

		expect(frozenFilesOf(red.output)).toEqual(['src/a.test.ts'])
	})
})

describe('tdd red naming a file that matches no test file of the change', () => {
	it(
		'two unknown names, the first sorting after the second → exit 1, one line each in the order named, the word as written, its read form when it differs, the closest changed files and the count; nothing run',
		{ timeout: HELPER_SCENARIO_TIMEOUT },
		async () => {
			const { root } = createScratch({ files: changedTestFiles() })

			const red = await tdd({ cwd: root, argv: ['red', 'src/ad.test.ts', './src/aa.test.ts'] })

			expect({
				exitCode: red.exitCode,
				lines: red.output.split('\n').filter((line) => line !== ''),
				ledger: existsSync(ledgerPath(root)),
			}).toEqual({
				exitCode: 1,
				lines: [
					'tdd red: src/ad.test.ts is no test file new or changed since the base - closest: src/add.test.ts, src/div.test.ts, src/mul.test.ts (of 5 changed)',
					'tdd red: ./src/aa.test.ts (read as src/aa.test.ts) is no test file new or changed since the base - closest: src/add.test.ts, src/div.test.ts, src/mul.test.ts (of 5 changed)',
				],
				ledger: false,
			})
		},
	)

	it(
		'a case word then a file word, neither matching → exit 1, the lines in the order named across both kinds, the case word as written; no ledger',
		{ timeout: HELPER_SCENARIO_TIMEOUT },
		async () => {
			const { root } = createScratch({ files: changedTestFiles() })

			const red = await tdd({
				cwd: root,
				argv: ['red', './src/x.test.ts::one', 'src/y.test.ts'],
			})

			expect({
				exitCode: red.exitCode,
				lines: red.output
					.split('\n')
					.filter((line) => line !== '')
					.map((line) => line.replace(/ - closest: .*$/, '')),
				ledger: existsSync(ledgerPath(root)),
			}).toEqual({
				exitCode: 1,
				lines: [
					'tdd red: ./src/x.test.ts::one (read as src/x.test.ts) is no test file new or changed since the base',
					'tdd red: src/y.test.ts is no test file new or changed since the base',
				],
				ledger: false,
			})
		},
	)

	it('a name when no test file changed → exit 1 saying no test file changed since the base', async () => {
		const { root } = createScratch({ committed: { 'src/a.test.ts': testText('src/a.test.ts') } })

		const red = await tdd({ cwd: root, argv: ['red', 'src/a.test.ts'] })

		expect({ exitCode: red.exitCode, output: red.output.trim() }).toEqual({
			exitCode: 1,
			output:
				'tdd red: src/a.test.ts is no test file new or changed since the base - no test file changed since the base',
		})
	})

	it('a name and an unchanged file named with a changed one → the unchanged one refused, the changed one not run', async () => {
		const { root } = createScratch({
			committed: { 'src/old.test.ts': testText('src/old.test.ts') },
			files: { 'src/a.test.ts': testText('src/a.test.ts') },
		})

		const red = await tdd({ cwd: root, argv: ['red', 'src/a.test.ts', './src/old.test.ts'] })

		expect({
			exitCode: red.exitCode,
			output: red.output.trim(),
			ledger: existsSync(ledgerPath(root)),
		}).toEqual({
			exitCode: 1,
			output:
				'tdd red: ./src/old.test.ts (read as src/old.test.ts) is no test file new or changed since the base - closest: src/a.test.ts (of 1 changed)',
			ledger: false,
		})
	})

	it('a changed fixture differing from its freeze and changed tests, a name matching none → exit 1 with the line, nothing frozen, no ledger', async () => {
		const { root } = createScratch({
			files: { 'src/a.test.ts': testText('a'), [FIXTURE_FILE]: EDITED_FIXTURE },
		})

		const red = await tdd({ cwd: root, argv: ['red', './src/zz.test.ts'] })

		expect({
			exitCode: red.exitCode,
			output: red.output.trim(),
			ledger: existsSync(ledgerPath(root)),
		}).toEqual({
			exitCode: 1,
			output:
				'tdd red: ./src/zz.test.ts (read as src/zz.test.ts) is no test file new or changed since the base - closest: src/a.test.ts (of 1 changed)',
			ledger: false,
		})
	})

	it('green naming a file no test file of the change matches → exit 1 with the same line', async () => {
		const { root } = createScratch({ files: { 'src/a.test.ts': testText('src/a.test.ts') } })

		const green = await tdd({ cwd: root, argv: ['green', './src/b.test.ts'] })

		expect({ exitCode: green.exitCode, output: green.output.trim() }).toEqual({
			exitCode: 1,
			output:
				'tdd green: ./src/b.test.ts (read as src/b.test.ts) is no test file new or changed since the base - closest: src/a.test.ts (of 1 changed)',
		})
	})
})

describe('tdd green naming a test file moved with its bytes', () => {
	it(
		'the moved file written ./ → not refused, its case judged',
		{ timeout: HELPER_SCENARIO_TIMEOUT },
		async () => {
			// the package is the repository here: a move inside a package in a subfolder is a separate matter
			const root = createVitestPackage({
				files: { 'src/add.ts': ADD, 'src/add.test.ts': PASSING_TEST },
			})
			git({ root, args: ['mv', 'src/add.test.ts', 'src/sum.test.ts'] })

			const green = await tdd({ cwd: root, argv: ['green', './src/sum.test.ts'] })

			expect({
				exitCode: green.exitCode,
				judged: green.output.includes('src/sum.test.ts'),
			}).toEqual({ exitCode: 0, judged: true })
		},
	)
})

describe('tdd red and green naming a path the package does not hold', () => {
	it.each([
		{
			subcommand: 'red',
			word: '../x.test.ts',
			refusal: (root: string) =>
				`tdd red: ../x.test.ts is outside the package ${root} - name a file inside the package`,
		},
		{
			subcommand: 'green',
			word: '../x.test.ts::case one',
			refusal: (root: string) =>
				`tdd green: ../x.test.ts::case one is outside the package ${root} - name a file inside the package`,
		},
		{
			subcommand: 'red',
			word: PACKAGE_FOLDER,
			refusal: () =>
				`tdd red: ${PACKAGE_FOLDER} names no file of the package - name a file, a folder or a glob inside it`,
		},
	])(
		'$subcommand $word → exit 2 with the refusal, no receipt and no ledger entry',
		async ({ subcommand, word, refusal }) => {
			const { root } = createScratch({ files: { 'src/a.test.ts': testText('src/a.test.ts') } })

			const result = await tdd({ cwd: root, argv: [subcommand, 'src/a.test.ts', word] })

			expect({
				exitCode: result.exitCode,
				output: result.output.trim(),
				ledger: existsSync(ledgerPath(root)),
			}).toEqual({ exitCode: 2, output: refusal(root), ledger: false })
		},
	)
})

describe('tdd status', () => {
	it.each([['src/a.test.ts'], ['src/a.test.ts::one'], ['./src/a.test.ts']])(
		'given the word %s → exit 2, status takes no test file or case',
		async (word) => {
			const { root } = createScratch({ files: { 'src/a.test.ts': testText('src/a.test.ts') } })

			const status = await tdd({ cwd: root, argv: ['status', word] })

			expect({ exitCode: status.exitCode, output: status.output.trim() }).toEqual({
				exitCode: 2,
				output:
					'tdd status: takes no test file or case - run tdd status for every case of the change',
			})
		},
	)
})

describe('tdd help', () => {
	const help = String(renderCommandSection({ name: 'tdd', entry: COMMAND_MAP.tdd })).replace(
		/\s+/g,
		' ',
	)

	it.each([
		[
			'the forms a named path may be written in',
			'from the package root, from the repository top or absolute',
		],
		['a named path is read as the package path', 'is read as the package path'],
		['a leading ./ reads from the package root', 'a leading ./ reads from the package root'],
		['an unmatched name is refused', 'a name matching no test file of the change is refused'],
	])('says %s', (_title, phrase) => {
		expect(help).toContain(phrase)
	})

	it('says status takes no test file or case, in usage lines that offer none', () => {
		const statusUsage = COMMAND_MAP.tdd.usage.filter((line) => /\bstatus\b/.test(line))

		expect({
			note: help.includes('takes no test file or case'),
			hasStatusUsage: statusUsage.length > 0,
			usageOffersWord: statusUsage.some(
				(line) => line.includes('<test file>') || line.includes('<case name>'),
			),
		}).toEqual({ note: true, hasStatusUsage: true, usageOffersWord: false })
	})
})
