/**
 * The check and the writer of the schema type modules, over a scratch `src/` tree in a temporary folder (T-6), the
 * script that runs them, and the repository itself (T-7). Most scratch tests hand a formatter that leaves the text
 * as written, so a fresh module there is the generator's own text; the marker cases hand one that changes the files.
 *
 * A fault line is `<root-relative path>: <reason>`; the faults are ordered by path (code-unit order), then by line.
 * The check reports every fault. The writer's `faults` hold only what blocks writing (a schema, a name, a stray file,
 * the formatter); a missing, stale or orphan module is what it fixes, not a fault.
 */
import { spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'

import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { SHIPPED_SCHEMA_CLASH } from './release.constants.ts'
import { defaultSchemaFormatOf, schemaCheckOf, writeSchemaTypes } from './schema-check.ts'

import { describe, expect, it } from 'vitest'

import type {
	SchemaCheckFaultKind,
	SchemaFormat,
	SchemaFormatResult,
} from './schema-check.types.ts'

type FaultView = { kind: SchemaCheckFaultKind; path: string }
type CheckView = { faults: FaultView[]; lines: string[] }
type WriteView = CheckView & { written: string[]; deleted: string[] }
type Thrown = { thrown: string }
type WriteRefusal = {
	name: string
	files: Record<string, string>
	faults: FaultView[]
	lines: string[]
}

const PACKAGE_ROOT = resolve(import.meta.dirname, '..', '..', '..')
const MAIN = join(import.meta.dirname, 'schema-types-main.ts')

const GENERATED = 'src/factory/json-schema/generated'
const ALPHA_PATH = `${GENERATED}/alpha.schema.generated.ts`
const BETA_PATH = `${GENERATED}/beta.schema.generated.ts`
const GONE_PATH = `${GENERATED}/gone.schema.generated.ts`
const NOTES_PATH = `${GENERATED}/notes.txt`
const ALPHA_SCHEMA_PATH = 'src/commands/alpha.schema.json'
const BETA_SCHEMA_PATH = 'src/lib/beta.schema.json'
const MARK = '// formatted\n'
const OXFMT_CONFIG = repositoryOxfmtConfig()

/** The repository's own `.oxfmtrc.json`, read now, without its `$schema` (a path into the repository). */
function repositoryOxfmtConfig(): string {
	const { $schema, ...config } = JSON.parse(
		readFileSync(join(PACKAGE_ROOT, '.oxfmtrc.json'), 'utf8'),
	) as Record<string, unknown>
	void $schema
	return JSON.stringify(config)
}

/** A formatter that succeeds and leaves every file as written. */
function keepsText(): SchemaFormatResult {
	return { ok: true }
}
function failsToFormat(): SchemaFormatResult {
	return { ok: false, reason: 'failed' }
}
function formatterNotFound(): SchemaFormatResult {
	return { ok: false, reason: 'not-found' }
}

/** A formatter that appends a marker line to each file; it fails when a file is not an absolute path of a file. */
function markingFormat(params: Parameters<SchemaFormat>[0]): SchemaFormatResult {
	for (const file of params.files) {
		if (!isAbsolute(file) || !existsSync(file)) return { ok: false, reason: 'failed' }
		appendFileSync(file, MARK)
	}
	return { ok: true }
}

const ALPHA_SCHEMA = JSON.stringify({
	$id: 'alpha.schema.json',
	type: 'object',
	additionalProperties: false,
	required: ['a'],
	properties: { a: { type: 'string' } },
})
const BETA_SCHEMA = JSON.stringify({
	$id: 'beta.schema.json',
	type: 'object',
	additionalProperties: false,
	required: ['b'],
	properties: { b: { type: 'number' } },
})
const ALPHA_MODULE = [
	'// Generated from alpha.schema.json by npm run schema:generate. Do not edit.',
	'',
	'export type Alpha = {',
	'\ta: string',
	'}',
	'',
].join('\n')
const BETA_MODULE = [
	'// Generated from beta.schema.json by npm run schema:generate. Do not edit.',
	'',
	'export type Beta = {',
	'\tb: number',
	'}',
	'',
].join('\n')

/** The two schemas under `src/`, each with its fresh module. */
const FRESH_TREE: Record<string, string> = {
	[ALPHA_SCHEMA_PATH]: ALPHA_SCHEMA,
	[BETA_SCHEMA_PATH]: BETA_SCHEMA,
	[ALPHA_PATH]: ALPHA_MODULE,
	[BETA_PATH]: BETA_MODULE,
}

/** The same tree for a formatter that appends the marker. */
const MARKED_TREE: Record<string, string> = {
	...FRESH_TREE,
	[ALPHA_PATH]: `${ALPHA_MODULE}${MARK}`,
	[BETA_PATH]: `${BETA_MODULE}${MARK}`,
}

/** The schemas alone: every module is missing. */
const SCHEMAS_ONLY: Record<string, string> = {
	[ALPHA_SCHEMA_PATH]: ALPHA_SCHEMA,
	[BETA_SCHEMA_PATH]: BETA_SCHEMA,
}

/** A stale, a missing and an orphan module at once. */
const MIXED_TREE: Record<string, string> = {
	...SCHEMAS_ONLY,
	[ALPHA_PATH]: `${ALPHA_MODULE}x`,
	[GONE_PATH]: ALPHA_MODULE,
}

/** A scratch package folder holding `files`. */
function scratchOf(files: Record<string, string>): string {
	const root = temporaryFolder('schema-check-')
	writeFiles({ root, files })
	return root
}

/** Every file under `root` with its text, keyed by relative path (a folder is not an entry). */
function treeOf(root: string): Record<string, string> {
	return Object.fromEntries(
		readdirSync(root, { recursive: true, encoding: 'utf8' })
			.filter(function isFile(path) {
				return statSync(join(root, path)).isFile()
			})
			.sort()
			.map(function entryOf(path): [string, string] {
				return [path, readFileSync(join(root, path), 'utf8')]
			}),
	)
}

/** What the check says of `root`, or what it threw (so a stub fails inside the assertion). */
function checkOf(params: { root: string; format?: SchemaFormat }): CheckView | Thrown {
	try {
		const { faults, lines } = schemaCheckOf({
			root: params.root,
			format: params.format ?? keepsText,
		})
		return { faults: faults.map(faultViewOf), lines }
	} catch (error) {
		return { thrown: String(error) }
	}
}

/** What the writer says of `root`, or what it threw. */
function writeOf(params: { root: string; format?: SchemaFormat }): WriteView | Thrown {
	try {
		const { faults, lines, written, deleted } = writeSchemaTypes({
			root: params.root,
			format: params.format ?? keepsText,
		})
		return { faults: faults.map(faultViewOf), lines, written, deleted }
	} catch (error) {
		return { thrown: String(error) }
	}
}

function faultViewOf(fault: { kind: SchemaCheckFaultKind; path: string }): FaultView {
	return { kind: fault.kind, path: fault.path }
}

describe('schemaCheckOf over a scratch tree (matrix 17-19, 14a, 15)', () => {
	it('every schema with a fresh module -> no fault, no line, nothing written', () => {
		const root = scratchOf(FRESH_TREE)

		expect(checkOf({ root })).toEqual({ faults: [], lines: [] })
		expect(treeOf(root)).toEqual(FRESH_TREE)
	})

	it('a schema with no module -> one missing line naming the module, nothing written', () => {
		const files = { ...FRESH_TREE }
		delete files[BETA_PATH]
		const root = scratchOf(files)

		expect(checkOf({ root })).toEqual({
			faults: [{ kind: 'missing', path: BETA_PATH }],
			lines: [`${BETA_PATH}: missing generated module`],
		})
		expect(treeOf(root)).toEqual(files)
	})

	it('no generated folder at all -> one missing line per schema, nothing written', () => {
		const root = scratchOf(SCHEMAS_ONLY)

		expect(checkOf({ root })).toEqual({
			faults: [
				{ kind: 'missing', path: ALPHA_PATH },
				{ kind: 'missing', path: BETA_PATH },
			],
			lines: [`${ALPHA_PATH}: missing generated module`, `${BETA_PATH}: missing generated module`],
		})
		expect(treeOf(root)).toEqual(SCHEMAS_ONLY)
	})

	it('a module stale by one byte -> one stale line naming the module, nothing written', () => {
		const files = { ...FRESH_TREE, [ALPHA_PATH]: `${ALPHA_MODULE}x` }
		const root = scratchOf(files)

		expect(checkOf({ root })).toEqual({
			faults: [{ kind: 'stale', path: ALPHA_PATH }],
			lines: [`${ALPHA_PATH}: stale`],
		})
		expect(treeOf(root)).toEqual(files)
	})

	it('a module whose schema is gone -> one orphan line naming the module, nothing written', () => {
		const files = { ...FRESH_TREE, [GONE_PATH]: ALPHA_MODULE }
		const root = scratchOf(files)

		expect(checkOf({ root })).toEqual({
			faults: [{ kind: 'orphan', path: GONE_PATH }],
			lines: [`${GONE_PATH}: orphaned generated module`],
		})
		expect(treeOf(root)).toEqual(files)
	})

	it('a file in the generated folder that is not a generated module -> one stray line, nothing written', () => {
		const files = { ...FRESH_TREE, [NOTES_PATH]: 'kept by hand' }
		const root = scratchOf(files)

		expect(checkOf({ root })).toEqual({
			faults: [{ kind: 'stray', path: NOTES_PATH }],
			lines: [`${NOTES_PATH}: not a generated module`],
		})
		expect(treeOf(root)).toEqual(files)
	})

	it('a schema that is not JSON -> one not-json line naming the file, nothing written', () => {
		const files = { ...FRESH_TREE, [BETA_SCHEMA_PATH]: '{ "type": ' }
		const root = scratchOf(files)

		expect(checkOf({ root })).toEqual({
			faults: [{ kind: 'not-json', path: BETA_SCHEMA_PATH }],
			lines: [`${BETA_SCHEMA_PATH}: not JSON`],
		})
		expect(treeOf(root)).toEqual(files)
	})

	it('a schema that cannot be read (a folder named broken.schema.json) -> one unreadable line, nothing written', () => {
		const root = scratchOf(FRESH_TREE)
		mkdirSync(join(root, 'src/lib/broken.schema.json'))
		const before = treeOf(root)

		expect(checkOf({ root })).toEqual({
			faults: [{ kind: 'unreadable', path: 'src/lib/broken.schema.json' }],
			lines: ['src/lib/broken.schema.json: unreadable'],
		})
		expect(treeOf(root)).toEqual(before)
	})

	it('two schemas with one basename -> one clash line, the shipped-schema clash text with both paths', () => {
		const files = { ...FRESH_TREE, 'src/other/alpha.schema.json': ALPHA_SCHEMA }
		const root = scratchOf(files)

		expect(checkOf({ root })).toEqual({
			faults: [{ kind: 'clash', path: ALPHA_SCHEMA_PATH }],
			lines: [
				SHIPPED_SCHEMA_CLASH.replace('{first}', ALPHA_SCHEMA_PATH).replace(
					'{second}',
					'src/other/alpha.schema.json',
				),
			],
		})
		expect(treeOf(root)).toEqual(files)
	})

	it('a schema whose $id is not its basename -> one id line naming the file (matrix 14a), nothing written', () => {
		const files = {
			...FRESH_TREE,
			[BETA_SCHEMA_PATH]: BETA_SCHEMA.replace('"beta.schema.json"', '"other.schema.json"'),
		}
		const root = scratchOf(files)

		expect(checkOf({ root })).toEqual({
			faults: [{ kind: 'id', path: BETA_SCHEMA_PATH }],
			lines: [`${BETA_SCHEMA_PATH}: $id is not the basename`],
		})
		expect(treeOf(root)).toEqual(files)
	})

	it('a schema outside the supported subset -> one schema line with the pointer and the cause, nothing written', () => {
		const files = {
			...FRESH_TREE,
			[BETA_SCHEMA_PATH]: JSON.stringify({
				$id: 'beta.schema.json',
				type: 'object',
				properties: { b: { type: 'string', format: 'date' } },
			}),
		}
		const root = scratchOf(files)

		expect(checkOf({ root })).toEqual({
			faults: [{ kind: 'schema', path: BETA_SCHEMA_PATH }],
			lines: [`${BETA_SCHEMA_PATH}: /properties/b/format: unsupported keyword format`],
		})
		expect(treeOf(root)).toEqual(files)
	})

	it('two defs that name one generated type -> one name-clash line carrying the generator message, nothing written', () => {
		const files = {
			...FRESH_TREE,
			[BETA_SCHEMA_PATH]: JSON.stringify({
				$id: 'beta.schema.json',
				type: 'string',
				$defs: { 'lane-item': { type: 'string' }, laneItem: { type: 'string' } },
			}),
		}
		const root = scratchOf(files)

		expect(checkOf({ root })).toEqual({
			faults: [{ kind: 'name-clash', path: BETA_SCHEMA_PATH }],
			lines: [`${BETA_SCHEMA_PATH}: BetaLaneItem names both def "lane-item" and def "laneItem"`],
		})
		expect(treeOf(root)).toEqual(files)
	})

	it('a stale module and a schema with a wrong $id in two files -> both faults, ordered by path, nothing written', () => {
		const files = {
			...FRESH_TREE,
			[ALPHA_PATH]: `${ALPHA_MODULE}x`,
			[BETA_SCHEMA_PATH]: BETA_SCHEMA.replace('"beta.schema.json"', '"other.schema.json"'),
		}
		const root = scratchOf(files)

		expect(checkOf({ root })).toEqual({
			faults: [
				{ kind: 'stale', path: ALPHA_PATH },
				{ kind: 'id', path: BETA_SCHEMA_PATH },
			],
			lines: [`${ALPHA_PATH}: stale`, `${BETA_SCHEMA_PATH}: $id is not the basename`],
		})
		expect(treeOf(root)).toEqual(files)
	})
})

describe('schemaCheckOf with a formatter that changes the files (matrix 21b)', () => {
	it('modules carrying the formatter marker -> fresh, nothing written', () => {
		const root = scratchOf(MARKED_TREE)

		expect(checkOf({ root, format: markingFormat })).toEqual({ faults: [], lines: [] })
		expect(treeOf(root)).toEqual(MARKED_TREE)
	})

	it('modules without the marker -> stale, nothing written', () => {
		const root = scratchOf(FRESH_TREE)

		expect(checkOf({ root, format: markingFormat })).toEqual({
			faults: [
				{ kind: 'stale', path: ALPHA_PATH },
				{ kind: 'stale', path: BETA_PATH },
			],
			lines: [`${ALPHA_PATH}: stale`, `${BETA_PATH}: stale`],
		})
		expect(treeOf(root)).toEqual(FRESH_TREE)
	})
})

describe('schemaCheckOf with a formatter that is not usable (matrix 21b)', () => {
	it.each<{ name: string; format: SchemaFormat; line: string }>([
		{
			name: 'reports a failure',
			format: failsToFormat,
			line: `${GENERATED}: formatter failed`,
		},
		{ name: 'is not found', format: formatterNotFound, line: `${GENERATED}: formatter not found` },
	])('the formatter $name -> one formatter fault, nothing written', ({ format, line }) => {
		const root = scratchOf(FRESH_TREE)

		expect(checkOf({ root, format })).toEqual({
			faults: [{ kind: 'formatter', path: GENERATED }],
			lines: [line],
		})
		expect(treeOf(root)).toEqual(FRESH_TREE)
	})
})

describe('writeSchemaTypes over a scratch tree (matrix 20a, 20b, 21b)', () => {
	it('a missing, a stale and an orphan module -> writes the first two, deletes the orphan, then the check passes', () => {
		const root = scratchOf(MIXED_TREE)

		expect(writeOf({ root })).toEqual({
			faults: [],
			lines: [],
			written: [ALPHA_PATH, BETA_PATH],
			deleted: [GONE_PATH],
		})
		expect(treeOf(root)).toEqual(FRESH_TREE)
		expect(checkOf({ root })).toEqual({ faults: [], lines: [] })
	})

	it('a fresh tree -> writes and deletes nothing', () => {
		const root = scratchOf(FRESH_TREE)

		expect(writeOf({ root })).toEqual({ faults: [], lines: [], written: [], deleted: [] })
		expect(treeOf(root)).toEqual(FRESH_TREE)
	})

	it('no generated folder -> makes it and writes every module', () => {
		const root = scratchOf(SCHEMAS_ONLY)

		expect(writeOf({ root })).toEqual({
			faults: [],
			lines: [],
			written: [ALPHA_PATH, BETA_PATH],
			deleted: [],
		})
		expect(treeOf(root)).toEqual(FRESH_TREE)
	})

	it('a file outside the generated folder -> left as it was', () => {
		const root = scratchOf({ ...MIXED_TREE, 'src/lib/unrelated.txt': 'x' })

		expect(writeOf({ root })).toEqual({
			faults: [],
			lines: [],
			written: [ALPHA_PATH, BETA_PATH],
			deleted: [GONE_PATH],
		})
		expect(treeOf(root)).toEqual({ ...FRESH_TREE, 'src/lib/unrelated.txt': 'x' })
	})

	it('a formatter that appends a marker -> writes the formatted text, and the check with it passes', () => {
		const root = scratchOf(MIXED_TREE)

		expect(writeOf({ root, format: markingFormat })).toEqual({
			faults: [],
			lines: [],
			written: [ALPHA_PATH, BETA_PATH],
			deleted: [GONE_PATH],
		})
		expect(treeOf(root)).toEqual(MARKED_TREE)
		expect(checkOf({ root, format: markingFormat })).toEqual({ faults: [], lines: [] })
	})

	it.each<WriteRefusal>([
		{
			name: 'a schema fault',
			files: {
				[BETA_SCHEMA_PATH]: JSON.stringify({
					$id: 'beta.schema.json',
					properties: { b: { format: 'date' } },
				}),
			},
			faults: [{ kind: 'schema', path: BETA_SCHEMA_PATH }],
			lines: [`${BETA_SCHEMA_PATH}: /properties/b/format: unsupported keyword format`],
		},
		{
			name: 'a schema that is not JSON',
			files: { [BETA_SCHEMA_PATH]: '{ nope' },
			faults: [{ kind: 'not-json', path: BETA_SCHEMA_PATH }],
			lines: [`${BETA_SCHEMA_PATH}: not JSON`],
		},
		{
			name: 'a stray file in the generated folder',
			files: { [NOTES_PATH]: 'kept by hand' },
			faults: [{ kind: 'stray', path: NOTES_PATH }],
			lines: [`${NOTES_PATH}: not a generated module`],
		},
		{
			name: 'a schema whose $id is not its basename',
			files: { [BETA_SCHEMA_PATH]: BETA_SCHEMA.replace('"beta.schema.json"', '"x.schema.json"') },
			faults: [{ kind: 'id', path: BETA_SCHEMA_PATH }],
			lines: [`${BETA_SCHEMA_PATH}: $id is not the basename`],
		},
		{
			name: 'two schemas with one basename',
			files: { 'src/other/alpha.schema.json': ALPHA_SCHEMA },
			faults: [{ kind: 'clash', path: ALPHA_SCHEMA_PATH }],
			lines: [
				SHIPPED_SCHEMA_CLASH.replace('{first}', ALPHA_SCHEMA_PATH).replace(
					'{second}',
					'src/other/alpha.schema.json',
				),
			],
		},
		{
			name: 'two defs that name one generated type',
			files: {
				[BETA_SCHEMA_PATH]: JSON.stringify({
					$id: 'beta.schema.json',
					type: 'string',
					$defs: { 'lane-item': { type: 'string' }, laneItem: { type: 'string' } },
				}),
			},
			faults: [{ kind: 'name-clash', path: BETA_SCHEMA_PATH }],
			lines: [`${BETA_SCHEMA_PATH}: BetaLaneItem names both def "lane-item" and def "laneItem"`],
		},
	])(
		'$name beside a missing, a stale and an orphan module -> writes and deletes nothing',
		(testCase) => {
			const files = { ...MIXED_TREE, ...testCase.files }
			const root = scratchOf(files)

			expect(writeOf({ root })).toEqual({
				faults: testCase.faults,
				lines: testCase.lines,
				written: [],
				deleted: [],
			})
			expect(treeOf(root)).toEqual(files)
		},
	)

	it('a schema that cannot be read (a folder named broken.schema.json) beside a stale and an orphan module -> writes and deletes nothing', () => {
		const files = {
			[ALPHA_SCHEMA_PATH]: ALPHA_SCHEMA,
			[ALPHA_PATH]: `${ALPHA_MODULE}x`,
			[GONE_PATH]: ALPHA_MODULE,
		}
		const root = scratchOf(files)
		mkdirSync(join(root, 'src/lib/broken.schema.json'), { recursive: true })
		const before = treeOf(root)

		expect(writeOf({ root })).toEqual({
			faults: [{ kind: 'unreadable', path: 'src/lib/broken.schema.json' }],
			lines: ['src/lib/broken.schema.json: unreadable'],
			written: [],
			deleted: [],
		})
		expect(treeOf(root)).toEqual(before)
	})

	it.each<{ name: string; format: SchemaFormat; line: string }>([
		{
			name: 'reports a failure',
			format: failsToFormat,
			line: `${GENERATED}: formatter failed`,
		},
		{ name: 'is not found', format: formatterNotFound, line: `${GENERATED}: formatter not found` },
	])(
		'the formatter $name, with a missing and an orphan module -> one formatter fault, nothing written or deleted',
		({ format, line }) => {
			const files = { [ALPHA_SCHEMA_PATH]: ALPHA_SCHEMA, [GONE_PATH]: ALPHA_MODULE }
			const root = scratchOf(files)

			expect(writeOf({ root, format })).toEqual({
				faults: [{ kind: 'formatter', path: GENERATED }],
				lines: [line],
				written: [],
				deleted: [],
			})
			expect(treeOf(root)).toEqual(files)
		},
	)
})

describe('defaultSchemaFormatOf (matrix 21b)', () => {
	it('an oxfmt path that does not exist -> not-found', () => {
		const root = scratchOf({ 'src/a.ts': 'export type A = string\n' })

		expect(
			defaultSchemaFormatOf({ oxfmtPath: join(root, 'no-such-oxfmt') })({
				root,
				files: [join(root, 'src/a.ts')],
			}),
		).toEqual({ ok: false, reason: 'not-found' })
	})

	it('the package oxfmt over an unformatted file -> ok, the file formatted by the root config', () => {
		const root = scratchOf({
			'.oxfmtrc.json': OXFMT_CONFIG,
			'src/a.ts': 'export type A = {\n  a: string;\n}\n',
		})

		expect({
			result: defaultSchemaFormatOf({
				oxfmtPath: join(PACKAGE_ROOT, 'node_modules', '.bin', 'oxfmt'),
			})({ root, files: [join(root, 'src/a.ts')] }),
			text: readFileSync(join(root, 'src/a.ts'), 'utf8'),
		}).toEqual({ result: { ok: true }, text: 'export type A = {\n\ta: string\n}\n' })
	})
})

/** Runs the script over `root` with the arguments, from the package folder. */
function runScript(params: { root: string; args: string[] }): {
	status: number | null
	stdout: string
	stderr: string
} {
	const run = spawnSync(process.execPath, [MAIN, ...params.args, '--root', params.root], {
		cwd: PACKAGE_ROOT,
		encoding: 'utf8',
	})
	return { status: run.status, stdout: run.stdout, stderr: run.stderr }
}

describe('the schema-types script over a scratch tree (matrix 17-20b)', () => {
	const WITH_CONFIG = { '.oxfmtrc.json': OXFMT_CONFIG }

	it('--check on a stale tree -> its line on stderr, exit 1, nothing written', () => {
		const files = { ...WITH_CONFIG, ...FRESH_TREE, [ALPHA_PATH]: `${ALPHA_MODULE}x` }
		const root = scratchOf(files)

		expect(runScript({ root, args: ['--check'] })).toEqual({
			status: 1,
			stdout: '',
			stderr: `${ALPHA_PATH}: stale\n`,
		})
		expect(treeOf(root)).toEqual(files)
	})

	it('--check on a fresh tree -> the count on stdout, exit 0', () => {
		const files = { ...WITH_CONFIG, ...FRESH_TREE }
		const root = scratchOf(files)

		expect(runScript({ root, args: ['--check'] })).toEqual({
			status: 0,
			stdout: `${GENERATED}: 2 modules match the schemas\n`,
			stderr: '',
		})
		expect(treeOf(root)).toEqual(files)
	})

	it('generate over a missing, a stale and an orphan module -> the counts on stdout, exit 0, the tree fresh', () => {
		const root = scratchOf({ ...WITH_CONFIG, ...MIXED_TREE })

		expect({ run: runScript({ root, args: [] }), tree: treeOf(root) }).toEqual({
			run: { status: 0, stdout: `${GENERATED}: 2 written, 1 deleted\n`, stderr: '' },
			tree: { ...WITH_CONFIG, ...FRESH_TREE },
		})
	})

	it('generate with a stray file in the generated folder -> its line on stderr, exit 1, nothing written', () => {
		const files = { ...WITH_CONFIG, ...MIXED_TREE, [NOTES_PATH]: 'kept by hand' }
		const root = scratchOf(files)

		expect(runScript({ root, args: [] })).toEqual({
			status: 1,
			stdout: '',
			stderr: `${NOTES_PATH}: not a generated module\n`,
		})
		expect(treeOf(root)).toEqual(files)
	})
})

describe('the repository (T-7)', () => {
	it('every src/**/*.schema.json -> a fresh generated module, no fault', () => {
		expect(schemaCheckOf({ root: PACKAGE_ROOT })).toEqual({ faults: [], lines: [] })
	})
})
