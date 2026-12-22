/**
 * `gate --hook`'s tdd step proves the working files, so it refuses a commit that does not hold them: a partial
 * commit leaving an edit on disk, an unstaged edit or deletion. It names the paths and the route (stage them, or
 * set them aside by hand). A change made before the red and staged after the green, and a declared generated doc
 * left unstaged, are not refused.
 */
import { spawnSync } from 'node:child_process'
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { runHookIn } from '../../test/gate-hook.ts'
import { redThenGreen } from '../../test/hook-tdd-package.ts'
import { countingStep, countRuns, createCounter } from '../../test/scratch-checks.ts'
import { git, isolateGitConfig, temporaryFolder } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { GateStep } from '../lib/gate/gate-config.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A production file and a generated doc the package holds at its base. */
const OTHER_FILE = 'src/other.ts'
const GENERATED_DOC = 'doc/api.md'

/** The first line of a hook that found the receipts of the one case proven. */
const PROVEN_LINE = 'ok    tdd  1 case(s) of the change: 1 red then green'

/** The route a refusal names. */
const ROUTE_HINT = 'the receipts prove the working files: stage them, or set them aside by hand'

/** The state of a package once a row's change is made, and the index the commit hands the hook, if its own. */
type Prepared = { indexFile?: string }

/** A package with `OTHER_FILE` and `GENERATED_DOC` at its base, `GENERATED_DOC` declared generated. */
function commitPackage(): { root: string; counter: string } {
	const counter = createCounter()
	const check: GateStep = countingStep({ counter, name: 'check' })
	const root = createVitestPackage({
		files: { [OTHER_FILE]: 'export const OTHER = 1\n', [GENERATED_DOC]: '# api\n' },
		dialecte: { gate: { full: [check], hook: [check] }, generatedDocs: [GENERATED_DOC] },
	})
	return { root, counter }
}

/**
 * The temporary index git builds for `git commit -- <paths>`: HEAD, then `paths` from the disk, in a folder outside
 * the repository. Returns its path.
 */
function partialIndexOf(params: { root: string; paths: string[] }): string {
	const indexFile = join(temporaryFolder('dialecte-partial-index-'), 'index')
	function run(args: string[]): void {
		const result = spawnSync('git', args, {
			cwd: params.root,
			encoding: 'utf8',
			env: { ...process.env, GIT_INDEX_FILE: indexFile },
		})
		if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${result.stderr}`)
	}
	run(['read-tree', 'HEAD'])
	run(['update-index', '--add', ...params.paths])
	return indexFile
}

/** What a refused commit prints, naming `paths`. */
function refusalOf(paths: string): string[] {
	return [
		`FAIL  tdd  the working files are not the commit: ${paths}`,
		'gate --hook: failed at tdd',
		'--- last lines of tdd ---',
		ROUTE_HINT,
	]
}

type RefusedRow = {
	title: string
	prepare: (root: string) => Promise<Prepared>
	paths: string
}

const REFUSED: RefusedRow[] = [
	{
		title: 'a partial commit leaving a production edit on disk → FAIL tdd naming it, the route',
		prepare: async (root) => {
			await redThenGreen(root)
			writeFileSync(join(root, OTHER_FILE), 'export const OTHER = 2\n')
			return { indexFile: partialIndexOf({ root, paths: ['src/add.ts', 'src/add.test.ts'] }) }
		},
		paths: OTHER_FILE,
	},
	{
		title: 'an unstaged production edit → FAIL tdd naming it, the route',
		prepare: async (root) => {
			await redThenGreen(root)
			writeFileSync(join(root, 'src/add.ts'), 'export const ADD = 2\n')
			return {}
		},
		paths: 'src/add.ts',
	},
	{
		title: 'an unstaged production deletion → FAIL tdd naming it, the route',
		prepare: async (root) => {
			await redThenGreen(root)
			rmSync(join(root, OTHER_FILE))
			return {}
		},
		paths: OTHER_FILE,
	},
]

describe('gate --hook: the commit check refuses what the commit does not hold', () => {
	it.each(REFUSED)(
		'$title',
		async ({ prepare, paths }) => {
			isolateGitConfig()
			const { root, counter } = commitPackage()
			const { indexFile } = await prepare(root)

			const result = await runHookIn({ cwd: root, indexFile })

			expect({
				exitCode: result.exitCode,
				lines: result.output.split('\n'),
				declared: countRuns(counter),
			}).toEqual({ exitCode: 1, lines: refusalOf(paths), declared: 0 })
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)
})

type AllowedRow = {
	title: string
	prepare: (root: string) => Promise<void>
}

const ALLOWED: AllowedRow[] = [
	{
		title: 'a change fully staged → ok tdd, the declared step runs',
		prepare: async (root) => {
			await redThenGreen(root)
		},
	},
	{
		title: 'a git rm made before the red, staged → ok tdd, the declared step runs',
		prepare: async (root) => {
			git({ root, args: ['rm', '-q', OTHER_FILE] })
			await redThenGreen(root)
		},
	},
	{
		title: 'a git mv made before the red, staged → ok tdd, the declared step runs',
		prepare: async (root) => {
			git({ root, args: ['mv', OTHER_FILE, 'src/moved.ts'] })
			await redThenGreen(root)
		},
	},
	{
		title: 'a declared generated doc edited, not staged → ignored: ok tdd, the declared step runs',
		prepare: async (root) => {
			await redThenGreen(root)
			writeFileSync(join(root, GENERATED_DOC), '# api, edited\n')
		},
	},
]

describe('gate --hook: the commit check lets through what the commit holds or does not read', () => {
	it.each(ALLOWED)(
		'$title',
		async ({ prepare }) => {
			isolateGitConfig()
			const { root, counter } = commitPackage()
			await prepare(root)

			const result = await runHookIn({ cwd: root })

			expect({
				exitCode: result.exitCode,
				first: result.output.split('\n')[0],
				declared: countRuns(counter),
			}).toEqual({ exitCode: 0, first: PROVEN_LINE, declared: 1 })
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)
})
