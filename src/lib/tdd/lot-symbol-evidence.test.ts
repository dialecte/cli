import { evidenceOfCase, textOf } from '../../../test/lot-symbol-evidence-fixtures.ts'
import { lackingReadNamesOf } from './additive-change.ts'
import { targetsOf } from './lot-symbol-evidence.ts'

import { describe, expect, it } from 'vitest'

import type { EvidenceCase } from '../../../test/lot-symbol-evidence-fixtures.types.ts'
import type { TestCodePath } from './test-code-presence.types.ts'

const TEST = 'src/a.test.ts'
const MOD = 'src/mod.ts'
const NEW = 'src/new.ts'
const VITEST = "import { it } from 'vitest'"
const OLD_ONLY = textOf('export const OLD = 1')
const OLD_AND_NEW = textOf('export const OLD = 1', 'export const NEW = 2')

describe('lotSymbolEvidenceOf', () => {
	const CASES: Record<string, EvidenceCase> = {
		'R1: imports an added module → the names read, entirelyNew': {
			files: { [TEST]: textOf("import { B, A } from './new.ts'", VITEST) },
			targets: [NEW],
			lot: { [NEW]: textOf('export const A = 1', 'export const B = 2') },
			expected: [{ file: TEST, target: NEW, names: ['A', 'B'], entirelyNew: true }],
		},
		'R2: a new name of a modified module → that name only': {
			files: { [TEST]: textOf("import { OLD, NEW } from './mod.ts'", VITEST) },
			targets: [MOD],
			base: { [MOD]: OLD_ONLY },
			lot: { [MOD]: OLD_AND_NEW },
			expected: [{ file: TEST, target: MOD, names: ['NEW'], entirelyNew: false }],
		},
		'R3: an old name of a modified module → none': {
			files: { [TEST]: textOf("import { OLD } from './mod.ts'", VITEST) },
			targets: [MOD],
			base: { [MOD]: OLD_ONLY },
			lot: { [MOD]: OLD_AND_NEW },
			expected: undefined,
		},
		'R4: a helper (dependency) reads the new name → the helper is the file': {
			files: {
				[TEST]: textOf("import { build } from './helper.ts'", VITEST),
				'src/helper.ts': textOf("import { NEW } from './mod.ts'", 'export const build = () => NEW'),
			},
			targets: [MOD],
			base: { [MOD]: OLD_ONLY },
			lot: { [MOD]: OLD_AND_NEW },
			expected: [{ file: 'src/helper.ts', target: MOD, names: ['NEW'], entirelyNew: false }],
		},
		'R5a: a namespace member new → that name': {
			files: {
				[TEST]: textOf("import * as M from './mod.ts'", VITEST, 'const a = [M.NEW, M.OLD, M.NEW]'),
			},
			targets: [MOD],
			base: { [MOD]: OLD_ONLY },
			lot: { [MOD]: OLD_AND_NEW },
			expected: [{ file: TEST, target: MOD, names: ['NEW'], entirelyNew: false }],
		},
		'R5b: a namespace passed on whole, the lot adding a name → *': {
			files: { [TEST]: textOf("import * as M from './mod.ts'", VITEST, 'expect(M).toEqual({})') },
			targets: [MOD],
			base: { [MOD]: OLD_ONLY },
			lot: { [MOD]: OLD_AND_NEW },
			expected: [{ file: TEST, target: MOD, names: ['*'], entirelyNew: false }],
		},
		'R6: a type-only import of a new name → none': {
			files: { [TEST]: textOf("import type { NEW } from './mod.ts'", VITEST) },
			targets: [MOD],
			base: { [MOD]: OLD_ONLY },
			lot: { [MOD]: OLD_AND_NEW },
			expected: undefined,
		},
		'R8: a name the base text already exports through a list → none': {
			files: { [TEST]: textOf("import { OLD } from './mod.ts'", VITEST) },
			targets: [MOD],
			base: { [MOD]: textOf('const OLD = 1', 'export { OLD }') },
			lot: { [MOD]: textOf('const OLD = 1', 'export { OLD }', 'export const NEW = 2') },
			expected: undefined,
		},
		'R9: several files and targets → sorted by file, then target': {
			files: {
				'src/z.test.ts': textOf("import { A } from './new.ts'", VITEST),
				'src/b.helper.ts': textOf("import { A } from './new.ts'", "import { NEW } from './mod.ts'"),
			},
			targets: [NEW, MOD],
			base: { [MOD]: OLD_ONLY },
			lot: { [NEW]: textOf('export const A = 1'), [MOD]: OLD_AND_NEW },
			expected: [
				{ file: 'src/b.helper.ts', target: MOD, names: ['NEW'], entirelyNew: false },
				{ file: 'src/b.helper.ts', target: NEW, names: ['A'], entirelyNew: true },
				{ file: 'src/z.test.ts', target: NEW, names: ['A'], entirelyNew: true },
			],
		},
		'R10: an alias specifier resolved through the resolver → the target': {
			files: { [TEST]: textOf("import { A } from '@lib/new'", VITEST) },
			targets: [NEW],
			aliases: { '@lib/new': NEW },
			lot: { [NEW]: textOf('export const A = 1') },
			expected: [{ file: TEST, target: NEW, names: ['A'], entirelyNew: true }],
		},
		'R11: a side-effect import of an added module → *': {
			files: { [TEST]: textOf("import './new.ts'", VITEST) },
			targets: [NEW],
			lot: { [NEW]: textOf('export const A = 1') },
			expected: [{ file: TEST, target: NEW, names: ['*'], entirelyNew: true }],
		},
		'R11b: a side-effect import of a modified module gaining an export → none': {
			files: { [TEST]: textOf("import './mod.ts'", VITEST) },
			targets: [MOD],
			base: { [MOD]: OLD_ONLY },
			lot: { [MOD]: OLD_AND_NEW },
			expected: undefined,
		},
		'R12: an overlaid constants file reachable from the test file imports an added module → that file':
			{
				files: { [TEST]: textOf("import { LIMIT } from './limits.constants.ts'", VITEST) },
				overlaid: {
					'src/limits.constants.ts': textOf(
						"import { A } from './new.ts'",
						'export const LIMIT = A',
					),
				},
				targets: [NEW],
				lot: { [NEW]: textOf('export const A = 1') },
				expected: [
					{ file: 'src/limits.constants.ts', target: NEW, names: ['A'], entirelyNew: true },
				],
			},
		'R12b: an overlaid file no file of the test reaches → not read': {
			files: { [TEST]: textOf(VITEST) },
			overlaid: {
				'src/orphan.constants.ts': textOf("import { A } from './new.ts'", 'export const X = A'),
			},
			targets: [NEW],
			lot: { [NEW]: textOf('export const A = 1') },
			expected: undefined,
		},
		'R12c: an overlaid file reached through a dependency of the test file → that file': {
			files: {
				[TEST]: textOf("import { build } from './helper.ts'", VITEST),
				'src/helper.ts': textOf(
					"import { LIMIT } from './limits.constants.ts'",
					'export const build = () => LIMIT',
				),
			},
			overlaid: {
				'src/limits.constants.ts': textOf("import { A } from './new.ts'", 'export const LIMIT = A'),
			},
			targets: [NEW],
			lot: { [NEW]: textOf('export const A = 1') },
			expected: [{ file: 'src/limits.constants.ts', target: NEW, names: ['A'], entirelyNew: true }],
		},
		'R13: a production file renamed to a new path, read there → entirelyNew': {
			files: { [TEST]: textOf("import { OLD } from './renamed.ts'", VITEST) },
			targets: ['src/renamed.ts'],
			lot: { 'src/renamed.ts': OLD_ONLY },
			expected: [{ file: TEST, target: 'src/renamed.ts', names: ['OLD'], entirelyNew: true }],
		},
		'R14: a fixture dependency is not parsed → none': {
			files: {
				[TEST]: textOf("import data from './data.json'", VITEST),
				'src/data.json': textOf("import { NEW } from './mod.ts'"),
			},
			targets: [MOD],
			base: { [MOD]: OLD_ONLY },
			lot: { [MOD]: OLD_AND_NEW },
			expected: undefined,
		},
		'R15: a base export star → none': {
			files: { [TEST]: textOf("import { NEW } from './mod.ts'", VITEST) },
			targets: [MOD],
			base: { [MOD]: textOf("export * from './other.ts'") },
			lot: { [MOD]: textOf("export * from './other.ts'", 'export const NEW = 2') },
			expected: undefined,
		},
	}

	it.each(Object.entries(CASES))('%s', (_name, fixture) => {
		expect(evidenceOfCase(fixture)).toEqual(fixture.expected)
	})
})

