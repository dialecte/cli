/**
 * The built overrides judged by the real oxlint over a temporary package: exactly the imports that leave the factory
 * are refused; the factory itself, a pending module, builtins and declared packages are admitted.
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { factoryImportOverrides } from './import-boundary.ts'

import { afterEach, describe, expect, it } from 'vitest'

const OXLINT_BIN = join(
	import.meta.dirname,
	'..',
	'..',
	'..',
	'node_modules',
	'oxlint',
	'bin',
	'oxlint',
)
const RESTRICTED_CODE = 'eslint(no-restricted-imports)'
const OXLINT_CASE_TIMEOUT = 60_000

/** Depth 2 (`src/factory/runner/<name>.ts`) fixtures: the import line each holds, and whether the factory refuses it. */
const RUNNER_FIXTURES: Array<{ name: string; source: string; refused: boolean }> = [
	{
		name: 'static',
		source: "import { x } from '../../lib/x.ts'\nexport const v = x",
		refused: true,
	},
	{
		name: 'type',
		source: "import type { X } from '../../lib/x.ts'\nexport type V = X",
		refused: true,
	},
	{ name: 'side-effect', source: "import '../../lib/x.ts'", refused: true },
	{ name: 'export-from', source: "export { x } from '../../lib/x.ts'", refused: true },
	{ name: 'export-star', source: "export * from '../../lib/x.ts'", refused: true },
	{
		name: 'require-assignment',
		source: "import x = require('../../lib/x.ts')\nexport { x }",
		refused: true,
	},
	{
		name: 'dot-slash-up',
		source: "import { x } from './../../lib/x.ts'\nexport const v = x",
		refused: true,
	},
	{
		name: 'name-up',
		source: "import { x } from '../../factory/../lib/x.ts'\nexport const v = x",
		refused: true,
	},
	{
		name: 'inner-dot',
		source: "import { x } from '../../factory/runner/./b.ts'\nexport const v = x",
		refused: true,
	},
	{ name: 'directory', source: "import { x } from '../..'\nexport const v = x", refused: true },
	{
		name: 'directory-factory',
		source: "import { x } from '../../factory/..'\nexport const v = x",
		refused: true,
	},
	{
		name: 'absolute',
		source: "import { x } from '/abs/lib/x.ts'\nexport const v = x",
		refused: true,
	},
	{
		name: 'file-url',
		source: "import { x } from 'file:///abs/x.ts'\nexport const v = x",
		refused: true,
	},
	{
		name: 'backslash',
		source: "import { x } from '..\\\\..\\\\lib\\\\x.ts'\nexport const v = x",
		refused: true,
	},
	{
		name: 'own-name',
		source: "import { x } from '@acme/tool.kit'\nexport const v = x",
		refused: true,
	},
	{
		name: 'own-subpath',
		source: "import { x } from '@acme/tool.kit/lookups'\nexport const v = x",
		refused: true,
	},
	{
		name: 'hash-alias',
		source: "import { x } from '#internal/x'\nexport const v = x",
		refused: true,
	},
	{ name: 'internal', source: "import { x } from './b.ts'\nexport const v = x", refused: false },
	{
		name: 'sibling-folder',
		source: "import { x } from '../top.ts'\nexport const v = x",
		refused: false,
	},
	{
		name: 're-entry',
		source: "import { x } from '../../factory/runner/b.ts'\nexport const v = x",
		refused: false,
	},
	{
		name: 'pending-source',
		source: "import { x } from '../../lib/p.ts'\nexport const v = x",
		refused: false,
	},
	{
		name: 'pending-test',
		source: "import { x } from '../../../test/t.ts'\nexport const v = x",
		refused: false,
	},
	{
		name: 'builtin',
		source: "import { readFileSync } from 'node:fs'\nexport const v = readFileSync",
		refused: false,
	},
	{
		name: 'declared-package',
		source: "import { parse } from 'yaml'\nexport const v = parse",
		refused: false,
	},
	{
		name: 'look-alike',
		source: "import { x } from '@acme/toolxkit'\nexport const v = x",
		refused: false,
	},
	{
		name: 'look-alike-suffix',
		source: "import { x } from '@acme/tool.kit-x'\nexport const v = x",
		refused: false,
	},
	{
		name: 'json',
		source: "import data from './s.json' with { type: 'json' }\nexport const v = data",
		refused: false,
	},
]

