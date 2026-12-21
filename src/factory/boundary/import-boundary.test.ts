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
const NEVER_SHAPES = String.raw`^/|^file:|\\|%|//|[?#]|^\./\.\./|/\./|(^|/)([^./][^/]*|\.[^./][^/]*|\.\.[^/]+)/\.\.(/|$)|(^|/)\.\.?$`
const MESSAGE =
	'src/factory imports only src/factory, Node builtins and declared packages, by a normalized relative path: move the module under src/factory, or give the factory its own'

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

	it('a pending module in the source folder and one in the test folder -> each depth refuses the segment-based parent steps, empty segments, escapes and query marks first, then every parent import except the factory and both modules', () => {
		const root = packageOf({
			manifest: '{"name":"@acme/tool.kit"}',
			files: ['src/factory/runner/a.ts'],
		})

		const overrides = factoryImportOverrides({
			packageRoot: root,
			pending: ['src/lib/a.ts', 'test/b.ts'],
		})

		expect(overrides).toEqual([
			{
				files: [`src/factory/*/*.${EXTENSIONS}`],
				rules: {
					'no-restricted-imports': [
						'error',
						{
							patterns: [
								{ regex: `${NEVER_SHAPES}|^@acme/tool\\.kit(/|$)`, message: MESSAGE },
								{
									group: [
										'../../**',
										'!../../factory/**',
										'!../../lib/a.ts',
										'!../../../test/b.ts',
									],
									message: MESSAGE,
								},
							],
						},
					],
				},
			},
		])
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
