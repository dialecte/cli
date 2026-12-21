/**
 * The override builder: one override per depth of the factory folder that holds a source file, refusing every
 * import that leaves the factory, re-admitting the factory itself and the listed pending modules.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { factoryImportOverrides } from './import-boundary.ts'

import { afterEach, describe, expect, it } from 'vitest'

const EXTENSIONS = '{ts,mts,cts,tsx,js,mjs,cjs,jsx}'
const MESSAGE =
	'src/factory imports only src/factory, Node builtins and declared packages, by a normalized relative path: move the module under src/factory, or give the factory its own'

type RestrictedPattern = { regex?: string; group?: string[]; message: string }

/** Specifiers the never-shapes pattern refuses, whatever they point at, by class. */
const REFUSED_SPECIFIERS = [
	// characters outside the allow-list: whitespace, control, non-ASCII, escapes, query and hash marks, backslashes
	'./\t../lib/x.ts',
	'./..\n/lib/x.ts',
	'../a b.ts',
	'../\u0001x.ts',
	'../\uff41.ts',
	'../\u2024\u2024/x.ts',
	'../../factory/%2e%2e/lib/x.ts',
	'../../factory/..?x/lib/x.ts',
	'../../factory/..#x/lib/x.ts',
	'#internal/x',
	'..\\..\\lib\\x.ts',
	// a colon anywhere but right after a leading node: schemes, any case, drive letters, a second colon
	'file:///abs/x.ts',
	'FILE:/abs/lib/x.ts',
	'data:text/javascript,x',
	'http://host/path',
	'Node:fs',
	'nodes:fs',
	'node:fs:x',
	'a:b',
	'C:\\x',
	// path shapes: absolute, empty segment, not normalized, a parent step after any name, directories
	'/abs/x.ts',
	'../../factory//../lib/x.ts',
	'..//../lib/x.ts',
	'./../lib/x.ts',
	'../../factory/../lib/x.ts',
	'../../factory/runner/./b.ts',
	'../../factory/a./../../lib/x.ts',
	'../../factory/.../../../lib/x.ts',
	'..',
	'../..',
	'../../factory/..',
	// the package's own name and its subpaths
	'@acme/tool.kit',
	'@acme/tool.kit/lookups',
]

/** Specifiers the never-shapes pattern admits: a normalized relative path, a builtin, a package, dotted names. */
const ADMITTED_SPECIFIERS = [
	'./b.ts',
	'./sub/b.ts',
	'../top.ts',
	'../../lib/p.ts',
	'../../factory/runner/b.ts',
	'./.hidden/b.ts',
	'../..foo/b.ts',
	'../../factory/a./b.ts',
	'../../factory/.../x.ts',
	'./s.json',
	'node:fs',
	'node:fs/promises',
	'yaml',
	'vitest',
	'@scope/pkg',
	'@acme/toolxkit',
	'@acme/tool.kit-x',
]

/** The patterns of the first override, as the builder made them. */
function patternsOf(override: { rules?: unknown }): RestrictedPattern[] {
	const rules = override.rules as Record<string, [string, { patterns: RestrictedPattern[] }]>
	return rules['no-restricted-imports'][1].patterns
}

const folders: string[] = []

afterEach(() => {
	for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

/** A temporary package holding a `package.json` (unless `manifest` is null) and the given files, each empty. */
function packageOf(params: { manifest: string | null; files: string[] }): string {
	const root = mkdtempSync(join(tmpdir(), 'dialecte-boundary-'))
	folders.push(root)
	if (params.manifest !== null) writeFileSync(join(root, 'package.json'), params.manifest)
	for (const file of params.files) {
		mkdirSync(dirname(join(root, file)), { recursive: true })
		writeFileSync(join(root, file), '')
	}
	return root
}

describe('the factory import override builder', () => {
	it.each([
		{
			title:
				'source files at depths 1 and 3 and only a json file at depth 2 -> one override per source depth, in depth order',
			files: ['src/factory/top.ts', 'src/factory/a/b/deep.mts', 'src/factory/a/data.json'],
			expected: [[`src/factory/*.${EXTENSIONS}`], [`src/factory/*/*/*.${EXTENSIONS}`]],
		},
		{
			title: 'an empty factory folder -> no override',
			files: ['src/factory/.keep'],
			expected: [],
		},
	])('$title', ({ files, expected }) => {
		const root = packageOf({ manifest: '{"name":"@acme/tool"}', files })

		const overrides = factoryImportOverrides({ packageRoot: root, pending: [] })

		expect(overrides.map((override) => override.files)).toEqual(expected)
	})

	it('a pending module in the source folder and one in the test folder -> each depth carries the never-shapes pattern first, which refuses every sample of each class and admits the legitimate ones, then the group refusing every parent import except the factory and both modules', () => {
		const root = packageOf({
			manifest: '{"name":"@acme/tool.kit"}',
			files: ['src/factory/runner/a.ts'],
		})

		const overrides = factoryImportOverrides({
			packageRoot: root,
			pending: ['src/lib/a.ts', 'test/b.ts'],
		})

		const [neverShapes, parents] = patternsOf(overrides[0] ?? {})
		const refusing = new RegExp(neverShapes?.regex ?? '(?!)')
		expect({
			files: overrides.map((override) => override.files),
			messages: [neverShapes?.message, parents?.message],
			group: parents?.group,
			notRefused: REFUSED_SPECIFIERS.filter((specifier) => !refusing.test(specifier)),
			wronglyRefused: ADMITTED_SPECIFIERS.filter((specifier) => refusing.test(specifier)),
		}).toEqual({
			files: [[`src/factory/*/*.${EXTENSIONS}`]],
			messages: [MESSAGE, MESSAGE],
			group: ['../../**', '!../../factory/**', '!../../lib/a.ts', '!../../../test/b.ts'],
			notRefused: [],
			wronglyRefused: [],
		})
	})

	it.each([
		{
			title: 'no factory folder -> throws naming src/factory',
			manifest: '{"name":"@acme/tool"}',
			files: ['src/other.ts'],
			message: /src\/factory/,
		},
		{
			title: 'no package manifest -> throws naming package.json',
			manifest: null,
			files: ['src/factory/top.ts'],
			message: /package\.json/,
		},
		{
			title: 'a nameless package manifest -> throws naming its name',
			manifest: '{"version":"1.0.0"}',
			files: ['src/factory/top.ts'],
			message: /package\.json.*name|name.*package\.json/,
		},
	])('$title', ({ manifest, files, message }) => {
		const root = packageOf({ manifest, files })

		expect(() => factoryImportOverrides({ packageRoot: root, pending: [] })).toThrow(message)
	})
})
