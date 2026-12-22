import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { anyRecordOrigin } from '../../test/gate-record-fixtures.ts'
import { readRecordFile } from '../../test/gate-records.ts'
import { startedAt, reportRun } from '../../test/mutation-hooks.ts'
import { PACKAGE_NAME } from '../../test/mutation-package.constants.ts'
import { mutationPackage, survivorOf } from '../../test/mutation-package.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import { countRuns, createCounter, runGateIn, seedFullGate } from '../../test/scratch-checks.ts'
/** `contrib`: the contributor rows, their record, and the reuse of a step the gate or an earlier contrib ran. */
import {
	CONSUMER_REFUSAL,
	BROKEN_FILE,
	BROKEN_TEXT,
	CONTRIB_RECORD_FILE,
	EDITED_SOURCE_TEXT,
	GENERATED_DOCS_FILE,
	GENERATED_DOCS_TEXT,
	REWRITTEN_DOCS_TEXT,
	SOURCE_FILE,
} from '../../test/scratch-contrib.constants.ts'
import {
	counterStep,
	createContribPackage,
	parseContribJson,
	readPackageFile,
	removeCheckStore,
	runContribIn,
} from '../../test/scratch-contrib.ts'
import {
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { addWorktree, treeOfWorkingFiles } from '../../test/scratch-tree.ts'
import { readTreeRecords } from '../lib/gate-records/check-store.ts'
import { RULES_RECORD_FILE } from '../lib/gate-records/gate-records.constants.ts'
import { shellQuote } from '../lib/shell-quote.ts'
import { runContrib } from './contrib.ts'

import { describe, expect, it } from 'vitest'

import type { GateRecord, RulesRecord } from '../lib/gate-records/gate-records.types.ts'

/** The names on the step lines of a plain output, in order: `ok  docs ...`, `skip  type-bench ...`. */
function rowNamesOf(output: string): string[] {
	return output.split('\n').flatMap((line) => /^(?:ok|skip|FAIL) +(\S+)/.exec(line)?.slice(1) ?? [])
}

/** A contributor package whose docs and type-bench steps count their runs. */
function countingPackage(params: { docs: string; bench: string }): string {
	return createContribPackage({
		steps: [
			counterStep({ counter: params.docs, name: 'docs' }),
			counterStep({ counter: params.bench, name: 'type-bench' }),
		],
	})
}

function rulesRecordOf(root: string): RulesRecord | undefined {
	return readRecordFile<RulesRecord>({ root, name: RULES_RECORD_FILE })
}

function contribRecordOf(root: string): GateRecord | undefined {
	return readRecordFile<GateRecord>({ root, name: CONTRIB_RECORD_FILE })
}

describe('contrib: who may run it', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('consumer → exit 2, the consumer refusal line, no record written', async () => {
		const root = createContribPackage({ profile: null })

		await expect(runContribIn({ cwd: root })).resolves.toEqual({
			exitCode: 2,
			output: CONSUMER_REFUSAL,
		})
		expect(contribRecordOf(root)).toBeUndefined()
		expect(readTreeRecords({ root, tree: treeOfWorkingFiles(root) })).toEqual([])
	})

	it('an invalid dialecte.profile → refused, exit 2', async () => {
		const root = createContribPackage({ profile: 'Contributer' })

		await expect(runContribIn({ cwd: root })).resolves.toMatchObject({
			exitCode: 2,
			output: expect.stringContaining(
				'dialecte.profile: "Contributer" is not a profile; profiles: contributor, consumer',
			),
		})
		expect(contribRecordOf(root)).toBeUndefined()
	})
})

