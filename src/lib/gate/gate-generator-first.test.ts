/**
 * The generator runs before its check: a step running `npm run <ns>:check` of a package that has `<ns>:generate` gets
 * that generator from the resolution; `gate --fast` runs it after the hygiene and the tdd step and before reading its
 * key, naming what it changed; the hook judges the commit on its working files (a CI-first repository's commit holds
 * the whole tree, a hand-over's only what the generator rewrote). These cases spawn processes and use git, in scratch
 * repositories whose generator and check are tiny node scripts.
 */
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

import { createIndexFile, indexTreeOf, runHookIn } from '../../../test/gate-hook.ts'
import { readRecordFile } from '../../../test/gate-records.ts'
import {
	FAST_RECORD_FILE,
	SCRATCH_REPOSITORY_TIMEOUT,
} from '../../../test/scratch-checks.constants.ts'
import { countRuns, createCounter, runGateIn } from '../../../test/scratch-checks.ts'
import { createScratchRepository, git, writeFiles } from '../../../test/scratch-repository.ts'
import { treeOfWorkingFiles } from '../../../test/scratch-tree.ts'
import { resolveGateSteps, resolveHookSteps } from './gate-config.ts'

import { describe, expect, it } from 'vitest'

import type { GateSource } from '../ci/local-check-steps.types.ts'
import type { GateRecord } from '../gate-records/gate-records.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type { GateStep } from './gate-config.types.ts'

const CHECK_RUN = 'npm run skills:check'
const GENERATE_RUN = 'npm run skills:generate'
const GENERATED_FILE = 'skills/api.json'
const SOURCE_FILE = 'src/source.txt'

const CI_FIRST_WORKFLOW = [
	'name: ci',
	'on: [pull_request, merge_group]',
	'jobs:',
	'  ci-ok:',
	'    name: ci-ok',
	'',
].join('\n')

/** The generator script: it writes the upper-cased source into the generated file (and an extra file when asked). */
function generateScript(params: { extraFile: boolean; counter: string }): string {
	const extra = params.extraFile ? ";fs.writeFileSync('skills/extra.json','{}')" : ''
	return `node -e "const fs=require('fs');fs.appendFileSync('${params.counter}','run'+String.fromCharCode(10));fs.mkdirSync('skills',{recursive:true});fs.writeFileSync('${GENERATED_FILE}',fs.readFileSync('${SOURCE_FILE}','utf8').toUpperCase())${extra}"`
}

/** The check script: it counts its run, then fails unless the generated file is the upper-cased source. */
function checkScript(counter: string): string {
	return `node -e "const fs=require('fs');fs.appendFileSync('${counter}','run'+String.fromCharCode(10));process.exit(fs.readFileSync('${GENERATED_FILE}','utf8')===fs.readFileSync('${SOURCE_FILE}','utf8').toUpperCase()?0:1)"`
}

type GeneratorPackage = {
	root: string
	/** One line per run of the check. */
	checkCounter: string
	/** One line per run of the generator. */
	generatorCounter: string
	/** One line per run of the step listed after the check. */
	laterCounter: string
}

type GeneratorPackageParams = {
	/** The generator exits 1 after printing `generator broke`. */
	failingGenerator?: boolean
	/** The generator also writes `skills/extra.json`, which the first commit does not hold. */
	extraFile?: boolean
	/** The package has no `skills:generate` script. */
	noGenerator?: boolean
	/** `ci.yml` runs on the merge queue with the ci-ok job. */
	ciFirst?: boolean
	/** The package declares `dialecte.gate.hook` (the same steps), so its hook runs the tdd step first. */
	declaredHook?: boolean
}

/**
 * A repository on `main` whose package declares the `skills` step (`npm run skills:check`) and a counting step in
 * `fast` and `full` (the hook runs the full list; with `declaredHook` it is a declared `hook` list, which also runs
 * the tdd receipts first, and those refuse working files that are not the commit); its first commit holds a source
 * `one`, its generated file `ONE` and `src/later.ts`.
 */
