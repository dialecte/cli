/** The player on scripted answers: which call it makes, where, and when it gives up. */
import { realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { git, initializeRepository, temporaryFolder, writeFiles } from '../../scratch-repository.ts'
import { playWalk } from './play-walk.ts'

import { describe, expect, it } from 'vitest'

import type { CliProcessRun } from '../../forged-cli-run.types.ts'
import type { World } from './create-world.types.ts'
import type { WalkAgent } from './play-walk.types.ts'

/** The bound of a case: a few git commands, no cli; a guard against a hang, never a measure of speed. */
const PLAYER_CASE_TIMEOUT = 60_000

/** Past this many status reads the script ends the walk, so a player with no bound fails its case instead of hanging. */
const SCRIPT_LIMIT = 500

const LOT = '0001-repository-greet'
const RUN = 'ev-20261226T103353905Z-48512-1'
const START_LINE = `dialecte lot station ${LOT} start test-writer --step 1`
const END_LINE = `dialecte lot station ${LOT} end test-writer --run ${RUN}`
const VERDICT_LINE = `dialecte lot station ${LOT} end test-reviewer --run ${RUN} --verdict <approve|back>`
const APPROVE_LINE = `dialecte lot approve ${LOT} --by <who>`
const LAND_LINE = `dialecte lot land ${LOT}`

/** A position `lot status` reports, with the line it gives as next. */
type Scripted = {
	next: string
	state?: string
	kind?: string
	station?: string | null
	step?: number | null
}

type Call = { argv: string[]; cwd: string }

function ran(overrides: Partial<CliProcessRun> = {}): CliProcessRun {
	return { exitCode: 0, stdout: '', stderr: '', timedOut: false, ...overrides }
}

function statusOf(scripted: Scripted | undefined): string {
	return JSON.stringify({
		state: scripted?.state ?? (scripted === undefined ? 'committed' : 'working'),
		next: scripted?.next ?? null,
		station: {
			kind: scripted?.kind ?? 'none',
			station: scripted?.station ?? null,
			step: scripted?.step ?? null,
		},
	})
}

/**
 * A world with a repository and a worktree of its own, and a cli answering from `positions` in order: each status
 * read gives the next one, every other call but `lot start` gives `line`'s answer.
 */
function scripted(params: {
	positions: readonly Scripted[] | ((read: number) => Scripted)
	line?: (call: Call) => CliProcessRun
	unknownCalls?: string[][]
	failedCalls?: { argv: string[]; error: string }[]
	/** What `lot start` answers instead of the started lot. */
	start?: CliProcessRun
	/** What the status read of this rank (from 0) answers instead of its position. */
	status?: { read: number; answer: CliProcessRun }
}) {
	const folder = realpathSync(temporaryFolder('dialecte-player-'))
	const repository = initializeRepository({ root: join(folder, 'repository') })
	const worktree = initializeRepository({ root: join(folder, 'worktree') })
	const hostStateFile = join(folder, 'host-state.json')
	const { unknownCalls = [], failedCalls = [] } = params
	writeFileSync(hostStateFile, JSON.stringify({ unknownCalls, failedCalls }))
	const world: World = {
		folder,
		repository,
		briefPath: join(folder, 'brief.json'),
		environment: {},
		hostStateFile,
	}
	const events: string[] = []
	const calls: Call[] = []
	let reads = 0
	function positionAt(read: number): Scripted | undefined {
		if (read >= SCRIPT_LIMIT) return undefined
		return typeof params.positions === 'function' ? params.positions(read) : params.positions[read]
	}
	async function run(call: Call): Promise<CliProcessRun> {
		if (call.argv[0] === 'lot' && call.argv[1] === 'start')
			return params.start ?? ran({ stdout: JSON.stringify({ lot: LOT, worktree }) })
		if (call.argv[0] === 'lot' && call.argv[1] === 'status') {
			const read = reads++
			if (params.status?.read === read) return params.status.answer
			return ran({ stdout: statusOf(positionAt(read)) })
		}
		events.push(`run ${call.argv.join(' ')}`)
		calls.push(call)
		return params.line?.(call) ?? ran()
	}
	const agent: WalkAgent = {
		person: 'tester',
		verdict: 'approve',
		commitMessage: 'feat: greet a name',
		work({ station, step, worktree: at }) {
			events.push(`work ${station} ${step} ${at === worktree ? 'in the worktree' : at}`)
		},
	}
	return { world, agent, run, worktree, repository, events, calls }
}

describe('playWalk', { timeout: PLAYER_CASE_TIMEOUT }, () => {
	it('runs each next line in the worktree until next is null, and returns its turns', async () => {
		const walk = scripted({
			positions: [
				{ next: 'dialecte tdd red', kind: 'check', step: 1 },
				{ next: `dialecte lot snapshot ${LOT} --round 1`, kind: 'snapshot' },
			],
		})

		await expect(playWalk(walk)).resolves.toEqual({
			lot: LOT,
			turns: [
				{ state: 'working', kind: 'check', station: null, step: 1, verb: 'tdd red', exit: 0 },
				{
					state: 'working',
					kind: 'snapshot',
					station: null,
					step: null,
					verb: 'lot snapshot',
					exit: 0,
				},
			],
		})
		expect(walk.calls).toEqual([
			{ argv: ['tdd', 'red'], cwd: walk.worktree },
			{ argv: ['lot', 'snapshot', LOT, '--round', '1'], cwd: walk.worktree },
		])
	})

	it("fills a person's line with the agent's person and runs it from the main checkout", async () => {
		const walk = scripted({ positions: [{ next: APPROVE_LINE, state: 'ready' }] })

		await expect(playWalk(walk)).resolves.toMatchObject({ lot: LOT })

		expect(walk.calls).toEqual([
			{ argv: ['lot', 'approve', LOT, '--by', 'tester'], cwd: walk.repository },
		])
	})

	it("fills a verdict with the agent's word", async () => {
		const walk = scripted({ positions: [{ next: VERDICT_LINE, kind: 'running' }] })

		await expect(playWalk(walk)).resolves.toMatchObject({ lot: LOT })

		expect(walk.calls).toEqual([
			{
				argv: ['lot', 'station', LOT, 'end', 'test-reviewer', '--run', RUN, '--verdict', 'approve'],
				cwd: walk.worktree,
			},
		])
	})

	it('does the work of a station started once, before the next turn', async () => {
		const at = { station: 'test-writer', step: 1 }
		const walk = scripted({
			positions: [
				{ next: START_LINE, kind: 'station', ...at },
				{ next: END_LINE, kind: 'running', ...at },
			],
		})

		await expect(playWalk(walk)).resolves.toMatchObject({ lot: LOT })

		expect(walk.events).toEqual([
			`run lot station ${LOT} start test-writer --step 1`,
			'work test-writer 1 in the worktree',
			`run lot station ${LOT} end test-writer --run ${RUN}`,
		])
	})

	it('commits what is not committed before a landing, and nothing when all is', async () => {
		const landings: string[] = []
		const walk = scripted({
			positions: [{ next: LAND_LINE }, { next: APPROVE_LINE }, { next: LAND_LINE }],
			line(call) {
				if (call.argv[1] === 'land')
					landings.push(
						git({ root: walk.worktree, args: ['status', '--porcelain'] }) +
							git({ root: walk.worktree, args: ['log', '--format=%s'] }),
					)
				return ran()
			},
		})
		writeFiles({ root: walk.worktree, files: { 'src/greet.ts': 'export {}\n' } })

		await expect(playWalk(walk)).resolves.toMatchObject({ lot: LOT })

		const committed = 'feat: greet a name\nchore: start\n'
		expect(landings).toEqual([committed, committed])
	})

	it.each([
		['prose', 'run the stations, then dialecte lot land 0001-repository-greet'],
		[
			'prose before the command',
			'commit through the hook, then dialecte lot land 0001-repository-greet',
		],
		['a chain', 'dialecte tdd red && dialecte tdd green'],
		['a placeholder it does not know', 'dialecte lot stop 0001-repository-greet --reason <text>'],
		['a word not offered', 'dialecte lot station x end reviewer --verdict <back|fix-then-repass>'],
		['another program', 'git push'],
	])('fails on %s, quoting the line, which it does not run', async (_what, line) => {
		const walk = scripted({ positions: [{ next: 'dialecte tdd red' }, { next: line }] })

		await expect(playWalk(walk)).rejects.toMatchObject({
			message: expect.stringContaining(line),
			turns: [expect.objectContaining({ verb: 'tdd red' })],
		})
		expect(walk.calls).toHaveLength(1)
	})

	it.each([
		['a non-zero exit', ran({ exitCode: 2, stderr: 'refused' }), 2, 'exited 2: refused'],
		['a killed process', ran({ exitCode: null, timedOut: true }), null, 'was killed'],
	])('fails on %s, with the turns so far', async (_what, answer, exit, how) => {
		const walk = scripted({
			positions: [
				{ next: 'dialecte tdd red' },
				{ next: 'dialecte tdd green' },
				{ next: LAND_LINE },
			],
			line: (call) => (call.argv[1] === 'green' ? answer : ran()),
		})

		await expect(playWalk(walk)).rejects.toMatchObject({
			message: expect.stringContaining(`dialecte tdd green ${how}`),
			turns: [
				expect.objectContaining({ verb: 'tdd red', exit: 0 }),
				expect.objectContaining({ verb: 'tdd green', exit }),
			],
		})
		expect(walk.calls).toHaveLength(2)
	})

	it.each([
		['a failed lot start', ran({ exitCode: 2, stderr: 'refused' }), 'exited 2: refused'],
		['a killed lot start', ran({ exitCode: null, timedOut: true }), 'was killed'],
	])('fails on %s, naming the command, with no turn', async (_what, start, how) => {
		const walk = scripted({ positions: [{ next: 'dialecte tdd red' }], start })

		await expect(playWalk(walk)).rejects.toMatchObject({
			message: expect.stringMatching(new RegExp(`^dialecte lot start .*brief\\.json ${how}`)),
			turns: [],
		})
		expect(walk.calls).toHaveLength(0)
	})

	it.each([
		['a failed lot status', ran({ exitCode: 2, stderr: 'refused' }), 'exited 2: refused'],
		['a killed lot status', ran({ exitCode: null, timedOut: true }), 'was killed'],
	])('fails on %s, naming the command, with the turns so far', async (_what, answer, how) => {
		const walk = scripted({
			positions: [{ next: 'dialecte tdd red' }],
			status: { read: 1, answer },
		})

		await expect(playWalk(walk)).rejects.toMatchObject({
			message: expect.stringContaining(`dialecte lot status ${LOT} ${how}`),
			turns: [expect.objectContaining({ verb: 'tdd red', exit: 0 })],
		})
		expect(walk.calls).toHaveLength(1)
	})

	it('fails when next gives the same line twice in a row', async () => {
		const walk = scripted({
			positions: [{ next: 'dialecte tdd red' }, { next: 'dialecte tdd red' }],
		})

		await expect(playWalk(walk)).rejects.toMatchObject({
			message: expect.stringContaining('dialecte tdd red'),
			turns: [expect.objectContaining({ verb: 'tdd red' })],
		})
		expect(walk.calls).toHaveLength(1)
	})

	it('fails past its bound of turns when next never ends', async () => {
		const walk = scripted({
			positions: (read) => ({ next: read % 2 === 0 ? 'dialecte tdd red' : 'dialecte tdd green' }),
		})

		const failure = await playWalk(walk).then(
			() => undefined,
			(error: Error & { turns?: unknown[] }) => error,
		)

		// the walk that passes has 17 turns: the bound leaves it room and stops well before the script does
		expect(failure?.turns?.length).toBe(walk.calls.length)
		expect(walk.calls.length).toBeGreaterThan(17)
		expect(walk.calls.length).toBeLessThan(SCRIPT_LIMIT)
	})

	it('fails at the end when the host was asked something it does not know', async () => {
		const walk = scripted({
			positions: [{ next: 'dialecte tdd red' }],
			unknownCalls: [['stack', 'link', 'a', 'b']],
		})

		await expect(playWalk(walk)).rejects.toMatchObject({
			message: expect.stringContaining('stack link a b'),
			turns: [expect.objectContaining({ verb: 'tdd red' })],
		})
	})

	it('fails at the end when the host failed to answer a call', async () => {
		const walk = scripted({
			positions: [{ next: 'dialecte tdd red' }],
			failedCalls: [{ argv: ['pr', 'view', '1'], error: 'git rev-parse: unknown revision' }],
		})

		await expect(playWalk(walk)).rejects.toMatchObject({
			message: expect.stringContaining('pr view 1: git rev-parse: unknown revision'),
			turns: [expect.objectContaining({ verb: 'tdd red' })],
		})
	})
})