describe('contrib: the rows', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('contributor all green → exit 0, one line per row, record dialecte-gate-contrib.json and a store entry', async () => {
		const root = countingPackage({ docs: createCounter(), bench: createCounter() })

		await expect(runContribIn({ cwd: root })).resolves.toMatchObject({
			exitCode: 0,
			output: expect.stringMatching(/^ok +rules\b/m),
		})
		const result = await runContribIn({ cwd: root, argv: ['--no-reuse'] })
		const record = contribRecordOf(root)
		expect(rowNamesOf(result.output)).toEqual([
			'rules',
			'changelog',
			'docs',
			'type-bench',
			'type-narrowing',
			'release',
		])
		expect(rulesRecordOf(root)).toMatchObject({ errors: 0, warnings: 0 })
		expect(record).toMatchObject({ mode: 'contrib', head: expect.stringMatching(/^[0-9a-f]{40}$/) })
		expect(record?.steps.map((step) => [step.name, step.status])).toEqual([
			['rules', 'passed'],
			['changelog', 'passed'],
			['docs', 'passed'],
			['type-bench', 'passed'],
			['release', 'passed'],
		])
		expect(
			readTreeRecords({ root, tree: record?.key?.tree ?? '' }).filter(
				(stored) => stored.mode === 'contrib',
			),
		).toHaveLength(1)
	})

	it('a rule error in a changed file → exit 1, the rules row failed, the record failed', async () => {
		const root = createContribPackage({ steps: [] })
		writeFiles({ root, files: { [BROKEN_FILE]: BROKEN_TEXT } })

		await expect(runContribIn({ cwd: root, argv: ['--json'] })).resolves.toMatchObject({
			exitCode: 1,
			output: expect.stringContaining('"rules"'),
		})
		const result = await runContribIn({ cwd: root, argv: ['--json', '--no-reuse'] })
		expect(parseContribJson(result.output).rows).toContainEqual({
			name: 'rules',
			status: 'failed',
			detail: expect.stringContaining('function-as-const'),
		})
		expect(contribRecordOf(root)?.steps).toContainEqual(
			expect.objectContaining({ name: 'rules', status: 'failed' }),
		)
	})

	it('a failed contrib record is never reused: the broken package run twice stays failed, no reused', async () => {
		const root = createContribPackage({ steps: [] })
		writeFiles({ root, files: { [BROKEN_FILE]: BROKEN_TEXT } })

		await expect(runContribIn({ cwd: root, argv: ['--json'] })).resolves.toMatchObject({
			exitCode: 1,
		})
		const second = await runContribIn({ cwd: root, argv: ['--json'] })
		const parsed = parseContribJson(second.output)

		expect(second.exitCode).toBe(1)
		expect(parsed.reused).toBeUndefined()
		expect(parsed.rows).toContainEqual(expect.objectContaining({ name: 'rules', status: 'failed' }))
	})

	it('a file: dependency → exit 1, the release row names the dependency', async () => {
		const root = createContribPackage({
			steps: [],
			packageJson: { devDependencies: { core: 'file:../core' } },
		})

		await expect(runContribIn({ cwd: root, argv: ['--json'] })).resolves.toMatchObject({
			exitCode: 1,
		})
		const result = await runContribIn({ cwd: root, argv: ['--json', '--no-reuse'] })
		expect(parseContribJson(result.output).rows).toContainEqual({
			name: 'release',
			status: 'failed',
			detail: expect.stringMatching(/core\s+file:\.\.\/core/),
		})
	})

	it('no doc:build script → the docs row failed as not wired, exit 1', async () => {
		const root = createContribPackage({ packageJson: { scripts: { 'type-bench:check': 'true' } } })

		await expect(runContribIn({ cwd: root, argv: ['--json'] })).resolves.toMatchObject({
			exitCode: 1,
		})
		const result = await runContribIn({ cwd: root, argv: ['--json', '--no-reuse'] })
		expect(parseContribJson(result.output).rows).toContainEqual({
			name: 'docs',
			status: 'failed',
			detail: expect.stringContaining('not wired (no npm script "doc:build")'),
		})
	})

	it('a package with a type-narrowing script → a type-narrowing row runs it after the declared steps, once; a declared step already running it → once, not twice', async () => {
		const counter = createCounter()
		const declaredCounter = createCounter()
		const derived = createContribPackage({
			steps: [counterStep({ counter: createCounter(), name: 'docs' })],
			packageJson: { scripts: { 'type-narrowing': `echo run >> ${shellQuote(counter)}` } },
		})
		const declared = createContribPackage({
			steps: [{ name: 'narrowing', run: 'npm run type-narrowing' }],
			packageJson: {
				scripts: { 'type-narrowing': `echo run >> ${shellQuote(declaredCounter)}` },
			},
		})

		const derivedResult = await runContribIn({ cwd: derived, argv: ['--json', '--no-reuse'] })
		const declaredResult = await runContribIn({ cwd: declared, argv: ['--json', '--no-reuse'] })

		expect(
			parseContribJson(derivedResult.output).rows.map((row) => [row.name, row.status]),
		).toEqual([
			['rules', 'passed'],
			['changelog', 'passed'],
			['docs', 'passed'],
			['type-narrowing', 'passed'],
			['release', 'passed'],
		])
		expect(countRuns(counter)).toBe(1)
		expect(parseContribJson(declaredResult.output).rows.map((row) => row.name)).toEqual([
			'rules',
			'changelog',
			'narrowing',
			'release',
		])
		expect(countRuns(declaredCounter)).toBe(1)
	})

	it('a package without a type-narrowing script → one skip line saying so in the text, no row for it in the --json rows nor in the record, exit 0', async () => {
		const root = createContribPackage({ steps: [] })

		const result = await runContribIn({ cwd: root, argv: ['--no-reuse'] })
		const json = await runContribIn({ cwd: root, argv: ['--json', '--no-reuse'] })

		expect(result.exitCode).toBe(0)
		expect(result.output).toContain('skip  type-narrowing  no npm script "type-narrowing"')
		expect(parseContribJson(json.output).rows.map((row) => row.name)).toEqual([
			'rules',
			'changelog',
			'release',
		])
		expect(contribRecordOf(root)?.steps.map((step) => step.name)).toEqual([
			'rules',
			'changelog',
			'release',
		])
	})

	it('a package whose type-narrowing script fails → its contrib row failed, exit 1, the verdict names it', async () => {
		const root = createContribPackage({
			steps: [],
			packageJson: { scripts: { 'type-narrowing': 'exit 1' } },
		})

		const result = await runContribIn({ cwd: root, argv: ['--json', '--no-reuse'] })

		expect(result.exitCode).toBe(1)
		expect(parseContribJson(result.output).rows).toContainEqual(
			expect.objectContaining({ name: 'type-narrowing', status: 'failed' }),
		)
	})

	it('the docs step rewrites a generatedDocs file → restored byte for byte after the run', async () => {
		const counter = createCounter()
		const root = createContribPackage({
			generatedDocs: [GENERATED_DOCS_FILE],
			steps: [
				counterStep({
					counter,
					name: 'docs',
					before: `printf ${REWRITTEN_DOCS_TEXT} > ${GENERATED_DOCS_FILE}`,
					restoresGeneratedDocs: true,
				}),
			],
			files: { [GENERATED_DOCS_FILE]: GENERATED_DOCS_TEXT },
		})

		await expect(runContribIn({ cwd: root })).resolves.toMatchObject({ exitCode: 0 })
		expect(countRuns(counter)).toBe(1)
		expect(readPackageFile({ root, path: GENERATED_DOCS_FILE })).toBe(GENERATED_DOCS_TEXT)
	})

	it('a package without a declared scope → no mutation row', async () => {
		const root = createContribPackage({ steps: [] })

		await expect(runContribIn({ cwd: root, argv: ['--json'] })).resolves.toMatchObject({
			exitCode: 0,
		})
		const result = await runContribIn({ cwd: root, argv: ['--json', '--no-reuse'] })
		expect(parseContribJson(result.output).rows.map((row) => row.name)).toEqual([
			'rules',
			'changelog',
			'release',
		])
	})

	it('a package with a declared scope and a new survivor → the mutation row printed failed, exit 1, not recorded', async () => {
		const root = mutationPackage({
			files: {
				'package.json': `${JSON.stringify({
					name: PACKAGE_NAME,
					dialecte: {
						profile: 'contributor',
						contrib: { steps: [] },
						mutation: { scope: ['src/engine/*.ts'], fast: { vitestConfig: 'v.config.ts' } },
					},
				})}\n`,
			},
		})
		reportRun({ root, survivors: [survivorOf({ key: 'k1' })], now: startedAt(1) })

		await expect(runContribIn({ cwd: root, argv: ['--json'] })).resolves.toMatchObject({
			exitCode: 1,
		})
		const result = await runContribIn({ cwd: root, argv: ['--json', '--no-reuse'] })
		expect(parseContribJson(result.output).rows).toContainEqual({
			name: 'mutation',
			status: 'failed',
			detail: expect.stringContaining('1 new survivor'),
		})
		expect(contribRecordOf(root)?.steps.map((step) => step.name)).not.toContain('mutation')
	})
})