function createGeneratorPackage(params: GeneratorPackageParams = {}): GeneratorPackage {
	const checkCounter = createCounter()
	const laterCounter = createCounter()
	const steps: GateStep[] = [
		{ name: 'skills', run: CHECK_RUN },
		{ name: 'later', run: `echo run >> '${laterCounter}'` },
	]
	const generatorCounter = createCounter()
	const generate = params.failingGenerator
		? `echo run >> '${generatorCounter}'; echo generator broke; exit 1`
		: generateScript({ extraFile: params.extraFile === true, counter: generatorCounter })
	const packageJson: PackageJson = {
		name: 'demo',
		scripts: {
			'skills:check': checkScript(checkCounter),
			...(!params.noGenerator && { 'skills:generate': generate }),
		},
		dialecte: { gate: { fast: steps, full: steps, ...(params.declaredHook && { hook: steps }) } },
	}
	const root = createScratchRepository({
		'package.json': `${JSON.stringify(packageJson)}\n`,
		'.gitignore': 'node_modules\n',
		[SOURCE_FILE]: 'one\n',
		[GENERATED_FILE]: 'ONE\n',
		'src/later.ts': 'export {}\n',
		...(params.ciFirst && { '.github/workflows/ci.yml': CI_FIRST_WORKFLOW }),
	})
	return { root, checkCounter, generatorCounter, laterCounter }
}

/** The generated file is stale: the source changed in the working files only. */
function makeStale(root: string): void {
	writeFiles({ root, files: { [SOURCE_FILE]: 'two\n' } })
}

/** The lines of an output that start with `prefix`. */
function linesStarting(params: { output: string; prefix: string }): string[] {
	return params.output.split('\n').filter((line) => line.startsWith(params.prefix))
}

/** The paths git reports as staged: the repository's own index against HEAD. */
function stagedPathsOf(root: string): string[] {
	return git({ root, args: ['diff', '--cached', '--name-only'] })
		.split('\n')
		.filter(Boolean)
}

/** Runs git against the index file `indexFile` (absolute or relative to `root`). */
function gitWithIndex(params: { root: string; indexFile: string; args: string[] }): void {
	const result = spawnSync('git', params.args, {
		cwd: params.root,
		encoding: 'utf8',
		env: { ...process.env, GIT_INDEX_FILE: params.indexFile },
	})
	if (result.status !== 0) throw new Error(`git ${params.args.join(' ')} failed: ${result.stderr}`)
}

const EMPTY_CHECK_JOB = { steps: [], lines: [] }

/** A source whose package.json has `scripts` and the given gate lists, and no CI check job. */
function sourceOf(params: {
	scripts: Record<string, string>
	gate?: NonNullable<PackageJson['dialecte']>['gate']
}): GateSource {
	return {
		packageJson: {
			name: 'demo',
			scripts: params.scripts,
			...(params.gate && { dialecte: { gate: params.gate } }),
		},
		checkJob: EMPTY_CHECK_JOB,
	}
}

const BOTH_SCRIPTS = { 'skills:check': 'true', 'skills:generate': 'true' }
const SKILLS_STEP: GateStep = { name: 'skills', run: CHECK_RUN }

