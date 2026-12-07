import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import {
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { REPOSITORY_ENVIRONMENT_VARIABLES } from './git-environment.constants.ts'
import { HOOK_JUDGE_VARIABLE } from './hook-judge.constants.ts'
import {
	BUILD_ROUTE,
	HOOK_FILE,
	JUDGE_ARGUMENTS,
	MAIN_BUILD_EXIT,
	RECORD_FILE,
	TEST_HOOK_COMMAND,
} from './hook-script.constants.ts'

import { describe, expect, it } from 'vitest'

const REPOSITORY_ROOT = join(import.meta.dirname, '..', '..')

/** A node script that writes its arguments to `record` beside it and exits with `exit`. */
function standInCli(params: { exit: number }): string {
	return [
		"import { writeFileSync } from 'node:fs'",
		"import { dirname, join } from 'node:path'",
		`writeFileSync(join(dirname(process.argv[1]), '${RECORD_FILE}'), process.argv.slice(2).join(' '))`,
		`process.exit(${params.exit})`,
		'',
	].join('\n')
}

/** The environment of a spawned process: this one's, with no git variable and no judge unless `judge` names one. */
function cleanEnvironment(params: { judge?: string }): NodeJS.ProcessEnv {
	const environment = { ...process.env }
	for (const name of REPOSITORY_ENVIRONMENT_VARIABLES) delete environment[name]
	delete environment[HOOK_JUDGE_VARIABLE]
	if (params.judge !== undefined) environment[HOOK_JUDGE_VARIABLE] = params.judge
	return environment
}

/** A scratch main checkout with a linked worktree; `mainFiles` land in the main checkout. */
function mainAndWorktree(params: { mainFiles?: Record<string, string> }): {
	main: string
	linked: string
} {
	const main = createScratchRepository()
	const linked = join(temporaryFolder('dialecte-linked-'), 'linked')
	git({ root: main, args: ['worktree', 'add', '-q', '-b', 'linked', linked] })
	if (params.mainFiles) writeFiles({ root: main, files: params.mainFiles })
	return { main, linked }
}

/** Runs the repository's commit hook with `sh` in `folder`. */
function runHook(params: { folder: string; judge?: string }) {
	return spawnSync('sh', [join(REPOSITORY_ROOT, HOOK_FILE)], {
		cwd: params.folder,
		encoding: 'utf8',
		env: cleanEnvironment({
			...(params.judge !== undefined && { judge: params.judge }),
		}),
	})
}

function recordOf(folder: string): string | undefined {
	const file = join(folder, RECORD_FILE)
	return existsSync(file) ? readFileSync(file, 'utf8') : undefined
}

describe('commit hook script', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it("a commit in a worktree with no judge named -> the hook runs the main checkout's build with gate --hook, its exit the commit's", () => {
		const { main, linked } = mainAndWorktree({
			mainFiles: { 'dist/cli.js': standInCli({ exit: MAIN_BUILD_EXIT }) },
		})
		const result = runHook({ folder: linked })
		expect(result.status).toBe(MAIN_BUILD_EXIT)
		expect(recordOf(join(main, 'dist'))).toBe(JUDGE_ARGUMENTS)
	})

	it('a judge named in the environment -> the hook runs that cli with gate --hook', () => {
		const { main, linked } = mainAndWorktree({
			mainFiles: { 'dist/cli.js': standInCli({ exit: MAIN_BUILD_EXIT }) },
		})
		const judgeFolder = temporaryFolder('dialecte-judge-')
		writeFiles({
			root: judgeFolder,
			files: { 'cli.js': standInCli({ exit: 0 }) },
		})
		const result = runHook({
			folder: linked,
			judge: join(judgeFolder, 'cli.js'),
		})
		expect(result.status).toBe(0)
		expect(recordOf(judgeFolder)).toBe(JUDGE_ARGUMENTS)
		expect(recordOf(join(main, 'dist'))).toBeUndefined()
	})

	it('no build in the main checkout and no judge named -> the hook exits 1 naming the build command, no cli run', () => {
		const { linked } = mainAndWorktree({})
		writeFiles({ root: linked, files: { 'dist/cli.js': standInCli({ exit: 0 }) } })
		const result = runHook({ folder: linked })
		const output = `${result.stdout}${result.stderr}`
		expect(result.status).toBe(1)
		expect(output).toContain(BUILD_ROUTE)
		expect(output).not.toContain('MODULE_NOT_FOUND')
		expect(recordOf(join(linked, 'dist'))).toBeUndefined()
	})

	it('the test:hook script -> the same command as the commit hook', () => {
		const packageJson = JSON.parse(readFileSync(join(REPOSITORY_ROOT, 'package.json'), 'utf8'))
		expect(packageJson.scripts['test:hook']).toBe(TEST_HOOK_COMMAND)
	})
})