describe(
	'contrib: its own record answers a second run',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('run twice on the same tree → the second answered from the record (reused line), no step run', async () => {
			const docs = createCounter()
			const root = countingPackage({ docs, bench: createCounter() })

			await expect(runContribIn({ cwd: root })).resolves.toMatchObject({ exitCode: 0 })
			const second = await runContribIn({ cwd: root })

			expect(second.exitCode).toBe(0)
			expect(second.output).toMatch(/reused/)
			expect(countRuns(docs)).toBe(1)
		})

		it('--no-reuse on a green tree → the steps run again', async () => {
			const docs = createCounter()
			const root = countingPackage({ docs, bench: createCounter() })

			await expect(runContribIn({ cwd: root })).resolves.toMatchObject({ exitCode: 0 })
			const second = await runContribIn({ cwd: root, argv: ['--no-reuse'] })

			expect(second.exitCode).toBe(0)
			expect(countRuns(docs)).toBe(2)
		})

		it('HEAD moved with the same tree → not reused', async () => {
			const docs = createCounter()
			const root = countingPackage({ docs, bench: createCounter() })
			writeFiles({ root, files: { [SOURCE_FILE]: EDITED_SOURCE_TEXT } })

			await expect(runContribIn({ cwd: root })).resolves.toMatchObject({ exitCode: 0 })
			git({ root, args: ['add', '-A'] })
			git({ root, args: ['commit', '-q', '-m', 'feat: first'] })
			const second = await runContribIn({ cwd: root })

			expect(second.exitCode).toBe(0)
			expect(countRuns(docs)).toBe(2)
		})

		it('--json → profile, rows with name/status/detail, reused on a reused run', async () => {
			const root = countingPackage({ docs: createCounter(), bench: createCounter() })

			await expect(runContribIn({ cwd: root, argv: ['--json'] })).resolves.toMatchObject({
				exitCode: 0,
				output: expect.stringContaining('"profile": "contributor"'),
			})
			const firstResult = await runContribIn({ cwd: root, argv: ['--json', '--no-reuse'] })
			const firstRun = parseContribJson(firstResult.output)
			const reusedResult = await runContribIn({ cwd: root, argv: ['--json'] })
			const reusedRun = parseContribJson(reusedResult.output)

			expect(firstRun.reused).toBeUndefined()
			expect(reusedRun.profile).toBe('contributor')
			expect(reusedRun.rows).toEqual([
				{ name: 'rules', status: 'passed', detail: expect.any(String) },
				{ name: 'changelog', status: 'passed', detail: expect.any(String) },
				{ name: 'docs', status: 'passed', detail: expect.any(String) },
				{ name: 'type-bench', status: 'passed', detail: expect.any(String) },
				{ name: 'release', status: 'passed', detail: expect.any(String) },
			])
			expect(reusedRun.reused).toEqual(anyRecordOrigin())
		})
	},
)