describe('the resolution attaches the generator', () => {
	it.each<{ label: string; source: GateSource; generators: Record<string, string | undefined> }>([
		{
			label: 'a step running npm run skills:check, the package has skills:generate → its generator',
			source: sourceOf({ scripts: BOTH_SCRIPTS, gate: { fast: [SKILLS_STEP] } }),
			generators: { skills: GENERATE_RUN },
		},
		{
			label: 'the namespace is whatever <ns>:check names (docs:check, docs:generate)',
			source: sourceOf({
				scripts: { 'docs:check': 'true', 'docs:generate': 'true' },
				gate: { fast: [{ name: 'docs', run: 'npm run docs:check' }] },
			}),
			generators: { docs: 'npm run docs:generate' },
		},
		{
			label:
				'a generator written in package.json is never read: none without the script, the resolved one with it',
			source: sourceOf({
				scripts: { 'skills:check': 'true' },
				gate: { fast: [{ ...SKILLS_STEP, generator: 'rm -rf node_modules' }] },
			}),
			generators: { skills: undefined },
		},
		{
			label:
				'a default list holds a skills step: the generator is attached to it as to a declared one',
			source: sourceOf({ scripts: { ...BOTH_SCRIPTS, check: 'true', build: 'true' } }),
			generators: { skills: GENERATE_RUN },
		},
	])('gate --fast: $label', ({ source, generators }) => {
		expect(
			Object.fromEntries(
				resolveGateSteps({ source, mode: 'fast' })
					.filter((step) => step.name in generators)
					.map((step) => [step.name, step.generator]),
			),
		).toEqual(generators)
	})

	it.each<{
		label: string
		source: GateSource
		marks: { optedOut: string | undefined; unwired: boolean | undefined; generator: undefined }
	}>([
		{
			label: 'a default step opted out by dialecte.gate.skip',
			source: sourceOf({
				scripts: { 'skills:generate': 'true', check: 'true', build: 'true' },
				gate: { skip: { skills: 'not for this package' } },
			}),
			marks: { optedOut: 'not for this package', unwired: undefined, generator: undefined },
		},
		{
			label: 'a step whose npm script the package lacks (unwired) though it has the generator',
			source: sourceOf({
				scripts: { 'skills:generate': 'true' },
				gate: { fast: [SKILLS_STEP] },
			}),
			marks: { optedOut: undefined, unwired: true, generator: undefined },
		},
	])(
		'gate --fast: $label → no generator, so <ns>:generate runs for no check the list skips',
		({ source, marks }) => {
			expect(
				resolveGateSteps({ source, mode: 'fast' })
					.filter((step) => step.name === 'skills')
					.map((step) => ({
						optedOut: step.optedOut,
						unwired: step.unwired,
						generator: step.generator,
					})),
			).toEqual([marks])
		},
	)

	it.each<{ label: string; gate: NonNullable<PackageJson['dialecte']>['gate'] }>([
		{ label: 'a declared hook list', gate: { hook: [SKILLS_STEP] } },
		{ label: 'no hook list (the full list)', gate: { full: [SKILLS_STEP] } },
	])('the hook steps, $label → the step gets its generator', ({ gate }) => {
		const source = sourceOf({ scripts: BOTH_SCRIPTS, gate })

		expect(resolveHookSteps({ source }).map((step) => [step.name, step.generator])).toContainEqual([
			'skills',
			GENERATE_RUN,
		])
	})

	it('a step derived from the CI check job (npm run skills:check) gets its generator too', () => {
		const source: GateSource = {
			packageJson: sourceOf({ scripts: BOTH_SCRIPTS, gate: { fast: [] } }).packageJson,
			checkJob: { steps: [{ name: 'skills:check', run: CHECK_RUN }], lines: [] },
		}

		expect(
			resolveGateSteps({ source, mode: 'fast' }).map((step) => [step.name, step.generator]),
		).toEqual([['skills:check', GENERATE_RUN]])
	})
})

describe(
	'gate --fast: the generator runs before the key',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('a stale generated file → regenerated, named on a generated line after the hygiene and the tdd step and before the step, the check passes on the regenerated file, the source dirty before is not named', async () => {
			const { root, checkCounter } = createGeneratorPackage()
			makeStale(root)

			const result = await runGateIn({ cwd: root, argv: [] })

			const lines = result.output.split('\n')
			const hygiene = lines.findIndex((line) => /^(ok|skip) +hygiene\b/.test(line))
			const tdd = lines.findIndex((line) => /^(ok|skip|--) +tdd\b/.test(line))
			const generated = lines.findIndex((line) => line.startsWith('generated:'))
			const step = lines.findIndex((line) => /^ok +skills\b/.test(line))
			expect({
				exitCode: result.exitCode,
				generatedLines: linesStarting({ output: result.output, prefix: 'generated:' }),
				allFound: [hygiene, tdd, generated, step].map((index) => index >= 0),
				order: [hygiene < generated, tdd < generated, generated < step],
				checkRuns: countRuns(checkCounter),
			}).toEqual({
				exitCode: 0,
				generatedLines: [`generated: ${GENERATED_FILE}`],
				allFound: [true, true, true, true],
				order: [true, true, true],
				checkRuns: 1,
			})
		})

		it('the run is recorded on the regenerated tree, and the same tree again answers reused with nothing changed', async () => {
			const { root, checkCounter } = createGeneratorPackage()
			makeStale(root)
			await runGateIn({ cwd: root, argv: [] })
			const record = readRecordFile<GateRecord>({ root, name: FAST_RECORD_FILE })

			const second = await runGateIn({ cwd: root, argv: [] })

			expect({
				recordedTree: record?.key?.tree === treeOfWorkingFiles(root),
				generatedLines: linesStarting({ output: second.output, prefix: 'generated:' }),
				reused: second.output.includes('reused:'),
				checkRuns: countRuns(checkCounter),
			}).toEqual({
				recordedTree: true,
				generatedLines: ['generated: nothing changed'],
				reused: true,
				checkRuns: 1,
			})
		})

		it.each<{
			label: string
			params: GeneratorPackageParams
			prepare: (root: string) => void
			line: RegExp
		}>([
			{
				label: 'a generator that changes nothing → generated: nothing changed',
				params: {},
				prepare: () => undefined,
				line: /^generated: nothing changed$/,
			},
			{
				label: 'a newly created generated file is named with the changed one',
				params: { extraFile: true },
				prepare: makeStale,
				line: /^generated: .*skills\/extra\.json/,
			},
		])('$label', async ({ params, prepare, line }) => {
			const { root } = createGeneratorPackage(params)
			prepare(root)

			const result = await runGateIn({ cwd: root, argv: [] })

			expect({
				exitCode: result.exitCode,
				matches: linesStarting({ output: result.output, prefix: 'generated:' }).map((each) =>
					line.test(each),
				),
			}).toEqual({ exitCode: 0, matches: [true] })
		})

		it('a failing generator → the gate fails with its output, no step run', async () => {
			const { root, checkCounter, laterCounter } = createGeneratorPackage({
				failingGenerator: true,
			})
			makeStale(root)

			const result = await runGateIn({ cwd: root, argv: [] })

			expect({
				exitCode: result.exitCode,
				printsOutput: result.output.includes('generator broke'),
				checkRuns: countRuns(checkCounter),
				laterRuns: countRuns(laterCounter),
			}).toEqual({ exitCode: 1, printsOutput: true, checkRuns: 0, laterRuns: 0 })
		})

		it('a package with no skills:generate script → the check alone: no generated line, the check fails on the stale file', async () => {
			const { root, checkCounter } = createGeneratorPackage({ noGenerator: true })
			makeStale(root)

			const result = await runGateIn({ cwd: root, argv: [] })

			expect({
				exitCode: result.exitCode,
				generatedLines: linesStarting({ output: result.output, prefix: 'generated:' }),
				checkRuns: countRuns(checkCounter),
			}).toEqual({ exitCode: 1, generatedLines: [], checkRuns: 1 })
		})

		it('the gate writes nothing to the index', async () => {
			const { root, generatorCounter } = createGeneratorPackage({ extraFile: true })
			makeStale(root)
			const before = indexTreeOf({ root })

			await runGateIn({ cwd: root, argv: [] })

			expect({
				generatorRuns: countRuns(generatorCounter),
				tree: indexTreeOf({ root }),
				staged: stagedPathsOf(root),
			}).toEqual({ generatorRuns: 1, tree: before, staged: [] })
		})
	},
)