describe('targetsOf', () => {
	const ADDED: TestCodePath = { state: 'added' }
	const MODIFIED: TestCodePath = { state: 'modified' }
	function isProduction(path: string): boolean {
		return !path.endsWith('.test.ts')
	}

	const CASES: Record<
		string,
		{
			paths: [string, TestCodePath][]
			overlay?: { overlaid?: string[]; declined?: string[] }
			expected: string[]
		}
	> = {
		'added and modified paths are targets': {
			paths: [
				['src/a.ts', ADDED],
				['src/b.ts', MODIFIED],
			],
			expected: ['src/a.ts', 'src/b.ts'],
		},
		'a renamed path is a target at its new path, not its old one': {
			paths: [['src/new-name.ts', { state: 'renamed', from: 'src/old-name.ts' }]],
			expected: ['src/new-name.ts'],
		},
		'a deleted path is dropped': {
			paths: [
				['src/a.ts', ADDED],
				['src/gone.ts', { state: 'deleted', atBase: true }],
			],
			expected: ['src/a.ts'],
		},
		'an overlaid path is dropped': {
			paths: [
				['src/a.ts', ADDED],
				['src/b.constants.ts', ADDED],
			],
			overlay: { overlaid: ['src/b.constants.ts'] },
			expected: ['src/a.ts'],
		},
		'a declined path is a target': {
			paths: [
				['src/a.ts', MODIFIED],
				['src/b.constants.ts', MODIFIED],
			],
			overlay: { declined: ['src/b.constants.ts'] },
			expected: ['src/a.ts', 'src/b.constants.ts'],
		},
		'a non-production path is dropped': {
			paths: [
				['src/a.ts', ADDED],
				['src/a.test.ts', ADDED],
			],
			expected: ['src/a.ts'],
		},
	}

	it.each(Object.entries(CASES))('%s', (_name, { paths, overlay = {}, expected }) => {
		expect(targetsOf({ paths: new Map(paths), isProduction, overlay })).toEqual(expected)
	})
})

describe('lackingReadNamesOf', () => {
	it('R7: a target the base lacks lacks every name read, without throwing', () => {
		const lacking = lackingReadNamesOf({
			file: TEST,
			text: textOf("import { A, B } from './new.ts'", VITEST),
			targets: [NEW],
			baseTextOf: () => undefined,
			lotTextOf: () => textOf('export const A = 1', 'export const B = 2'),
		})
		expect(lacking).toEqual(new Map([[NEW, ['A', 'B']]]))
	})
})