describe('contrib: a step gate --full already ran', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	/** A contributor whose gate --full and contrib steps both hold the docs step counting in `counter`. */
	function sharedDocsPackage(counter: string): string {
		const docs = counterStep({ counter, name: 'docs' })
		return createContribPackage({ steps: [docs], gateFull: [docs] })
	}

	it('gate --full passed docs (same name and command) on this tree and install → the docs row reused from gate --full, the step not run', async () => {
		const counter = createCounter()
		const root = sharedDocsPackage(counter)
		await seedFullGate(root)

		const outcome = runContribIn({ cwd: root, argv: ['--json'] })

		await expect(outcome).resolves.toMatchObject({ exitCode: 0 })
		const settled = await outcome
		expect(parseContribJson(settled.output).rows).toContainEqual({
			name: 'docs',
			status: 'passed',
			detail: expect.stringContaining('reused from gate --full'),
		})
		expect(countRuns(counter)).toBe(1)
	})

	it('a green gate record in the worktree’s own records only → the docs row reused', async () => {
		const counter = createCounter()
		const root = sharedDocsPackage(counter)
		await seedFullGate(root)
		removeCheckStore(root)

		const outcome = runContribIn({ cwd: root, argv: ['--json'] })

		await expect(outcome).resolves.toMatchObject({ exitCode: 0 })
		const settled = await outcome
		expect(parseContribJson(settled.output).rows).toContainEqual({
			name: 'docs',
			status: 'passed',
			detail: expect.stringContaining('reused from gate --full'),
		})
		expect(countRuns(counter)).toBe(1)
	})

	it('a green gate record in the store only (another worktree, same tree and install) → the docs row reused', async () => {
		const counter = createCounter()
		const root = sharedDocsPackage(counter)
		await seedFullGate(addWorktree(root))

		const outcome = runContribIn({ cwd: root, argv: ['--json'] })

		await expect(outcome).resolves.toMatchObject({ exitCode: 0 })
		const settled = await outcome
		expect(parseContribJson(settled.output).rows).toContainEqual({
			name: 'docs',
			status: 'passed',
			detail: expect.stringContaining('reused from gate --full'),
		})
		expect(countRuns(counter)).toBe(1)
	})

	it('gate --full passed docs on another tree → the docs step runs', async () => {
		const counter = createCounter()
		const root = sharedDocsPackage(counter)
		await seedFullGate(root)
		writeFiles({ root, files: { [SOURCE_FILE]: EDITED_SOURCE_TEXT } })

		await expect(runContribIn({ cwd: root })).resolves.toMatchObject({ exitCode: 0 })
		expect(countRuns(counter)).toBe(2)
	})

	it('gate --full passed docs with another command → the docs step runs', async () => {
		const gateCounter = createCounter()
		const contribCounter = createCounter()
		const root = createContribPackage({
			steps: [counterStep({ counter: contribCounter, name: 'docs' })],
			gateFull: [counterStep({ counter: gateCounter, name: 'docs' })],
		})
		await seedFullGate(root)

		await expect(runContribIn({ cwd: root })).resolves.toMatchObject({ exitCode: 0 })
		expect(countRuns(contribCounter)).toBe(1)
	})

	it('gate --full failed type-bench on this tree → the type-bench step runs', async () => {
		const counter = createCounter()
		const failing = counterStep({ counter, name: 'type-bench', exitCode: 1 })
		const root = createContribPackage({ steps: [failing], gateFull: [failing] })
		const gate = await runGateIn({ cwd: root, argv: ['--full'] })
		expect(gate.exitCode).toBe(1)

		await expect(runContribIn({ cwd: root })).resolves.toMatchObject({ exitCode: 1 })
		expect(countRuns(counter)).toBe(2)
	})

	it('gate --full passed docs on this tree and install, then contrib --no-reuse → the docs step runs, no reused from gate --full', async () => {
		const counter = createCounter()
		const root = sharedDocsPackage(counter)
		await seedFullGate(root)

		await expect(runContribIn({ cwd: root, argv: ['--no-reuse'] })).resolves.toMatchObject({
			exitCode: 0,
			output: expect.not.stringContaining('reused from gate --full'),
		})
		expect(countRuns(counter)).toBe(2)
	})

	it('a green gate --fast record whose fast steps hold the same docs step → the docs step runs', async () => {
		const counter = createCounter()
		const docs = counterStep({ counter, name: 'docs' })
		const root = createContribPackage({ steps: [docs], gateFast: [docs] })
		const gate = await runGateIn({ cwd: root, argv: ['--fast'] })
		expect(gate.exitCode).toBe(0)

		await expect(runContribIn({ cwd: root })).resolves.toMatchObject({ exitCode: 0 })
		expect(countRuns(counter)).toBe(2)
	})

	it("gate --full passed docs, then npm's installed lock rewritten (same tree, same lock) → the docs step is reused: the key reads the tree's lock", async () => {
		const counter = createCounter()
		const root = sharedDocsPackage(counter)
		await seedFullGate(root)
		writeFiles({ root, files: { 'node_modules/.package-lock.json': '{"packages":{}}\n' } })

		await expect(runContribIn({ cwd: root })).resolves.toMatchObject({
			exitCode: 0,
			output: expect.stringContaining('reused from gate --full'),
		})
		expect(countRuns(counter)).toBe(1)
	})

	it('a failed gate --full whose docs step passed → the docs step runs, not reused', async () => {
		const counter = createCounter()
		const docs = counterStep({ counter, name: 'docs' })
		const failing = counterStep({ counter: createCounter(), name: 'type-bench', exitCode: 1 })
		const root = createContribPackage({ steps: [docs], gateFull: [docs, failing] })
		const gate = await runGateIn({ cwd: root, argv: ['--full'] })
		expect(gate.exitCode).toBe(1)

		await expect(runContribIn({ cwd: root })).resolves.toMatchObject({
			exitCode: 0,
			output: expect.not.stringContaining('reused from gate --full'),
		})
		expect(countRuns(counter)).toBe(2)
	})
})