const folders: string[] = []

afterEach(() => {
	for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

/** A temporary package named `@acme/tool.kit` holding the given files; returns its root. */
function packageWith(files: Record<string, string>): string {
	const root = mkdtempSync(join(tmpdir(), 'dialecte-boundary-'))
	folders.push(root)
	writeFileSync(join(root, 'package.json'), '{"name":"@acme/tool.kit"}')
	for (const [file, text] of Object.entries(files)) {
		mkdirSync(dirname(join(root, file)), { recursive: true })
		writeFileSync(join(root, file), text)
	}
	return root
}

/** The files oxlint refuses an import of, sorted, from a run in the package with `overrides` as its only config. */
function refusedFilesOf(params: { root: string; overrides: unknown }): string[] {
	writeFileSync(
		join(params.root, '.oxlintrc.json'),
		JSON.stringify({ categories: {}, rules: {}, overrides: params.overrides }),
	)
	const run = spawnSync(
		process.execPath,
		[OXLINT_BIN, '-c', '.oxlintrc.json', '--format', 'json', 'src'],
		{
			cwd: params.root,
			encoding: 'utf8',
			timeout: OXLINT_CASE_TIMEOUT - 5_000,
		},
	)
	const report = JSON.parse(run.stdout) as {
		diagnostics: Array<{ code: string; filename: string }>
	}
	return report.diagnostics
		.filter((diagnostic) => diagnostic.code === RESTRICTED_CODE)
		.map((diagnostic) => diagnostic.filename)
		.sort()
}

describe('the factory import boundary judged by oxlint', () => {
	it(
		'the built overrides over depth 1 and depth 2 files -> exactly the imports that leave the factory are refused',
		() => {
			const files: Record<string, string> = {
				'src/factory/top.ts': "import { x } from '../lib/x.ts'\nexport const v = x",
				'src/factory/top-directory.ts': "import { x } from '..'\nexport const v = x",
				'src/factory/top-internal.ts': "import { x } from './runner/b.ts'\nexport const v = x",
				'src/factory/runner/m.mts': "import { x } from './b.ts'\nexport const v = x",
				'src/factory/runner/m-up.mts': "import { x } from '../../lib/x.ts'\nexport const v = x",
			}
			for (const fixture of RUNNER_FIXTURES) {
				files[`src/factory/runner/${fixture.name}.ts`] = fixture.source
			}
			const root = packageWith(files)
			const overrides = factoryImportOverrides({
				packageRoot: root,
				pending: ['src/lib/p.ts', 'test/t.ts'],
			})

			const refused = refusedFilesOf({ root, overrides })

			expect(refused).toEqual(
				[
					'src/factory/top.ts',
					'src/factory/top-directory.ts',
					'src/factory/runner/m-up.mts',
					...RUNNER_FIXTURES.filter((fixture) => fixture.refused).map(
						(fixture) => `src/factory/runner/${fixture.name}.ts`,
					),
				].sort(),
			)
		},
		OXLINT_CASE_TIMEOUT,
	)

	it(
		'dot-ending segments and percent escapes before a parent step -> refused, like the plain parent step, while a dotted name stays admitted',
		() => {
			const root = packageWith({
				'src/factory/runner/dot-ending.ts':
					"import { x } from '../../factory/a./../../lib/x.ts'\nexport const v = x",
				'src/factory/runner/triple-dot.ts':
					"import { x } from '../../factory/.../../../lib/x.ts'\nexport const v = x",
				'src/factory/runner/percent-lower.ts':
					"import { x } from '../../factory/%2e%2e/lib/x.ts'\nexport const v = x",
				'src/factory/runner/percent-upper.ts':
					"import { x } from '../../factory/%2E%2E/lib/x.ts'\nexport const v = x",
				'src/factory/runner/dotted-name.ts':
					"import { x } from '../../factory/a./b.ts'\nexport const v = x",
				'src/factory/runner/dots-name.ts':
					"import { x } from '../../factory/.../x.ts'\nexport const v = x",
			})
			const overrides = factoryImportOverrides({ packageRoot: root, pending: [] })

			const refused = refusedFilesOf({ root, overrides })

			expect(refused).toEqual([
				'src/factory/runner/dot-ending.ts',
				'src/factory/runner/percent-lower.ts',
				'src/factory/runner/percent-upper.ts',
				'src/factory/runner/triple-dot.ts',
			])
		},
		OXLINT_CASE_TIMEOUT,
	)

	it(
		'an empty segment before a parent step and a query or hash mark on a parent step -> refused, while a plain re-entry stays admitted',
		() => {
			const root = packageWith({
				'src/factory/runner/empty-after-name.ts':
					"import { x } from '../../factory//../lib/x.ts'\nexport const v = x",
				'src/factory/runner/empty-after-parent.ts':
					"import { x } from '..//../lib/x.ts'\nexport const v = x",
				'src/factory/runner/query-mark.ts':
					"import { x } from '../../factory/..?x/lib/x.ts'\nexport const v = x",
				'src/factory/runner/hash-mark.ts':
					"import { x } from '../../factory/..#x/lib/x.ts'\nexport const v = x",
				'src/factory/runner/plain-re-entry.ts':
					"import { x } from '../../factory/runner/b.ts'\nexport const v = x",
			})
			const overrides = factoryImportOverrides({ packageRoot: root, pending: [] })

			const refused = refusedFilesOf({ root, overrides })

			expect(refused).toEqual([
				'src/factory/runner/empty-after-name.ts',
				'src/factory/runner/empty-after-parent.ts',
				'src/factory/runner/hash-mark.ts',
				'src/factory/runner/query-mark.ts',
			])
		},
		OXLINT_CASE_TIMEOUT,
	)

	it(
		'a control character (U+007F) outside the allow-list or a scheme other than node: -> refused, while node builtins and packages stay admitted',
		() => {
			const root = packageWith({
				'src/factory/runner/tab-in-segment.ts':
					"import { x } from './\\t../lib/x.ts'\nexport const v = x",
				'src/factory/runner/newline-in-segment.ts':
					"import { x } from './..\\n/lib/x.ts'\nexport const v = x",
				'src/factory/runner/space-in-segment.ts':
					"import { x } from '../../factory/a b/x.ts'\nexport const v = x",
				'src/factory/runner/control-char.ts':
					"import { x } from '../../factory/\\u007f/x.ts'\nexport const v = x",
				'src/factory/runner/unicode-dot-leader.ts':
					"import { x } from '../../factory/\\u2024\\u2024/lib/x.ts'\nexport const v = x",
				'src/factory/runner/upper-case-file-scheme.ts':
					"import { x } from 'FILE:/abs/lib/x.ts'\nexport const v = x",
				'src/factory/runner/data-scheme.ts':
					"import { x } from 'data:text/javascript,export const x = 1'\nexport const v = x",
				'src/factory/runner/http-scheme.ts':
					"import { x } from 'http://example.com/x.js'\nexport const v = x",
				'src/factory/runner/builtin.ts':
					"import { readFileSync } from 'node:fs'\nexport const v = readFileSync",
				'src/factory/runner/builtin-subpath.ts':
					"import { readFile } from 'node:fs/promises'\nexport const v = readFile",
				'src/factory/runner/declared-package.ts':
					"import { parse } from 'yaml'\nexport const v = parse",
			})
			const overrides = factoryImportOverrides({ packageRoot: root, pending: [] })

			const refused = refusedFilesOf({ root, overrides })

			expect(refused).toEqual([
				'src/factory/runner/control-char.ts',
				'src/factory/runner/data-scheme.ts',
				'src/factory/runner/http-scheme.ts',
				'src/factory/runner/newline-in-segment.ts',
				'src/factory/runner/space-in-segment.ts',
				'src/factory/runner/tab-in-segment.ts',
				'src/factory/runner/unicode-dot-leader.ts',
				'src/factory/runner/upper-case-file-scheme.ts',
			])
		},
		OXLINT_CASE_TIMEOUT,
	)
})
