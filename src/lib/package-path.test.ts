import { mkdirSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'

import { initializeRepository, temporaryFolder } from '../../test/scratch-repository.ts'
import { realPathOf } from './file-system.ts'
import { fillMessage } from './knowledge/standard/fill-message.ts'
import {
	OUTSIDE_THE_PACKAGE,
	PACKAGE_ITSELF,
	PACKAGE_PATH_REFUSALS,
} from './package-path.constants.ts'
import {
	cleanCaseEntry,
	cleanPackagePath,
	isPackagePath,
	readPackagePrefix,
	readWrittenCase,
	readWrittenPath,
} from './package-path.ts'

import { describe, expect, it } from 'vitest'

type Fixture = { repo: string; root: string; link: string; prefix: string }

/**
 * A repository holding the package at `prefix` (`''`: the package is the repository) with `files`, a symbolic link to
 * the repository, and the package root as the machine's real path (the temporary folder is itself under a link).
 */
function fixtureOf(params: { prefix: string; files?: Record<string, string> }): Fixture {
	const { prefix } = params
	const base = realPathOf(temporaryFolder('dialecte-package-path-'))
	const repo = join(base, 'repo')
	const files: Record<string, string> = {}
	for (const [name, content] of Object.entries(params.files ?? {}))
		files[prefix === '' ? name : `${prefix}/${name}`] = content
	files[prefix === '' ? 'src/a.test.ts' : `${prefix}/src/a.test.ts`] = 'a\n'
	initializeRepository({ root: repo, files })
	const link = join(base, 'link')
	symlinkSync(repo, link)
	const root = prefix === '' ? repo : join(repo, prefix)
	return { repo, root, link, prefix }
}

function valuesOf(fixture: Fixture): Record<string, string> {
	const linkedRoot = fixture.prefix === '' ? fixture.link : join(fixture.link, fixture.prefix)
	return { repo: fixture.repo, root: fixture.root, link: fixture.link, linkedRoot }
}

function filled(params: { text: string; fixture: Fixture }): string {
	return fillMessage({ template: params.text, values: valuesOf(params.fixture) })
}

function refusalOf(params: {
	key: keyof typeof PACKAGE_PATH_REFUSALS
	values: Record<string, string>
}): { refusal: string } {
	return {
		refusal: fillMessage({ template: PACKAGE_PATH_REFUSALS[params.key], values: params.values }),
	}
}

type ReadCase = {
	description: string
	prefix?: string
	files?: Record<string, string>
	/** Template: `{root}`, `{linkedRoot}`, `{link}`, `{repo}` are the fixture's. */
	written: string
	expected:
		| { path: string }
		| { refusal: 'empty' | 'outside' | 'notAPath' | 'ambiguous'; values?: Record<string, string> }
}

const SCL = 'packages/scl'

const readCases: ReadCase[] = [
	{
		description: 'src/a.test.ts → itself',
		written: 'src/a.test.ts',
		expected: { path: 'src/a.test.ts' },
	},
	{
		description: './src/a.test.ts → src/a.test.ts',
		written: './src/a.test.ts',
		expected: { path: 'src/a.test.ts' },
	},
	{
		description: 'src/../src/a.test.ts → src/a.test.ts',
		written: 'src/../src/a.test.ts',
		expected: { path: 'src/a.test.ts' },
	},
	{ description: 'a/../x in the package → x', written: 'a/../x', expected: { path: 'x' } },
	{
		description: './src//a.test.ts → src/a.test.ts',
		written: './src//a.test.ts',
		expected: { path: 'src/a.test.ts' },
	},
	{
		description: '{root}/src/a.test.ts absolute → src/a.test.ts',
		written: '{root}/src/a.test.ts',
		expected: { path: 'src/a.test.ts' },
	},
	{
		description: 'absolute through a link → src/a.test.ts',
		written: '{linkedRoot}/src/a.test.ts',
		expected: { path: 'src/a.test.ts' },
	},
	{
		description: 'missing file under a linked path → src/gone.test.ts',
		written: '{linkedRoot}/src/gone.test.ts',
		expected: { path: 'src/gone.test.ts' },
	},
	{
		description: 'missing folder under a linked path → deep/gone/x.ts',
		written: '{linkedRoot}/deep/gone/x.ts',
		expected: { path: 'deep/gone/x.ts' },
	},
	{
		description: './src/**/*.test.ts → src/**/*.test.ts',
		written: './src/**/*.test.ts',
		expected: { path: 'src/**/*.test.ts' },
	},
	{ description: 'src/ → src', written: 'src/', expected: { path: 'src' } },
	{
		description: 'a name with a space inside → read as written',
		written: 'src/a b.test.ts',
		expected: { path: 'src/a b.test.ts' },
	},
	{
		description: 'packages/scl/src/a.test.ts from the top → src/a.test.ts',
		prefix: SCL,
		written: 'packages/scl/src/a.test.ts',
		expected: { path: 'src/a.test.ts' },
	},
	{
		description: 'packages//scl/src/x from the top → src/x',
		prefix: SCL,
		written: 'packages//scl/src/x',
		expected: { path: 'src/x' },
	},
	{
		description: 'src/a.test.ts in a package in a subfolder → src/a.test.ts',
		prefix: SCL,
		written: 'src/a.test.ts',
		expected: { path: 'src/a.test.ts' },
	},
	{
		description: './packages/scl/src/a.test.ts from the root → packages/scl/src/a.test.ts',
		prefix: SCL,
		written: './packages/scl/src/a.test.ts',
		expected: { path: 'packages/scl/src/a.test.ts' },
	},
	{
		description: 'create/src/a.test.ts from the top → src/a.test.ts',
		prefix: 'create',
		written: 'create/src/a.test.ts',
		expected: { path: 'src/a.test.ts' },
	},
	{
		description: 'create/src/**/*.test.ts from the top → src/**/*.test.ts',
		prefix: 'create',
		written: 'create/src/**/*.test.ts',
		expected: { path: 'src/**/*.test.ts' },
	},
	{
		description: 'create/src/a.test.ts with a create entry → ambiguous',
		prefix: 'create',
		files: { 'create/x.ts': 'x\n' },
		written: 'create/src/a.test.ts',
		expected: {
			refusal: 'ambiguous',
			values: { fromPackage: 'create/src/a.test.ts', fromTop: 'src/a.test.ts' },
		},
	},
	{
		description: './create/src/a.test.ts with a create entry → create/src/a.test.ts',
		prefix: 'create',
		files: { 'create/x.ts': 'x\n' },
		written: './create/src/a.test.ts',
		expected: { path: 'create/src/a.test.ts' },
	},
	{
		description: 'create alone → notAPath',
		prefix: 'create',
		written: 'create',
		expected: { refusal: 'notAPath' },
	},
	{
		description: 'create/ alone → notAPath',
		prefix: 'create',
		written: 'create/',
		expected: { refusal: 'notAPath' },
	},
	{
		description: 'packages/scl alone → notAPath',
		prefix: SCL,
		written: 'packages/scl',
		expected: { refusal: 'notAPath' },
	},
	{
		description: '../other/x.test.ts → outside',
		prefix: SCL,
		written: '../other/x.test.ts',
		expected: { refusal: 'outside' },
	},
	{ description: '.. → outside', written: '..', expected: { refusal: 'outside' } },
	{
		description: 'src/../../x → outside',
		written: 'src/../../x',
		expected: { refusal: 'outside' },
	},
	{
		description: 'an absolute path elsewhere → outside',
		written: '{link}/elsewhere/x.test.ts',
		prefix: SCL,
		expected: { refusal: 'outside' },
	},
	{
		description: 'a path above the root through a link → outside',
		written: '{linkedRoot}/../x.test.ts',
		prefix: SCL,
		expected: { refusal: 'outside' },
	},
	{
		description: 'packages/plc/x.test.ts from packages/scl → outside',
		prefix: SCL,
		written: 'packages/plc/x.test.ts',
		expected: { refusal: 'outside' },
	},
	{ description: 'an empty word → empty', written: '', expected: { refusal: 'empty' } },
	{ description: 'spaces only → empty', written: '   ', expected: { refusal: 'empty' } },
	{ description: '. → notAPath', written: '.', expected: { refusal: 'notAPath' } },
	{ description: './ → notAPath', written: './', expected: { refusal: 'notAPath' } },
	{
		description: 'packages/scl/src/a.test.ts with a packages entry → ambiguous',
		prefix: SCL,
		files: { 'packages/x.ts': 'x\n' },
		written: 'packages/scl/src/a.test.ts',
		expected: {
			refusal: 'ambiguous',
			values: { fromPackage: 'packages/scl/src/a.test.ts', fromTop: 'src/a.test.ts' },
		},
	},
	{
		description:
			'packages/plc/x.test.ts from packages/scl with a packages entry → ambiguous, the top reading outside',
		prefix: SCL,
		files: { 'packages/x.ts': 'x\n' },
		written: 'packages/plc/x.test.ts',
		expected: {
			refusal: 'ambiguous',
			values: { fromPackage: 'packages/plc/x.test.ts', fromTop: OUTSIDE_THE_PACKAGE },
		},
	},
	{
		description: 'packages/sclx/x.test.ts from packages/scl → outside',
		prefix: SCL,
		written: 'packages/sclx/x.test.ts',
		expected: { refusal: 'outside' },
	},
	{
		description: 'packages/scl/src/../a.test.ts from the top → a.test.ts',
		prefix: SCL,
		written: 'packages/scl/src/../a.test.ts',
		expected: { path: 'a.test.ts' },
	},
	{
		description: 'packages/scl/../plc/x.test.ts → outside',
		prefix: SCL,
		written: 'packages/scl/../plc/x.test.ts',
		expected: { refusal: 'outside' },
	},
	{
		description: 'create//src/a.test.ts with a create entry → ambiguous',
		prefix: 'create',
		files: { 'create/x.ts': 'x\n' },
		written: 'create//src/a.test.ts',
		expected: {
			refusal: 'ambiguous',
			values: { fromPackage: 'create/src/a.test.ts', fromTop: 'src/a.test.ts' },
		},
	},
	{
		description: 'create with a create entry → ambiguous',
		prefix: 'create',
		files: { 'create/x.ts': 'x\n' },
		written: 'create',
		expected: { refusal: 'ambiguous', values: { fromPackage: 'create', fromTop: PACKAGE_ITSELF } },
	},
	{
		description: 'create/src/a.test.ts with a create FILE → ambiguous',
		prefix: 'create',
		files: { create: 'x\n' },
		written: 'create/src/a.test.ts',
		expected: {
			refusal: 'ambiguous',
			values: { fromPackage: 'create/src/a.test.ts', fromTop: 'src/a.test.ts' },
		},
	},
	{
		description: 'packages from packages/scl, no entry → outside',
		prefix: SCL,
		written: 'packages',
		expected: { refusal: 'outside' },
	},
	{ description: 'a/.. → notAPath', written: 'a/..', expected: { refusal: 'notAPath' } },
	{
		description: 'the root absolute → notAPath',
		written: '{root}',
		expected: { refusal: 'notAPath' },
	},
	{
		description: 'src\\a.test.ts → notAPath',
		written: 'src\\a.test.ts',
		expected: { refusal: 'notAPath' },
	},
	{ description: '\\* → notAPath', written: '\\*', expected: { refusal: 'notAPath' } },
]

function expectedOf(params: {
	testCase: ReadCase
	fixture: Fixture
	written: string
}): { path: string } | { refusal: string } {
	const { expected } = params.testCase
	if ('path' in expected) return expected
	return refusalOf({
		key: expected.refusal,
		values: {
			written: params.written,
			root: params.fixture.root,
			fromPackage: '',
			fromTop: '',
			...expected.values,
		},
	})
}

describe('readWrittenPath', () => {
	for (const testCase of readCases)
		it(testCase.description, () => {
			const fixture = fixtureOf({ prefix: testCase.prefix ?? '', files: testCase.files })
			const written = filled({ text: testCase.written, fixture })
			expect(readWrittenPath({ root: fixture.root, prefix: fixture.prefix, written })).toEqual(
				expectedOf({ testCase, fixture, written }),
			)
		})

	it('create/src/a.test.ts with a create dangling link → ambiguous', () => {
		const fixture = fixtureOf({ prefix: 'create' })
		symlinkSync(join(fixture.repo, 'nowhere'), join(fixture.root, 'create'))
		expect(
			readWrittenPath({ root: fixture.root, prefix: 'create', written: 'create/src/a.test.ts' }),
		).toEqual(
			refusalOf({
				key: 'ambiguous',
				values: {
					written: 'create/src/a.test.ts',
					root: fixture.root,
					fromPackage: 'create/src/a.test.ts',
					fromTop: 'src/a.test.ts',
				},
			}),
		)
	})

	it('the root through a link, the word real → src/a.test.ts', () => {
		const fixture = fixtureOf({ prefix: SCL })
		const linkedRoot = join(fixture.link, SCL)
		expect(
			readWrittenPath({
				root: linkedRoot,
				prefix: SCL,
				written: join(fixture.root, 'src/a.test.ts'),
			}),
		).toEqual({ path: 'src/a.test.ts' })
	})

	it('a link made in the package → read through it', () => {
		const fixture = fixtureOf({ prefix: SCL })
		mkdirSync(join(fixture.repo, 'elsewhere'), { recursive: true })
		symlinkSync(join(fixture.repo, 'elsewhere'), join(fixture.root, 'out'))
		expect(
			readWrittenPath({ root: fixture.root, prefix: SCL, written: join(fixture.root, 'out/x.ts') }),
		).toEqual({ path: 'out/x.ts' })
	})
})

const caseCases: { description: string; prefix?: string; written: string; expected: string }[] = [
	{
		description: './src/a.test.ts::add > one → src/a.test.ts::add > one',
		written: './src/a.test.ts::add > one',
		expected: 'src/a.test.ts::add > one',
	},
	{
		description: 'src/a.test.ts::a//x::b → split on the first separator',
		written: 'src/a.test.ts::a//x::b',
		expected: 'src/a.test.ts::a//x::b',
	},
	{
		description: 'src/a.test.ts::a//b → name untouched',
		written: 'src/a.test.ts::a//b',
		expected: 'src/a.test.ts::a//b',
	},
	{
		description: 'src/a.test.ts::a/../b → name untouched',
		written: 'src/a.test.ts::a/../b',
		expected: 'src/a.test.ts::a/../b',
	},
	{
		description: 'src/a.test.ts::./x → name untouched',
		written: 'src/a.test.ts::./x',
		expected: 'src/a.test.ts::./x',
	},
	{
		description: './src/a.test.ts::add [unit] → project untouched',
		written: './src/a.test.ts::add [unit]',
		expected: 'src/a.test.ts::add [unit]',
	},
	{
		description: 'src/a.test.ts::a\\b → backslash in the name kept',
		written: 'src/a.test.ts::a\\b',
		expected: 'src/a.test.ts::a\\b',
	},
	{
		description: 'src/a.test.ts::a::b → name keeps its separator',
		written: 'src/a.test.ts::a::b',
		expected: 'src/a.test.ts::a::b',
	},
	{
		description: 'packages/scl/src/a.test.ts::add → src/a.test.ts::add',
		prefix: SCL,
		written: 'packages/scl/src/a.test.ts::add',
		expected: 'src/a.test.ts::add',
	},
]

describe('readWrittenCase', () => {
	for (const testCase of caseCases)
		it(testCase.description, () => {
			const fixture = fixtureOf({ prefix: testCase.prefix ?? '' })
			expect(
				readWrittenCase({ root: fixture.root, prefix: fixture.prefix, written: testCase.written }),
			).toEqual({ path: testCase.expected })
		})
})

const caseRefusals: {
	description: string
	prefix?: string
	files?: Record<string, string>
	written: string
	key: keyof typeof PACKAGE_PATH_REFUSALS
	values?: Record<string, string>
}[] = [
	{
		description: '../x.test.ts::add → outside, the whole word named',
		written: '../x.test.ts::add',
		key: 'outside',
	},
	{ description: '::add → empty', written: '::add', key: 'empty' },
	{
		description: 'create/src/a.test.ts::add with a create entry → ambiguous, the whole word named',
		prefix: 'create',
		files: { 'create/x.ts': 'x\n' },
		written: 'create/src/a.test.ts::add',
		key: 'ambiguous',
		values: { fromPackage: 'create/src/a.test.ts', fromTop: 'src/a.test.ts' },
	},
]

describe('readWrittenCase refusals', () => {
	for (const testCase of caseRefusals)
		it(testCase.description, () => {
			const fixture = fixtureOf({ prefix: testCase.prefix ?? '', files: testCase.files })
			expect(
				readWrittenCase({ root: fixture.root, prefix: fixture.prefix, written: testCase.written }),
			).toEqual(
				refusalOf({
					key: testCase.key,
					values: { written: testCase.written, root: fixture.root, ...testCase.values },
				}),
			)
		})
})

const cleanCases: { description: string; path: string; expected: string }[] = [
	{ description: 'a/../b → a/../b', path: 'a/../b', expected: 'a/../b' },
	{ description: '/a//b → /a/b', path: '/a//b', expected: '/a/b' },
	{ description: 'src/ → src', path: 'src/', expected: 'src' },
	{ description: './src// → src', path: './src//', expected: 'src' },
	{ description: 'a//b → a/b', path: 'a//b', expected: 'a/b' },
	{ description: 'a/./b → a/b', path: 'a/./b', expected: 'a/b' },
	{ description: './ → empty', path: './', expected: '' },
	{
		description: './src/a.test.ts → src/a.test.ts',
		path: './src/a.test.ts',
		expected: 'src/a.test.ts',
	},
	{ description: 'src/a.test.ts → itself', path: 'src/a.test.ts', expected: 'src/a.test.ts' },
	{
		description: './src/**/*.test.ts → src/**/*.test.ts',
		path: './src/**/*.test.ts',
		expected: 'src/**/*.test.ts',
	},
]

describe('cleanPackagePath', () => {
	for (const testCase of cleanCases)
		it(testCase.description, () => {
			expect(cleanPackagePath(testCase.path)).toBe(testCase.expected)
		})
})

const isCases: { description: string; path: string; expected: boolean }[] = [
	{ description: 'src/a.test.ts → yes', path: 'src/a.test.ts', expected: true },
	{ description: 'src → yes', path: 'src', expected: true },
	{ description: 'src/**/*.test.ts → yes', path: 'src/**/*.test.ts', expected: true },
	{ description: 'empty → no', path: '', expected: false },
	{ description: '/abs/a.ts → no', path: '/abs/a.ts', expected: false },
	{ description: '../a.ts → no', path: '../a.ts', expected: false },
	{ description: 'a/../b → no', path: 'a/../b', expected: false },
	{ description: 'src\\a.ts → no', path: 'src\\a.ts', expected: false },
	{ description: 'src/ → no', path: 'src/', expected: false },
	{ description: 'a/.. → no', path: 'a/..', expected: false },
	{ description: '. → no', path: '.', expected: false },
	{ description: './src → no', path: './src', expected: false },
	{ description: 'a//b → no', path: 'a//b', expected: false },
	{ description: 'a/./b → no', path: 'a/./b', expected: false },
]

describe('isPackagePath', () => {
	for (const testCase of isCases)
		it(testCase.description, () => {
			expect(isPackagePath(testCase.path)).toBe(testCase.expected)
		})
})

const entryCases: { description: string; entry: string; expected: string }[] = [
	{
		description: './src/a.test.ts::add > one → src/a.test.ts::add > one',
		entry: './src/a.test.ts::add > one',
		expected: 'src/a.test.ts::add > one',
	},
	{
		description: 'src//a.test.ts::a//b → src/a.test.ts::a//b',
		entry: 'src//a.test.ts::a//b',
		expected: 'src/a.test.ts::a//b',
	},
	{
		description: './src/a.test.ts::a/../b [unit] → name and project untouched',
		entry: './src/a.test.ts::a/../b [unit]',
		expected: 'src/a.test.ts::a/../b [unit]',
	},
	{
		description: 'src/a.test.ts::./x → itself',
		entry: 'src/a.test.ts::./x',
		expected: 'src/a.test.ts::./x',
	},
	{
		description: './src/a.test.ts → src/a.test.ts',
		entry: './src/a.test.ts',
		expected: 'src/a.test.ts',
	},
	{
		description: 'src/a.test.ts::a\\b → backslash in the name kept',
		entry: 'src/a.test.ts::a\\b',
		expected: 'src/a.test.ts::a\\b',
	},
	{
		description: 'src/a.test.ts::a//x::b → split on the first separator',
		entry: 'src/a.test.ts::a//x::b',
		expected: 'src/a.test.ts::a//x::b',
	},
]

describe('cleanCaseEntry', () => {
	for (const testCase of entryCases)
		it(testCase.description, () => {
			expect(cleanCaseEntry(testCase.entry)).toBe(testCase.expected)
		})
})

describe('readPackagePrefix', () => {
	it('the repository top → empty', () => {
		const fixture = fixtureOf({ prefix: '' })
		expect(readPackagePrefix({ root: fixture.root })).toBe('')
	})

	it('a package in a subfolder → create', () => {
		const fixture = fixtureOf({ prefix: 'create' })
		expect(readPackagePrefix({ root: fixture.root })).toBe('create')
	})

	it('a package two folders down → packages/scl', () => {
		const fixture = fixtureOf({ prefix: SCL })
		expect(readPackagePrefix({ root: fixture.root })).toBe(SCL)
	})

	it('outside git → empty', () => {
		expect(
			readPackagePrefix({ root: realPathOf(temporaryFolder('dialecte-package-path-nogit-')) }),
		).toBe('')
	})
})
