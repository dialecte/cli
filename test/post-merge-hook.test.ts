/**
 * The repository's husky `post-merge` hook (and `post-rewrite` after a rebase): a merge in the main checkout (`git pull`,
 * `lot close`'s fast-forward) runs a plain `npm run build` when the checkout has a `dist/`, so `node dist/cli.js` never
 * reads the store with old code. The build swaps `dist/` in itself; the hook makes no swap of its own.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { SCRATCH_REPOSITORY_TIMEOUT } from './scratch-checks.constants.ts'
import { createScratchRepository, git, temporaryFolder } from './scratch-repository.ts'

import { describe, expect, it } from 'vitest'

const HOOKS = join(import.meta.dirname, '..', '.husky')

/** The file the build writes the arguments it was given into. */
const ARGUMENTS_FILE = 'build-arguments.txt'

/** A build that notes its arguments, then writes `dist/built.txt`, or fails when asked. */
function buildScript(failing: boolean): string {
	const steps = [
		"const fs = require('node:fs')",
		`fs.writeFileSync('${ARGUMENTS_FILE}', process.argv.slice(1).join(' '))`,
		failing
			? 'process.exit(3)'
			: "fs.mkdirSync('dist', { recursive: true }); fs.writeFileSync('dist/built.txt', 'built')",
	]
	// `--` ends node's options: an argument npm appends reaches the script
	return `node -e "${steps.join('; ')}" --`
}

/** A checkout whose build script is `buildScript`; `dist/` holding `old.txt` made when asked. */
function checkoutWith(params: { dist: boolean; failingBuild?: boolean }): string {
	const root = createScratchRepository({
		'package.json': `${JSON.stringify({ name: 'demo', scripts: { build: buildScript(params.failingBuild === true) } })}\n`,
	})
	if (params.dist) {
		mkdirSync(join(root, 'dist'))
		writeFileSync(join(root, 'dist', 'old.txt'), 'old')
	}
	return root
}

/** Runs the hook `hook` (`post-merge` by default) in `cwd` as git runs it, with `argument`; its exit code and stderr. */
function runHookOf(params: { cwd: string; hook?: string; argument?: string }): {
	exitCode: number | null
	stderr: string
} {
	const run = spawnSync('sh', [join(HOOKS, params.hook ?? 'post-merge'), params.argument ?? '0'], {
		cwd: params.cwd,
		encoding: 'utf8',
	})
	return { exitCode: run.status, stderr: run.stderr }
}

/** What `dist/` of `root` holds: the new build's file, the old one's. */
function distOf(root: string): { built: boolean; old: boolean } {
	return {
		built: existsSync(join(root, 'dist', 'built.txt')),
		old: existsSync(join(root, 'dist', 'old.txt')),
	}
}

/** The arguments the build of `root` was given; undefined when nothing was built. */
function buildArgumentsOf(root: string): string | undefined {
	const file = join(root, ARGUMENTS_FILE)
	return existsSync(file) ? readFileSync(file, 'utf8') : undefined
}

describe('the post-merge hook', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('a merge in the main checkout holding dist/ → a plain npm run build, no swap of its own', () => {
		const root = checkoutWith({ dist: true })

		const { exitCode } = runHookOf({ cwd: root })

		expect({ exitCode, args: buildArgumentsOf(root), dist: distOf(root) }).toEqual({
			exitCode: 0,
			args: '',
			dist: { built: true, old: true },
		})
	})

	it('a merge in the main checkout whose build fails → the merge not failed, one line saying so', () => {
		const root = checkoutWith({ dist: true, failingBuild: true })

		const { exitCode, stderr } = runHookOf({ cwd: root })

		expect({
			exitCode,
			args: buildArgumentsOf(root),
			dist: distOf(root),
			said: stderr.split('\n').filter((line) => line !== '' && !line.includes('rebuilding')),
		}).toEqual({
			exitCode: 0,
			args: '',
			dist: { built: false, old: true },
			said: [
				'post-merge: dist/ not rebuilt (npm run build failed), kept as it was: run npm run build yourself',
			],
		})
	})

	it('a merge in a linked worktree holding dist/ → nothing built', () => {
		const root = checkoutWith({ dist: false })
		const linked = join(temporaryFolder('dialecte-linked-'), 'linked')
		git({ root, args: ['worktree', 'add', '-q', '-b', 'feat/linked', linked] })
		mkdirSync(join(linked, 'dist'))

		const { exitCode } = runHookOf({ cwd: linked })

		expect({ exitCode, dist: distOf(linked) }).toEqual({
			exitCode: 0,
			dist: { built: false, old: false },
		})
	})

	it('a merge in a main checkout without dist/ → nothing built', () => {
		const root = checkoutWith({ dist: false })

		const { exitCode } = runHookOf({ cwd: root })

		expect({ exitCode, dist: existsSync(join(root, 'dist')) }).toEqual({ exitCode: 0, dist: false })
	})

	it('a real fast-forward merge in the main checkout, git running the hook → dist/ rebuilt', () => {
		const root = checkoutWith({ dist: true })
		const hooks = temporaryFolder('dialecte-hooks-')
		writeFileSync(
			join(hooks, 'post-merge'),
			`#!/bin/sh\nexec sh '${join(HOOKS, 'post-merge')}' "$@"\n`,
			{
				mode: 0o755,
			},
		)
		git({ root, args: ['config', 'core.hooksPath', hooks] })
		git({ root, args: ['switch', '-q', '-c', 'feat/next'] })
		git({ root, args: ['commit', '-q', '--allow-empty', '-m', 'chore: next'] })
		git({ root, args: ['switch', '-q', 'main'] })

		git({ root, args: ['merge', '-q', '--ff-only', 'feat/next'] })

		expect({ args: buildArgumentsOf(root), dist: distOf(root) }).toEqual({
			args: '',
			dist: { built: true, old: true },
		})
	})

	it('a rebase rewriting the main checkout (git pull --rebase) holding dist/ → a plain npm run build', () => {
		const root = checkoutWith({ dist: true })

		const { exitCode } = runHookOf({ cwd: root, hook: 'post-rewrite', argument: 'rebase' })

		expect({ exitCode, args: buildArgumentsOf(root), dist: distOf(root) }).toEqual({
			exitCode: 0,
			args: '',
			dist: { built: true, old: true },
		})
	})

	it('an amend in the main checkout holding dist/ → nothing built', () => {
		const root = checkoutWith({ dist: true })

		const { exitCode } = runHookOf({ cwd: root, hook: 'post-rewrite', argument: 'amend' })

		expect({ exitCode, dist: distOf(root) }).toEqual({
			exitCode: 0,
			dist: { built: false, old: true },
		})
	})
})