describe(
	'gate --hook in a CI-first repository: the commit holds the whole tree',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('a stale generated file in the working files → the step fails naming the paths, the check not run, the index untouched', async () => {
			const { root, checkCounter } = createGeneratorPackage({ ciFirst: true })
			makeStale(root)
			const before = indexTreeOf({ root })

			const result = await runHookIn({ cwd: root })

			const failure = linesStarting({ output: result.output, prefix: 'skills:generate' }).join('\n')
			expect({
				exitCode: result.exitCode,
				names: [
					failure.includes('skills:generate: the commit must hold the working tree: stage'),
					failure.includes(GENERATED_FILE),
					failure.includes(SOURCE_FILE),
				],
				checkRuns: countRuns(checkCounter),
				index: indexTreeOf({ root }) === before,
			}).toEqual({ exitCode: 1, names: [true, true, true], checkRuns: 0, index: true })
		})

		it('a file regenerated earlier and never staged (the generator then changes nothing) → fails naming it', async () => {
			const { root, checkCounter, generatorCounter } = createGeneratorPackage({ ciFirst: true })
			writeFiles({ root, files: { [SOURCE_FILE]: 'two\n', [GENERATED_FILE]: 'TWO\n' } })

			const result = await runHookIn({ cwd: root })

			expect({
				exitCode: result.exitCode,
				namesFile: result.output.includes(
					`skills:generate: the commit must hold the working tree: stage ${GENERATED_FILE}`,
				),
				generatorRuns: countRuns(generatorCounter),
				checkRuns: countRuns(checkCounter),
			}).toEqual({ exitCode: 1, namesFile: true, generatorRuns: 1, checkRuns: 0 })
		})

		it('an untracked generated file the generator creates → fails naming it, the check not run', async () => {
			const { root, checkCounter } = createGeneratorPackage({ ciFirst: true, extraFile: true })
			writeFiles({
				root,
				files: {
					[SOURCE_FILE]: 'two\n',
					[GENERATED_FILE]: 'TWO\n',
					'node_modules/x/index.js': '1\n',
				},
			})
			git({ root, args: ['add', '-A'] })

			const result = await runHookIn({ cwd: root })

			const failure = linesStarting({ output: result.output, prefix: 'skills:generate' }).join('\n')
			expect({
				exitCode: result.exitCode,
				names: [
					failure.includes('the commit must hold the working tree: stage skills/extra.json'),
					failure.includes('node_modules'),
				],
				checkRuns: countRuns(checkCounter),
			}).toEqual({ exitCode: 1, names: [true, false], checkRuns: 0 })
		})

		it('a declared hook list whose working files are the commit (tdd step skips) → the generator runs after it and its step fails naming the generated file, the check not run', async () => {
			const { root, checkCounter } = createGeneratorPackage({ ciFirst: true, declaredHook: true })
			makeStale(root)
			git({ root, args: ['add', SOURCE_FILE] })

			const result = await runHookIn({ cwd: root })

			const failure = linesStarting({ output: result.output, prefix: 'skills:generate' }).join('\n')
			expect({
				exitCode: result.exitCode,
				names: failure.includes(`the commit must hold the working tree: stage ${GENERATED_FILE}`),
				tddFailed: result.output.includes('FAIL  tdd'),
				checkRuns: countRuns(checkCounter),
			}).toEqual({ exitCode: 1, names: true, tddFailed: false, checkRuns: 0 })
		})

		it('the working tree equal to the index (all staged, the generated file current) → the hook passes and the check runs', async () => {
			const { root, checkCounter, generatorCounter } = createGeneratorPackage({ ciFirst: true })
			writeFiles({ root, files: { [SOURCE_FILE]: 'two\n', [GENERATED_FILE]: 'TWO\n' } })
			git({ root, args: ['add', '-A'] })

			const result = await runHookIn({ cwd: root })

			expect({
				exitCode: result.exitCode,
				generatorRuns: countRuns(generatorCounter),
				checkRuns: countRuns(checkCounter),
			}).toEqual({ exitCode: 0, generatorRuns: 1, checkRuns: 1 })
		})

		it('judged against the index git hands the hook: a commit -a style index holding the change passes while the repository index does not hold it', async () => {
			const { root, checkCounter, generatorCounter } = createGeneratorPackage({ ciFirst: true })
			writeFiles({ root, files: { [SOURCE_FILE]: 'two\n', [GENERATED_FILE]: 'TWO\n' } })
			const indexFile = join('.git', 'commit-index')
			createIndexFile({ root, path: indexFile })
			gitWithIndex({ root, indexFile, args: ['add', '-A'] })

			const result = await runHookIn({ cwd: root, indexFile })

			expect({
				exitCode: result.exitCode,
				generatorRuns: countRuns(generatorCounter),
				checkRuns: countRuns(checkCounter),
				repositoryIndexStaged: stagedPathsOf(root),
			}).toEqual({ exitCode: 0, generatorRuns: 1, checkRuns: 1, repositoryIndexStaged: [] })
		})
	},
)

