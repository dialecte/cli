/** The scratch world: its brief passes a dry-run start, and its processes write nowhere else. */
import { spawnSync } from 'node:child_process'
import {
	accessSync,
	chmodSync,
	constants,
	existsSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { delimiter, join, sep } from 'node:path'

import { PRINT_AGENTS } from '../../../src/factory/runner/fallback/print-agents.constants.ts'
import { PINNED_AGENTS } from '../../../src/factory/runner/pinned-agents.constants.ts'
import { runCliProcess } from '../../forged-cli-run.ts'
import { git, initializeRepository, temporaryFolder } from '../../scratch-repository.ts'
import { createWorld } from './create-world.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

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

/** The command of every agent row a runner can start, in print form or not. */
const AGENT_COMMANDS = [...PINNED_AGENTS, ...PRINT_AGENTS].map((row) => row.command)

/** Stand-ins for the machine's own agents, on this process's PATH: each leaves a mark when it is run. */
function machineAgentsOnPath(): { reached: string } {
	const folder = temporaryFolder('dialecte-machine-agents-')
	const reached = join(folder, 'reached')
	for (const command of AGENT_COMMANDS) {
		writeFileSync(join(folder, command), `#!/bin/sh\necho ${command} >> '${reached}'\n`)
		chmodSync(join(folder, command), 0o755)
	}
	vi.stubEnv('PATH', `${folder}${delimiter}${process.env.PATH ?? ''}`)
	return { reached }
}

/** The first executable of that name on the PATH given. */
function resolved(params: { command: string; path: string }): string {
	const found = params.path
		.split(delimiter)
		.map((entry) => join(entry, params.command))
		.find(function isExecutable(path) {
			try {
				accessSync(path, constants.X_OK)
				return true
			} catch {
				return false
			}
		})
	return found ?? ''
}

/** The subject, author date and committer date, in epoch seconds, of each commit of the repository. */
function startDatesOf(repository: string): string {
	return git({ root: repository, args: ['log', '--format=%s %at %ct'] })
}

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('initializeRepository', () => {
	it('given a date, commits its chore: start on it, as author and as committer', () => {
		const repository = initializeRepository({
			root: temporaryFolder('dialecte-dated-'),
			date: '2001-02-03T04:05:06Z',
		})

		expect(startDatesOf(repository)).toBe('chore: start 981173106 981173106\n')
	})
})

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

	it('commits its chore: start on one fixed date, as author and as committer', async () => {
		const folder = realpathSync(temporaryFolder('dialecte-world-'))

		const world = await createWorld({ folder })

		// 2026-01-01T00:00:00Z: a commit on the clock would differ between worlds built in different seconds
		expect(startDatesOf(world.repository)).toBe('chore: start 1767225600 1767225600\n')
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

	it('resolves every agent command inside the world, and fails one its fake is gone from, never the machine', async () => {
		const machine = machineAgentsOnPath()
		const folder = realpathSync(temporaryFolder('dialecte-world-'))

		const world = await createWorld({ folder })

		const path = world.environment.PATH ?? ''
		function outsideTheWorld(): string[] {
			return AGENT_COMMANDS.filter(
				(command) => !resolved({ command, path }).startsWith(folder + sep),
			)
		}
		function exitOf(command: string): number | null {
			// only ever a command found inside the world: the case has just checked it
			return spawnSync(command, [], {
				cwd: world.repository,
				env: { ...process.env, ...world.environment },
				input: '',
				timeout: DRY_RUN_TIMEOUT,
			}).status
		}
		expect(outsideTheWorld()).toEqual([])
		expect(world.environment.DIALECTE_RUNNER_AGENT).toBe('')
		expect(existsSync(join(path.split(delimiter)[0] ?? '', 'gh'))).toBe(true)
		for (const { command } of PRINT_AGENTS) expect(exitOf(command)).toBeGreaterThan(0)

		for (const command of AGENT_COMMANDS) rmSync(resolved({ command, path }))

		expect(outsideTheWorld()).toEqual([])
		for (const command of AGENT_COMMANDS) expect(exitOf(command)).toBeGreaterThan(0)
		expect(existsSync(machine.reached)).toBe(false)
	})

	it('pins the free disk a node process of the world reads, keeping the NODE_OPTIONS already set', async () => {
		vi.stubEnv('NODE_OPTIONS', '--max-http-header-size=32000')
		const folder = realpathSync(temporaryFolder('dialecte-world-'))
		// a named import, as the product's own: the pin must reach the ESM binding, not only the default export
		const script = [
			"import { statfsSync } from 'node:fs'",
			"import { maxHeaderSize } from 'node:http'",
			"const { bavail, bsize } = statfsSync('.')",
			'console.log(JSON.stringify({ free: bavail * bsize, maxHeaderSize }))',
		].join('\n')

		const world = await createWorld({ folder })
		const child = spawnSync(process.execPath, ['--input-type=module', '--eval', script], {
			cwd: world.repository,
			env: { ...process.env, ...world.environment },
			encoding: 'utf8',
			timeout: DRY_RUN_TIMEOUT,
		})

		expect(child).toMatchObject({ status: 0 })
		// 1 TiB, far above the floor of `lot start`: whatever the machine's volume holds
		expect(JSON.parse(child.stdout)).toEqual({ free: 1_099_511_627_776, maxHeaderSize: 32_000 })
		expect(world.environment.NODE_OPTIONS).toContain('--import')
		expect(world.environment.NODE_OPTIONS).toContain('pin-disk-free.ts')
	})
})
