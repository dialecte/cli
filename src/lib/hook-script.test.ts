import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'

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
	COMMIT_MSG_HOOK_FILE,
	COMMIT_MSG_JUDGE_ARGUMENTS,
	COMMIT_MSG_MERGE_LINE,
	CWD_FILE,
	HOOK_FILE,
	JUDGE_ARGUMENTS,
	MAIN_BUILD_EXIT,
	RECORD_FILE,
	TEST_HOOK_COMMAND,
} from './hook-script.constants.ts'

import { describe, expect, it } from 'vitest'

const REPOSITORY_ROOT = join(import.meta.dirname, '..', '..')

/** A node script that writes its arguments and its working folder beside itself and exits with `exit`. */
function standInCli(params: { exit: number }): string {
	return [
		"import { writeFileSync } from 'node:fs'",
		"import { dirname, join } from 'node:path'",
		`writeFileSync(join(dirname(process.argv[1]), '${RECORD_FILE}'), process.argv.slice(2).join(' '))`,
		`writeFileSync(join(dirname(process.argv[1]), '${CWD_FILE}'), process.cwd())`,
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
function runHook(params: { folder: string; judge?: string; ceiling?: string }) {
	const env = cleanEnvironment({
		...(params.judge !== undefined && { judge: params.judge }),
	})
	if (params.ceiling !== undefined) env.GIT_CEILING_DIRECTORIES = params.ceiling
	return spawnSync('sh', [join(REPOSITORY_ROOT, HOOK_FILE)], {
		cwd: params.folder,
		encoding: 'utf8',
		env,
	})
}

/** Runs the repository's commit-msg hook with `sh` in `folder`, handed `messageFile` as git hands it. */
function runCommitMsgHook(params: { folder: string; messageFile: string; judge?: string }) {
	return spawnSync('sh', [join(REPOSITORY_ROOT, COMMIT_MSG_HOOK_FILE), params.messageFile], {
		cwd: params.folder,
		encoding: 'utf8',
		env: cleanEnvironment({ ...(params.judge !== undefined && { judge: params.judge }) }),
	})
}

/** The lines of a hook file between the line `after` names (exclusive; the first line when undefined) and `exec`. */
function judgePreambleOf(params: { file: string; after?: string }): string[] {
	const lines = readFileSync(join(REPOSITORY_ROOT, params.file), 'utf8').split('\n')
	const start = params.after === undefined ? -1 : lines.indexOf(params.after)
	const end = lines.findIndex((line) => line.startsWith('exec '))
	return lines.slice(start + 1, end)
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
		expect(readFileSync(join(main, 'dist', CWD_FILE), 'utf8')).toBe(realpathSync(linked))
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

	it('a judge named in the environment that does not exist -> the hook exits 1 naming the judge variable, no cli run', () => {
		const { main, linked } = mainAndWorktree({
			mainFiles: { 'dist/cli.js': standInCli({ exit: MAIN_BUILD_EXIT }) },
		})
		const judgeFolder = temporaryFolder('dialecte-judge-')
		const result = runHook({
			folder: linked,
			judge: join(judgeFolder, 'missing-cli.js'),
		})
		expect(result.status).toBe(1)
		expect(result.stderr).toContain(HOOK_JUDGE_VARIABLE)
		expect(result.stderr).not.toContain(BUILD_ROUTE)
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

	it('a folder outside any git repository holding a cli build -> the hook exits 1 and runs no cli', () => {
		const folder = temporaryFolder('dialecte-no-repository-')
		writeFiles({ root: folder, files: { 'dist/cli.js': standInCli({ exit: 0 }) } })
		const result = runHook({ folder, ceiling: dirname(folder) })
		expect(result.status).toBe(1)
		expect(recordOf(join(folder, 'dist'))).toBeUndefined()
	})
})

describe('commit-msg hook script', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it("the judge preamble after the merge line -> the very lines of the pre-commit hook's own", () => {
		const preCommit = judgePreambleOf({ file: HOOK_FILE }).filter((line) => !line.startsWith('#'))
		const commitMsg = judgePreambleOf({
			file: COMMIT_MSG_HOOK_FILE,
			after: COMMIT_MSG_MERGE_LINE,
		}).filter((line) => !line.startsWith('#'))

		expect(commitMsg).toEqual(preCommit)
	})

	it('a merge in progress and no build anywhere -> the hook exits 0 before it looks for one', () => {
		const { linked } = mainAndWorktree({})
		const gitDirectory = git({ root: linked, args: ['rev-parse', '--absolute-git-dir'] }).trim()
		writeFiles({ root: gitDirectory, files: { MERGE_HEAD: 'a\n' } })

		const result = runCommitMsgHook({ folder: linked, messageFile: join(linked, 'MSG') })

		expect(result.status).toBe(0)
		expect(`${result.stdout}${result.stderr}`).toBe('')
	})

	it("a commit in a worktree with no judge named -> the hook runs the main checkout's build with gate --commit-msg <file>, its exit the commit's", () => {
		const { main, linked } = mainAndWorktree({
			mainFiles: { 'dist/cli.js': standInCli({ exit: MAIN_BUILD_EXIT }) },
		})
		const messageFile = join(linked, 'MSG')

		const result = runCommitMsgHook({ folder: linked, messageFile })

		expect(result.status).toBe(MAIN_BUILD_EXIT)
		expect(recordOf(join(main, 'dist'))).toBe(`${COMMIT_MSG_JUDGE_ARGUMENTS} ${messageFile}`)
	})

	it('a judge named in the environment that does not exist -> the hook exits 1 naming the judge variable, no cli run', () => {
		const { main, linked } = mainAndWorktree({
			mainFiles: { 'dist/cli.js': standInCli({ exit: MAIN_BUILD_EXIT }) },
		})
		const judgeFolder = temporaryFolder('dialecte-judge-')

		const result = runCommitMsgHook({
			folder: linked,
			messageFile: join(linked, 'MSG'),
			judge: join(judgeFolder, 'missing-cli.js'),
		})

		expect(result.status).toBe(1)
		expect(result.stderr).toContain(HOOK_JUDGE_VARIABLE)
		expect(recordOf(join(main, 'dist'))).toBeUndefined()
	})

	it('no build in the main checkout and no judge named -> the hook exits 1 naming the build command, no cli run', () => {
		const { linked } = mainAndWorktree({})
		writeFiles({ root: linked, files: { 'dist/cli.js': standInCli({ exit: 0 }) } })

		const result = runCommitMsgHook({ folder: linked, messageFile: join(linked, 'MSG') })

		expect(result.status).toBe(1)
		expect(`${result.stdout}${result.stderr}`).toContain(BUILD_ROUTE)
		expect(recordOf(join(linked, 'dist'))).toBeUndefined()
	})
})
