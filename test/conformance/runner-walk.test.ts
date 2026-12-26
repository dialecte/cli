/** A whole lot played by the built cli, each station it can run done through `runner run` on a fake agent. */
import { realpathSync } from 'node:fs'

import { runCliProcess } from '../forged-cli-run.ts'
import { shortTemporaryFolder, temporaryFolder } from '../scratch-repository.ts'
import { greetAgent } from './greet-agent.ts'
import { buildCli } from './harness/build-cli.ts'
import { createWorld } from './harness/create-world.ts'
import { playWalk } from './harness/play-walk.ts'
import { runnerFrontOf } from './harness/runner-front.ts'

import { describe, expect, it } from 'vitest'

import type { StationRunRow } from '../../src/lib/events/lot-report.types.ts'

/**
 * The bounds of the case (a build, then about a minute of wall for the walk under load, with headroom) and of one cli
 * call in it, shorter so a hang shows as a killed turn: guards against a hang, never a measure of speed.
 */
const WALK_CASE_TIMEOUT = 420_000
const CLI_CALL_TIMEOUT = 90_000

describe('the walk through the runner', { timeout: WALK_CASE_TIMEOUT }, () => {
	it('a lot of one step is committed, each station the runner can run ended by it', async () => {
		const built = temporaryFolder('dialecte-walk-cli-')
		// the relay's socket path is below the world's folder and holds few bytes
		const folder = realpathSync(shortTemporaryFolder('dlt-w-'))
		const cli = await buildCli({ folder: built })
		const world = await createWorld({ folder })
		const front = runnerFrontOf({ world })
		// with nobody taken by the front, the walk would be the one by hand
		expect(front.takes({ station: 'test-writer' })).toBe(true)
		function run(params: { argv: string[]; cwd: string }) {
			return runCliProcess({
				...params,
				cli,
				env: world.environment,
				timeout: CLI_CALL_TIMEOUT,
			})
		}

		const played = playWalk({ world, agent: greetAgent, run, front })
		await expect(played).resolves.toMatchObject({ lot: expect.any(String) })
		const { lot } = await played

		const status = await run({ argv: ['lot', 'status', lot, '--json'], cwd: world.repository })
		expect(JSON.parse(status.stdout)).toMatchObject({ state: 'committed', next: null })
		const report = await run({ argv: ['lot', 'report', lot, '--json'], cwd: world.repository })
		const runs: StationRunRow[] = JSON.parse(report.stdout).runs
		const taken = runs.filter(({ station }) => front.takes({ station }))
		expect(taken.map(({ station }) => station)).toContain('test-writer')
		for (const row of taken)
			expect(row).toMatchObject({
				executor: 'command',
				exit: 0,
				model: expect.any(String),
				tokens: { exactness: 'exact', value: expect.any(Number) },
			})
		const byHand = runs.filter(({ station }) => !front.takes({ station }))
		expect(byHand.map(({ executor }) => executor)).toEqual(byHand.map(() => 'host'))

		const prompts = world.fakeAgent.log().flatMap(function promptOf(entry) {
			return entry.kind === 'received' && entry.message.method === 'session/prompt'
				? [JSON.stringify(entry.message.params)]
				: []
		})
		expect(prompts).toEqual(
			taken.map(({ station }) =>
				expect.stringContaining(`You run the \`${station}\` station of the lot ${lot}`),
			),
		)
	})
})