describe('contrib: no usable repository', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	const PACKAGE_TEXT = `${JSON.stringify({ name: 'demo', dialecte: { profile: 'contributor' } })}\n`

	it('no git repository → refused with a contrib: line, exit 2', async () => {
		const root = temporaryFolder('dialecte-contrib-no-git-')
		writeFiles({ root, files: { 'package.json': PACKAGE_TEXT } })

		await expect(runContribIn({ cwd: root })).resolves.toMatchObject({
			exitCode: 2,
			output: expect.stringMatching(/^contrib:/),
		})
	})

	it('a repository with no commit → refused with a contrib: line, exit 2', async () => {
		const root = temporaryFolder('dialecte-contrib-no-commit-')
		git({ root, args: ['init', '-q', '-b', 'main'] })
		writeFiles({ root, files: { 'package.json': PACKAGE_TEXT } })

		await expect(runContribIn({ cwd: root })).resolves.toMatchObject({
			exitCode: 2,
			output: expect.stringMatching(/^contrib:/),
		})
	})
})

describe(
	'contrib: node_modules against the lock being checked',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('node_modules holding another version than package-lock.json → refused naming the package and the npm ci to run, no row run, exit 1', async () => {
			const counter = createCounter()
			const root = createContribPackage({
				steps: [counterStep({ counter, name: 'check' })],
				files: {
					'package-lock.json': `${JSON.stringify({ lockfileVersion: 3, packages: { 'node_modules/a': { version: '1.0.1' } } })}\n`,
				},
			})
			writeFiles({ root, files: { 'node_modules/a/package.json': '{"version":"1.0.0"}\n' } })

			const result = await runContribIn({ cwd: root })

			expect(result.exitCode).toBe(1)
			expect(result.output).toContain('a: 1.0.0 installed, lock 1.0.1')
			expect(result.output).toContain(`cd ${shellQuote(root)} && npm ci`)
			expect(countRuns(counter)).toBe(0)
		})
	},
)