describe(
	'gate --hook in a hand-over repository: only what the generator rewrote',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('a generator that rewrites a file → the step fails naming it, the check not run', async () => {
			const { root, checkCounter } = createGeneratorPackage()
			makeStale(root)
			git({ root, args: ['add', SOURCE_FILE] })

			const result = await runHookIn({ cwd: root })

			expect({
				exitCode: result.exitCode,
				names: result.output.includes(`skills:generate rewrote ${GENERATED_FILE}`),
				checkRuns: countRuns(checkCounter),
			}).toEqual({ exitCode: 1, names: true, checkRuns: 0 })
		})

		it('later lots files left unstaged and a generator that changes nothing → the hook passes and the check runs', async () => {
			const { root, checkCounter, generatorCounter } = createGeneratorPackage()
			writeFiles({ root, files: { 'src/later.ts': 'export const later = 1\n' } })

			const result = await runHookIn({ cwd: root })

			expect({
				exitCode: result.exitCode,
				generatorRuns: countRuns(generatorCounter),
				checkRuns: countRuns(checkCounter),
				generateLines: linesStarting({ output: result.output, prefix: 'skills:generate' }),
			}).toEqual({ exitCode: 0, generatorRuns: 1, checkRuns: 1, generateLines: [] })
		})

		it('a failing generator → the hook fails with its output, no step run', async () => {
			const { root, checkCounter, laterCounter } = createGeneratorPackage({
				failingGenerator: true,
			})

			const result = await runHookIn({ cwd: root })

			expect({
				exitCode: result.exitCode,
				printsOutput: result.output.includes('generator broke'),
				runs: [countRuns(checkCounter), countRuns(laterCounter)],
			}).toEqual({ exitCode: 1, printsOutput: true, runs: [0, 0] })
		})
	},
)
