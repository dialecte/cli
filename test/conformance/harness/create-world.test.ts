/** The scratch world: its brief passes a dry-run start, and its processes write nowhere else. */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { delimiter, join, sep } from 'node:path'

import { runCliProcess } from '../../forged-cli-run.ts'
import { git, temporaryFolder } from '../../scratch-repository.ts'
import { createWorld } from './create-world.ts'

import { describe, expect, it } from 'vitest'

/**
 * The bounds of a case that makes a world (a few git commands) and dry-runs a lot start from the sources (a few
 * seconds under load), and of that dry run alone, shorter so a hang shows as timed out: never a measure of speed.
 */
const WORLD_CASE_TIMEOUT = 120_000
const DRY_RUN_TIMEOUT = 60_000

/** The variables that say where a process writes its state, data, config and temporary files. */
const WORLD_FOLDER_VARIABLES = [
	'XDG_STATE_HOME',
	'XDG_DATA_HOME',
	'XDG_CONFIG_HOME',
	'XDG_CACHE_HOME',
	'GIT_CONFIG_GLOBAL',
	'TMPDIR',
	'DIALECTE_SCRATCH',
]

describe('createWorld', { timeout: WORLD_CASE_TIMEOUT }, () => {
	it('the brief passes every check of a dry-run start; every folder of its environment is inside the world', async () => {
		// git and the cli print resolved paths: the system's temporary folder may be a link
		const folder = realpathSync(temporaryFolder('dialecte-world-'))
		const created = createWorld({ folder })

		await expect(created).resolves.toMatchObject({ folder })

		const world = await created
		const dryRun = await runCliProcess({
			argv: ['lot', 'start', world.briefPath, '--dry-run', '--json'],
			cwd: world.repository,
			env: world.environment,
			timeout: DRY_RUN_TIMEOUT,
		})
		expect(dryRun).toMatchObject({ exitCode: 0, timedOut: false })
		const answer: { dryRun: boolean; worktree: string } = JSON.parse(dryRun.stdout)
		expect(answer.dryRun).toBe(true)
		const paths: Record<string, string | undefined> = {
			...world.environment,
			repository: world.repository,
			briefPath: world.briefPath,
			worktree: answer.worktree,
			origin: git({ root: world.repository, args: ['remote', 'get-url', 'origin'] }).trim(),
		}
		expect(
			['repository', 'briefPath', 'worktree', 'origin', ...WORLD_FOLDER_VARIABLES].filter(
				function isOutsideTheWorld(name) {
					return !paths[name]?.startsWith(folder + sep)
				},
			),
		).toEqual([])
	})

	it('puts its fake host first on the PATH, the host and its state inside the world', async () => {
		const folder = realpathSync(temporaryFolder('dialecte-world-'))

		const world = await createWorld({ folder })

		const path = world.environment.PATH ?? ''
		const [first = ''] = path.split(delimiter)
		expect(first.startsWith(folder + sep)).toBe(true)
		expect(existsSync(join(first, 'gh'))).toBe(true)
		expect(path.endsWith(delimiter + process.env.PATH)).toBe(true)
		expect(world.hostStateFile.startsWith(folder + sep)).toBe(true)

		const probe = spawnSync('gh', ['stack', '--help'], {
			cwd: world.repository,
			env: { ...process.env, ...world.environment },
			encoding: 'utf8',
			timeout: DRY_RUN_TIMEOUT,
		})
		expect(probe).toMatchObject({ status: 1, stderr: 'unknown command "stack" for "gh"\n' })
		expect(JSON.parse(readFileSync(world.hostStateFile, 'utf8'))).toMatchObject({
			unknownCalls: [],
		})
	})
})
