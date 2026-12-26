/** A whole lot, from its start to merged, played by the built cli's own `next` lines. */
import { realpathSync } from 'node:fs'
import { join } from 'node:path'

import { runCliProcess } from '../forged-cli-run.ts'
import { git, temporaryFolder } from '../scratch-repository.ts'
import { greetAgent } from './greet-agent.ts'
import { buildCli } from './harness/build-cli.ts'
import { createWorld } from './harness/create-world.ts'
import { playWalk } from './harness/play-walk.ts'

import { describe, expect, it } from 'vitest'

/**
 * The bounds of the case (a build, then 23 to 51 s of wall for the walk under load, with headroom) and of one cli
 * call in it, shorter so a hang shows as a killed turn: guards against a hang, never a measure of speed.
 */
const WALK_CASE_TIMEOUT = 420_000
const CLI_CALL_TIMEOUT = 90_000

/** The walk's turns: the only place the order of a lot is written. */
const TURNS = [
	['working', 'station', 'test-writer', 1, 'lot station start'],
	['working', 'running', 'test-writer', 1, 'lot station end'],
	['working', 'check', null, 1, 'tdd red'],
	['working', 'station', 'test-reviewer', 1, 'lot station start'],
	['working', 'running', 'test-reviewer', 1, 'lot station end'],
	['working', 'station', 'implementer', 1, 'lot station start'],
	['working', 'running', 'implementer', 1, 'lot station end'],
	['working', 'check', null, 1, 'tdd green'],
	['working', 'snapshot', null, null, 'lot snapshot'],
	['working', 'station', 'reviewer', null, 'lot station start'],
	['working', 'running', 'reviewer', null, 'lot station end'],
	['working', 'station', 'independent-reviewer', null, 'lot station start'],
	['working', 'running', 'independent-reviewer', null, 'lot station end'],
	['working', 'land', null, null, 'lot land'],
	['ready', 'none', null, null, 'lot review'],
	['ready', 'none', null, null, 'lot approve'],
	['ready', 'none', null, null, 'lot land'],
] as const

describe('the legal walk', { timeout: WALK_CASE_TIMEOUT }, () => {
	it('a lot of one step is committed, its feature on the main of the remote, by the turns expected', async () => {
		const built = temporaryFolder('dialecte-walk-cli-')
		const folder = realpathSync(temporaryFolder('dialecte-walk-'))
		const cli = await buildCli({ folder: built })
		const world = await createWorld({ folder })
		function run(params: { argv: string[]; cwd: string }) {
			return runCliProcess({
				...params,
				cli,
				env: world.environment,
				timeout: CLI_CALL_TIMEOUT,
			})
		}

		const played = playWalk({ world, agent: greetAgent, run })
		await expect(played).resolves.toMatchObject({ lot: expect.any(String) })
		const walk = await played

		expect(
			walk.turns.map((turn) => [turn.state, turn.kind, turn.station, turn.step, turn.verb]),
		).toEqual(TURNS)

		const status = await run({ argv: ['lot', 'status', walk.lot, '--json'], cwd: world.repository })
		expect(JSON.parse(status.stdout)).toMatchObject({ state: 'committed', next: null })
		const remote = join(folder, 'remote.git')
		expect(git({ root: remote, args: ['log', '-1', '--format=%s', 'main'] })).toBe(
			'feat: greet a name (#1)\n',
		)
		expect(git({ root: remote, args: ['show', 'main:src/greet.ts'] })).toContain('Hello, ${name}')
	})
})
