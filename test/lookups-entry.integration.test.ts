/**
 * `@dialecte/cli/lookups` is the library entry of the pure lookup answers, resolved through the package's own
 * `exports` (a package name resolves to itself in Node); the `dialecte` bin never loads `@dialecte/core`.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import {
	copyFileSync,
	existsSync,
	mkdtempSync,
	readdirSync,
	mkdirSync,
	readFileSync,
	rmSync,
	statSync,
	symlinkSync,
	writeFileSync,
	realpathSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
	LOOKUP_CONSUMER_FILE,
	LOOKUP_CONSUMER_SOURCE,
	LOOKUP_DOCUMENTED_FUNCTIONS,
	LOOKUP_EXPORTS,
	LOOKUP_TYPE_EXPORTS,
	SCHEMA_CONSUMER_FILE,
	SCHEMA_CONSUMER_SOURCE,
	STATUS_SCHEMA_JSON_SPECIFIER,
} from './lookups-entry.constants.ts'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { JsonSchema, JsonSchemas } from '../src/factory/json-schema/json-schema.types.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

/**
 * The package as a consumer gets it, built into a folder of this run's own: the checkout's `dist/` is the one other
 * sessions run `dialecte` from, never written by a test.
 */
// made in beforeAll: listing the cases loads this file and runs no hook
let BUILT = ''

/** The checkout's `dist/` before the build: each file with its last write, `[]` when there is none. */
const CHECKOUT_DIST_BEFORE = listWithTimes(join(ROOT, 'dist'))

function listWithTimes(folder: string): string[] {
	return existsSync(folder)
		? readdirSync(folder)
				.sort()
				.map((name) => `${name} ${statSync(join(folder, name)).mtimeMs}`)
		: []
}

beforeAll(() => {
	BUILT = mkdtempSync(join(tmpdir(), 'dialecte-lookups-entry-'))
	// always a fresh build: a stale dist would prove nothing
	execFileSync('npx', ['tsup', '--out-dir', join(BUILT, 'dist')], { cwd: ROOT, stdio: 'ignore' })
	copyFileSync(join(ROOT, 'package.json'), join(BUILT, 'package.json'))
	symlinkSync(join(ROOT, 'node_modules'), join(BUILT, 'node_modules'))
}, 120_000)

afterAll(() => {
	rmSync(BUILT, { recursive: true, force: true })
})

