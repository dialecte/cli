/**
 * The same lot walked twice by the built cli, the runner doing in one the stations the hand does in the other: both
 * decide the same.
 */
import { realpathSync } from 'node:fs'

import { isJudging } from '../../src/lib/events/station-words.ts'
import { runCliProcess } from '../forged-cli-run.ts'
import { shortTemporaryFolder, temporaryFolder } from '../scratch-repository.ts'
import { greetAgent } from './greet-agent.ts'
import { buildCli } from './harness/build-cli.ts'
import { createWorld } from './harness/create-world.ts'
import { playWalk } from './harness/play-walk.ts'
import { readDecisions } from './harness/read-decisions.ts'
import { runnerFrontOf } from './harness/runner-front.ts'

import { describe, expect, it } from 'vitest'

import type { StationRunRow } from '../../src/lib/events/lot-report.types.ts'
import type { PlayedWalk } from './harness/play-walk.types.ts'

/**
 * The bounds of the case (a build, then about a minute of wall for the two walks side by side under load, with
 * headroom) and of one cli call in it, shorter so a hang shows as a killed turn: guards against a hang, never a
 * measure of speed.
 */
const WALK_CASE_TIMEOUT = 420_000
const CLI_CALL_TIMEOUT = 90_000

/** Every station of the walk, in its order, with the word its end decided. */
const STATION_ENDS = [
	['test-writer', null],
	['test-reviewer', 'approve'],
	['implementer', null],
	['reviewer', 'approve'],
	['independent-reviewer', 'approve'],
]

/** Plays the world's lot, the runner doing the stations it can run that are judging ones, or those that are not. */
async function playSide(params: { cli: string; isJudgingSide: boolean }) {
	const { cli, isJudgingSide } = params
	// the relay's socket path is below the world's folder and holds few bytes
	const world = await createWorld({ folder: realpathSync(shortTemporaryFolder('dlt-w-')) })
	const canRun = runnerFrontOf({ world }).takes
	function takes(station: { station: string }): boolean {
		return canRun(station) && isJudging(station) === isJudgingSide
	}
	const calls: { argv: string[]; cwd: string }[] = []
	function run(call: { argv: string[]; cwd: string }) {
		calls.push(call)
		return runCliProcess({ ...call, cli, env: world.environment, timeout: CLI_CALL_TIMEOUT })
	}
	const walk: PlayedWalk = await playWalk({
		world,
		agent: greetAgent,
		run,
		front: runnerFrontOf({ world, takes }),
	})

	async function readJson(argv: string[]) {
		const answer = await run({ argv: [...argv, '--json'], cwd: world.repository })
		return JSON.parse(answer.stdout)
	}
	const status = await readJson(['lot', 'status', walk.lot])
	const report: { runs: StationRunRow[] } = await readJson(['lot', 'report', walk.lot])
	const beforeReading = calls.length
	const decisions = await readDecisions({ world, walk, run })
	const prompts = world.fakeAgent.log().flatMap(function promptOf(entry) {
		return entry.kind === 'received' && entry.message.method === 'session/prompt'
			? [JSON.stringify(entry.message.params)]
			: []
	})
	return {
		lot: walk.lot,
		status,
		decisions,
		prompts,
		taken: report.runs.filter(takes),
		byHand: report.runs.filter((row) => !takes(row)),
		tddFolders: calls
			.slice(beforeReading)
			.filter(({ argv }) => argv[0] === 'tdd' && argv[1] === 'status')
			.map(({ cwd }) => cwd),
		repository: world.repository,
	}
}

function executorsOf(rows: readonly StationRunRow[]): Record<string, string | null> {
	return Object.fromEntries(rows.map(({ station, executor }) => [station, executor]))
}

describe('a hand and the runner', { timeout: WALK_CASE_TIMEOUT }, () => {
	it('decide the same, each doing in one walk the stations the other does in the other', async () => {
		const cli = await buildCli({ folder: temporaryFolder('dialecte-walk-cli-') })

		const [judged, worked] = await Promise.all([
			playSide({ cli, isJudgingSide: true }),
			playSide({ cli, isJudgingSide: false }),
		])

		for (const side of [judged, worked]) {
			expect(side.status).toMatchObject({ state: 'committed', next: null })
			const ends = side.decisions.events.filter((event) => event.kind === 'station.end')
			expect(ends.map((end) => [end.station, end.verdict ?? null])).toEqual(STATION_ENDS)
			// read after the commit, in the lot's own worktree, which is not the main checkout
			expect(side.tddFolders).toEqual([side.status.worktree])
			expect(side.status.worktree).not.toBe(side.repository)
			expect(side.decisions.tdd.cases).toEqual([
				expect.objectContaining({ name: 'a name -> its greeting' }),
			])
		}
		expect(judged.decisions).toEqual(worked.decisions)

		// with nobody taken by a front, the two walks would be alike
		expect(judged.taken.map(({ station }) => station)).toEqual(
			expect.arrayContaining(['test-reviewer', 'reviewer']),
		)
		expect(worked.taken.map(({ station }) => station)).toEqual(
			expect.arrayContaining(['test-writer', 'implementer']),
		)
		for (const [side, other] of [
			[judged, worked],
			[worked, judged],
		]) {
			const elsewhere = executorsOf(other.byHand)
			for (const row of side.taken) {
				expect(row).toMatchObject({
					executor: 'command',
					exit: 0,
					model: expect.any(String),
					tokens: { exactness: 'exact', value: expect.any(Number) },
				})
				expect(elsewhere[row.station]).toBe('host')
			}
			expect(side.byHand.map(({ executor }) => executor)).toEqual(side.byHand.map(() => 'host'))
			expect(side.prompts).toEqual(
				side.taken.map(({ station }) =>
					expect.stringContaining(`You run the \`${station}\` station of the lot ${side.lot}`),
				),
			)
		}
	})
})