describe('contrib given a store', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('given the git common dir of another repository → the record lands in that store marked as a rehearsal, none in its own; a second run reuses it from there', async () => {
		const counter = createCounter()
		const root = createContribPackage({ steps: [counterStep({ counter, name: 'check' })] })
		const checkStore = join(createScratchRepository(), '.git')

		const first = await runContrib({ cwd: root, argv: [], checkStore })
		await runContrib({ cwd: root, argv: [], checkStore })

		expect(first.exitCode).toBe(0)
		expect(existsSync(join(root, '.git/dialecte-checks'))).toBe(false)
		const [stored] = readdirSync(join(checkStore, 'dialecte-checks'))
		expect(JSON.parse(readFileSync(join(checkStore, 'dialecte-checks', stored), 'utf8'))).toEqual([
			expect.objectContaining({ mode: 'contrib', origin: 'rehearsal' }),
		])
		expect(countRuns(counter)).toBe(1)
	})
})

describe('contrib: the changelog row', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('a package keeping changes/, the README edited with no fragment → the changelog row fails naming it, exit 1', async () => {
		const root = createContribPackage({
			steps: [],
			files: { 'changes/.gitkeep': '', 'README.md': '# demo\n' },
		})
		writeFiles({ root, files: { 'README.md': '# demo\n\nmore.\n' } })

		const result = await runContribIn({ cwd: root, argv: ['--json'] })

		expect(result.exitCode).toBe(1)
		expect(parseContribJson(result.output).rows).toContainEqual(
			expect.objectContaining({
				name: 'changelog',
				status: 'failed',
				detail: expect.stringContaining('README.md changed with no changelog fragment'),
			}),
		)
	})

	it('the same change with a fragment → the changelog row passes, naming it', async () => {
		const root = createContribPackage({
			steps: [],
			files: { 'changes/.gitkeep': '', 'README.md': '# demo\n' },
		})
		writeFiles({
			root,
			files: { 'README.md': '# demo\n\nmore.\n', 'changes/lot.md': '### Added\n\n- more.\n' },
		})

		const result = await runContribIn({ cwd: root, argv: ['--json'] })

		expect(parseContribJson(result.output).rows).toContainEqual(
			expect.objectContaining({ name: 'changelog', status: 'passed' }),
		)
	})
})