describe('@dialecte/cli/lookups', () => {
	it('exports the lookup answers through the package exports', () => {
		const names = execFileSync(
			process.execPath,
			[
				'--input-type=module',
				'-e',
				"import('@dialecte/cli/lookups').then((entry) => console.log(JSON.stringify(Object.keys(entry).sort())))",
			],
			{ cwd: BUILT, encoding: 'utf8' },
		)
		expect(JSON.parse(names)).toEqual([...LOOKUP_EXPORTS].sort())
	})

	it('ships declaration files that name them', () => {
		const declarations = readFileSync(join(BUILT, 'dist/lookups.d.ts'), 'utf8')
		for (const name of LOOKUP_EXPORTS) expect(declarations).toContain(name)
	})

	it('declares each ask function with an @intent line in its JSDoc', () => {
		const declarations = readFileSync(join(BUILT, 'dist/lookups.d.ts'), 'utf8')
		const withoutIntent = LOOKUP_DOCUMENTED_FUNCTIONS.filter((name) => {
			const match = new RegExp(
				String.raw`/\*\*((?:(?!\*/)[^])+)\*/\s*declare function ${name}\b`,
				'u',
			).exec(declarations)
			return match === null || !/@intent\s+\S/u.test(match[1])
		})

		expect(withoutIntent).toEqual([])
	})

	it('declares each ask function with a non-empty JSDoc summary above it', () => {
		const declarations = readFileSync(join(BUILT, 'dist/lookups.d.ts'), 'utf8')
		const summaries = LOOKUP_DOCUMENTED_FUNCTIONS.map((name) => {
			const match = new RegExp(
				String.raw`/\*\*((?:(?!\*/)[^])+)\*/\s*declare function ${name}\b`,
				'u',
			).exec(declarations)
			return match === null ? '' : match[1].replace(/[\s*]+/gu, ' ').trim()
		})

		expect(summaries.filter((summary) => summary === '')).toEqual([])
	})

	it('exports the types of the described element from its declaration file', () => {
		const declarations = readFileSync(join(BUILT, 'dist/lookups.d.ts'), 'utf8')
		const exportClause = declarations.slice(declarations.lastIndexOf('export {'))
		const exportedTypes = [...exportClause.matchAll(/\btype (\w+)/gu)].map((match) => match[1])

		expect(LOOKUP_TYPE_EXPORTS.filter((name) => !exportedTypes.includes(name))).toEqual([])
	})

	it('lets a consumer assign each lookup answer to the exported CommandOutput (exit 0, 1 or 2)', () => {
		const consumer = join(BUILT, 'consumer')
		mkdirSync(consumer)
		writeFileSync(join(consumer, LOOKUP_CONSUMER_FILE), LOOKUP_CONSUMER_SOURCE)
		const diagnostics = typeCheckOutput({ consumer })

		expect(diagnostics).toBe('')
	})

	it('keeps the bin free of a runtime import of @dialecte/core', () => {
		const bin = readFileSync(join(BUILT, 'dist/cli.js'), 'utf8')
		// the bin resolves the core of the user's project at run time (strings and resolver calls), never imports one
		expect(bin).not.toMatch(/^\s*import\b[^\n]*["']@dialecte\/core/mu)
		expect(bin).not.toMatch(/\bimport\(\s*["']@dialecte\/core/u)
	})

	it('builds the bin, the library entry, the tdd reporter the bin hands to vitest and its projects probe', () => {
		expect(readdirSync(join(BUILT, 'dist')).sort()).toEqual([
			'cli.js',
			'corpus',
			'dialecte_tdd_pytest.py',
			'ignorers.js',
			'lookups.d.ts',
			'lookups.js',
			'schemas',
			'tdd-node-reporter.js',
			'tdd-reporter.js',
			'tdd-vitest-projects.js',
		])
	})

	it('ships every JSON schema the commands print in dist/schemas', () => {
		expect(
			readdirSync(join(BUILT, 'dist', 'schemas'))
				.filter((name) => name.endsWith('.json'))
				.sort(),
		).toEqual([
			'ci-record.schema.json',
			'config-list.schema.json',
			'config-yml.schema.json',
			'dialecterc-local.schema.json',
			'dialecterc.schema.json',
			'handoff-1.schema.json',
			'judgement-answer.schema.json',
			'judgement-run-1.schema.json',
			'keep-decision.schema.json',
			'lot-answer.schema.json',
			'lot-design.schema.json',
			'lot-exit.schema.json',
			'lot-keep-decision.schema.json',
			'lot-renew.schema.json',
			'lot-report-kept.schema.json',
			'lot-risk.schema.json',
			'lot-session.schema.json',
			'lot-settings.schema.json',
			'lot-stats.schema.json',
			'lot-status.schema.json',
			'orchestrate-gather.schema.json',
			'orchestrate-lanes.schema.json',
			'orchestrate-person-lines.schema.json',
			'orchestrate-status.schema.json',
			'orchestrator-event.schema.json',
			'orchestrator-state.schema.json',
			'pinned-agent.schema.json',
			'policy.schema.json',
			'prime.schema.json',
			'record-envelope.schema.json',
			'risk-line.schema.json',
			'rules.schema.json',
			'runner.schema.json',
			'scope-change.schema.json',
			'station-skip.schema.json',
		])
	})

	it('ships a declaration module beside each JSON schema in dist/schemas', () => {
		const shipped = readdirSync(join(BUILT, 'dist', 'schemas'))
		const stems = shipped
			.filter((name) => name.endsWith('.schema.json'))
			.map((name) => name.slice(0, -'.json'.length))

		expect(stems.length).toBeGreaterThan(0)
		expect(stems.filter((stem) => !shipped.includes(`${stem}.d.ts`))).toEqual([])
		// nothing else ships there: the non-JSON names are exactly the declaration modules
		expect(shipped.filter((name) => !name.endsWith('.json')).sort()).toEqual(
			stems.map((stem) => `${stem}.d.ts`).sort(),
		)
	})

	it('resolves the schema JSON through the package exports, and the bare declaration specifier is not a runtime entry', () => {
		const file = resolvedSchemaFile({ specifier: STATUS_SCHEMA_JSON_SPECIFIER })

		expect(file).toBe(
			join(realpathSync(BUILT), 'dist', 'schemas', 'orchestrate-status.schema.json'),
		)
		expect(JSON.parse(readFileSync(file, 'utf8')).$id).toBe('orchestrate-status.schema.json')

		// the declaration modules are types only: the bare specifier is no runtime entry
		const bare = spawnSync(
			process.execPath,
			[
				'--input-type=module',
				'-e',
				"import.meta.resolve('@dialecte/cli/schemas/orchestrate-status.schema')",
			],
			{ cwd: BUILT, encoding: 'utf8' },
		)
		expect(bare.status).not.toBe(0)
		expect(bare.stderr).toContain('ERR_PACKAGE_PATH_NOT_EXPORTED')
	})

	it.each([
		{ resolution: 'bundler', module: 'esnext' },
		{ resolution: 'nodenext', module: 'nodenext' },
	])(
		'lets a consumer import the status schema and its types under $resolution, with skipLibCheck off',
		({ resolution, module }) => {
			const consumer = join(BUILT, `schema-consumer-${resolution}`)
			mkdirSync(consumer)
			writeFileSync(join(consumer, SCHEMA_CONSUMER_FILE), SCHEMA_CONSUMER_SOURCE)
			const diagnostics = typeCheckOutput({
				consumer,
				file: SCHEMA_CONSUMER_FILE,
				module,
				moduleResolution: resolution,
				skipLibCheck: false,
			})

			expect(diagnostics).toBe('')
		},
	)

	it('prints from the built bin a status document valid against the schemas the package entry resolves, with an empty stderr', async () => {
		const scratch = mkdtempSync(join(tmpdir(), 'dialecte-status-run-'))
		try {
			const workspace = join(scratch, 'workspace')
			mkdirSync(workspace)
			const run = spawnSync(
				process.execPath,
				[
					join(BUILT, 'dist', 'cli.js'),
					'orchestrate',
					'status',
					'--workspace',
					workspace,
					'--json',
				],
				{
					cwd: workspace,
					encoding: 'utf8',
					timeout: 60_000,
					env: {
						PATH: process.env.PATH,
						HOME: join(scratch, 'home'),
						XDG_STATE_HOME: join(scratch, 'state'),
					},
				},
			)
			expect(run.stderr).toBe('')
			expect(run.status).toBe(1)
			const document: unknown = JSON.parse(run.stdout)
			const schemas = publishedSchemas({ root: 'orchestrate-status.schema.json' })
			// new in this lot: loaded by the case, so the file still loads on the lot base
			const { faultLinesOf, schemaFaultsOf } =
				await import('../src/factory/json-schema/schema-faults.ts')

			expect(
				faultLinesOf({
					faults: schemaFaultsOf({
						value: document,
						schema: schemas['orchestrate-status.schema.json'],
						schemas,
					}),
				}),
			).toEqual([])
			expect(document).toMatchObject({ schema: 1, outcome: 'missing', state: null })
		} finally {
			rmSync(scratch, { recursive: true, force: true })
		}
	}, 90_000)

	it('ships the corpus manifest and its override files in dist/corpus, as in the sources', () => {
		const shipped = join(BUILT, 'dist', 'corpus')
		expect(existsSync(join(shipped, 'manifest.json'))).toBe(true)
		expect(readdirSync(shipped).sort()).toEqual(['manifest.json', 'overrides'])
		expect(readdirSync(join(shipped, 'overrides')).sort()).toEqual([
			'fhir-xhtml.xsd',
			'xlink.xsd',
			'xml.xsd',
		])
		expect(readFileSync(join(shipped, 'manifest.json'), 'utf8')).toBe(
			readFileSync(join(ROOT, 'src/lib/corpus/manifest.json'), 'utf8'),
		)
	})

	it('leaves the checkout’s dist/ as it was: the build went to its own folder', () => {
		expect(listWithTimes(join(ROOT, 'dist'))).toEqual(CHECKOUT_DIST_BEFORE)
	})
})

/** The file a consumer's `import.meta.resolve(specifier)` reaches in the built package, its real path (symlinks resolved); the resolver's stderr when it fails. */
function resolvedSchemaFile(params: { specifier: string }): string {
	const resolved = spawnSync(
		process.execPath,
		['--input-type=module', '-e', `console.log(import.meta.resolve('${params.specifier}'))`],
		{ cwd: BUILT, encoding: 'utf8' },
	)
	return resolved.status === 0
		? realpathSync(fileURLToPath(resolved.stdout.trim()))
		: resolved.stderr
}

/**
 * The schema `root` and each sibling it refers to, by basename, every one read from the path the published entry
 * `@dialecte/cli/schemas/<basename>` resolves to.
 */
function publishedSchemas(params: { root: string }): JsonSchemas {
	const schemas: Record<string, JsonSchema> = {}
	const pending = [params.root]
	for (let name = pending.pop(); name !== undefined; name = pending.pop()) {
		if (name in schemas) continue
		const file = resolvedSchemaFile({ specifier: `@dialecte/cli/schemas/${name}` })
		expect(file).toBe(join(realpathSync(BUILT), 'dist', 'schemas', name))
		const text = readFileSync(file, 'utf8')
		schemas[name] = JSON.parse(text)
		for (const match of text.matchAll(/"\$ref":\s*"([\w.-]+\.schema\.json)[#"]/gu))
			pending.push(match[1])
	}
	return schemas
}

/** What `tsc` prints for the consumer folder against the built declarations: `''` when it type-checks. */
function typeCheckOutput(params: {
	consumer: string
	file?: string
	module?: string
	moduleResolution?: string
	skipLibCheck?: boolean
}): string {
	const {
		consumer,
		file = LOOKUP_CONSUMER_FILE,
		module = 'esnext',
		moduleResolution = 'bundler',
		skipLibCheck = true,
	} = params
	try {
		execFileSync(
			join(ROOT, 'node_modules/.bin/tsc'),
			[
				'--noEmit',
				'--strict',
				'--skipLibCheck',
				String(skipLibCheck),
				'--resolveJsonModule',
				'--module',
				module,
				'--moduleResolution',
				moduleResolution,
				'--target',
				'es2022',
				'--types',
				'node',
				'--typeRoots',
				join(ROOT, 'node_modules/@types'),
				join(consumer, file),
			],
			{ cwd: BUILT, encoding: 'utf8', stdio: 'pipe' },
		)
		return ''
	} catch (error) {
		const failure = error as { stdout?: string; stderr?: string }
		return `${failure.stdout ?? ''}${failure.stderr ?? ''}`.trim() || 'tsc failed'
	}
}
