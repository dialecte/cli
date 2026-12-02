import { mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { probeCaseInsensitive } from '../store/brief.ts'
import { modulesOf, parseTargets, targetFiles } from './select-cases.ts'

import { describe, expect, it } from 'vitest'

import type { ChangedTestFile, ReportedModule, TddTargets } from './tdd.types.ts'

/** Whether the temporary volume treats a path and its case-swapped spelling as one (the macOS default). */
const CASE_INSENSITIVE = probeCaseInsensitive({ path: tmpdir() })

describe('modulesOf', () => {
	it.skipIf(!CASE_INSENSITIVE)(
		'a root given spelled in another letter case → the module vitest reported under the on-disk spelling is still found (skipped on a case-sensitive volume: there is no other spelling)',
		() => {
			const base = realpathSync(temporaryFolder('dialecte-select-cases-'))
			mkdirSync(join(base, 'Repo', 'src'), { recursive: true })
			writeFileSync(join(base, 'Repo', 'src', 'a.test.ts'), '')
			const reported: ReportedModule = {
				file: join(base, 'Repo', 'src', 'a.test.ts'),
				runner: 'vitest',
				errors: [],
				cases: [],
			}

			expect(
				modulesOf({ root: join(base, 'repo'), modules: [reported], file: 'src/a.test.ts' }),
			).toEqual([reported])
		},
	)

	it('a root spelled as on disk → the module of the file, none for another file', () => {
		const base = realpathSync(temporaryFolder('dialecte-select-cases-'))
		mkdirSync(join(base, 'repo', 'src'), { recursive: true })
		writeFileSync(join(base, 'repo', 'src', 'a.test.ts'), '')
		const reported: ReportedModule = {
			file: join(base, 'repo', 'src', 'a.test.ts'),
			runner: 'vitest',
			errors: [],
			cases: [],
		}

		expect(
			modulesOf({ root: join(base, 'repo'), modules: [reported], file: 'src/a.test.ts' }),
		).toEqual([reported])
		expect(
			modulesOf({ root: join(base, 'repo'), modules: [reported], file: 'src/b.test.ts' }),
		).toEqual([])
	})
})

/** The package of the `parseTargets` rows: a folder of the repository's subfolder `create`, read as its real path. */
function packageRoot(): string {
	const base = realpathSync(temporaryFolder('dialecte-select-cases-'))
	mkdirSync(join(base, 'create', 'src'), { recursive: true })
	return join(base, 'create')
}

type ParseCase = {
	description: string
	words: (root: string) => string[]
	expected: (root: string) => TddTargets | { refusal: string }
}

const parseCases: ParseCase[] = [
	{
		description:
			'a file written ./src/a.test.ts → the package path src/a.test.ts, named as written',
		words: () => ['./src/a.test.ts'],
		expected: () => ({
			cases: [],
			files: ['src/a.test.ts'],
			named: [{ written: './src/a.test.ts', path: 'src/a.test.ts' }],
		}),
	},
	{
		description: 'a file written absolute → the package path, named as written',
		words: (root) => [join(root, 'src', 'a.test.ts')],
		expected: (root) => ({
			cases: [],
			files: ['src/a.test.ts'],
			named: [{ written: join(root, 'src', 'a.test.ts'), path: 'src/a.test.ts' }],
		}),
	},
	{
		description: 'a file written from the repository top → the package path, named as written',
		words: () => ['create/src/a.test.ts'],
		expected: () => ({
			cases: [],
			files: ['src/a.test.ts'],
			named: [{ written: 'create/src/a.test.ts', path: 'src/a.test.ts' }],
		}),
	},
	{
		description:
			'a case word ./src/a.test.ts::add > one → its file part read, its name untouched, named as written whole',
		words: () => ['./src/a.test.ts::add > one'],
		expected: () => ({
			cases: [{ file: 'src/a.test.ts', name: 'add > one' }],
			files: [],
			named: [{ written: './src/a.test.ts::add > one', path: 'src/a.test.ts' }],
		}),
	},
	{
		description:
			'a file and a case word from the top → each in its own list, in the order named, both in named',
		words: () => ['create/src/b.test.ts', 'create/src/a.test.ts::add > one'],
		expected: () => ({
			cases: [{ file: 'src/a.test.ts', name: 'add > one' }],
			files: ['src/b.test.ts'],
			named: [
				{ written: 'create/src/b.test.ts', path: 'src/b.test.ts' },
				{ written: 'create/src/a.test.ts::add > one', path: 'src/a.test.ts' },
			],
		}),
	},
	{
		description: 'a file outside the package → the outside refusal naming the word',
		words: () => ['../other/x.test.ts'],
		expected: (root) => ({
			refusal: `../other/x.test.ts is outside the package ${root} - name a file inside the package`,
		}),
	},
	{
		description: 'a case word outside the package → the refusal names the whole case word',
		words: () => ['../x.test.ts::add > one'],
		expected: (root) => ({
			refusal: `../x.test.ts::add > one is outside the package ${root} - name a file inside the package`,
		}),
	},
	{
		description: 'an empty word → the empty-path refusal',
		words: () => [''],
		expected: () => ({ refusal: 'an empty path - name a file of the package' }),
	},
	{
		description: 'the package named from the top → the refusal says it names no file',
		words: () => ['create'],
		expected: () => ({
			refusal: 'create names no file of the package - name a file, a folder or a glob inside it',
		}),
	},
	{
		description: 'a good word, then two refusing ones → the refusal of the first refusing word',
		words: () => ['./src/a.test.ts', '../x.test.ts', '../y.test.ts'],
		expected: (root) => ({
			refusal: `../x.test.ts is outside the package ${root} - name a file inside the package`,
		}),
	},
]

describe('parseTargets', () => {
	for (const testCase of parseCases)
		it(testCase.description, () => {
			const root = packageRoot()

			expect(parseTargets({ words: testCase.words(root), root, prefix: 'create' })).toEqual(
				testCase.expected(root),
			)
		})
})

function changedFile(file: string): ChangedTestFile {
	return { file, text: 'text\n', baseText: undefined }
}

const CHANGED = ['src/a.test.ts', 'src/b.test.ts', 'src/c.test.ts'].map(changedFile)

describe('targetFiles', () => {
	it('named files matching no changed test file → each in unmatched, in the order named, as written and read', () => {
		expect(
			targetFiles({
				changed: CHANGED,
				targets: {
					cases: [],
					files: ['src/z.test.ts', 'src/a.test.ts', 'src/y.test.ts'],
					named: [
						{ written: './src/z.test.ts', path: 'src/z.test.ts' },
						{ written: 'src/a.test.ts', path: 'src/a.test.ts' },
						{ written: 'src/y.test.ts', path: 'src/y.test.ts' },
					],
				},
			}),
		).toEqual({
			files: [CHANGED[0]],
			unmatched: [
				{ written: './src/z.test.ts', path: 'src/z.test.ts' },
				{ written: 'src/y.test.ts', path: 'src/y.test.ts' },
			],
		})
	})

	it('a case word whose file matches no changed test file → its entry in unmatched, the whole case word as written', () => {
		expect(
			targetFiles({
				changed: CHANGED,
				targets: {
					cases: [{ file: 'src/z.test.ts', name: 'one' }],
					files: [],
					named: [{ written: './src/z.test.ts::one', path: 'src/z.test.ts' }],
				},
			}),
		).toEqual({
			files: [],
			unmatched: [{ written: './src/z.test.ts::one', path: 'src/z.test.ts' }],
		})
	})

	it('files and a case word interleaved, all unmatched → unmatched in exactly the order named: file y, case x, file w', () => {
		expect(
			targetFiles({
				changed: CHANGED,
				targets: {
					cases: [{ file: 'src/x.test.ts', name: 'one' }],
					files: ['src/y.test.ts', 'src/w.test.ts'],
					named: [
						{ written: 'src/y.test.ts', path: 'src/y.test.ts' },
						{ written: './src/x.test.ts::one', path: 'src/x.test.ts' },
						{ written: 'src/w.test.ts', path: 'src/w.test.ts' },
					],
				},
			}),
		).toEqual({
			files: [],
			unmatched: [
				{ written: 'src/y.test.ts', path: 'src/y.test.ts' },
				{ written: './src/x.test.ts::one', path: 'src/x.test.ts' },
				{ written: 'src/w.test.ts', path: 'src/w.test.ts' },
			],
		})
	})

	it('two words reading to one unmatched path → one entry, the first word as written', () => {
		expect(
			targetFiles({
				changed: CHANGED,
				targets: {
					cases: [],
					files: ['src/z.test.ts', 'src/z.test.ts'],
					named: [
						{ written: './src/z.test.ts', path: 'src/z.test.ts' },
						{ written: 'create/src/z.test.ts', path: 'src/z.test.ts' },
					],
				},
			}),
		).toEqual({
			files: [],
			unmatched: [{ written: './src/z.test.ts', path: 'src/z.test.ts' }],
		})
	})
})
