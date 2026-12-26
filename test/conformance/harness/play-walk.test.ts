/** The player on scripted answers: which call it makes, where, and when it gives up. */
import { chmodSync, existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { git, initializeRepository, temporaryFolder, writeFiles } from '../../scratch-repository.ts'
import { playWalk } from './play-walk.ts'

import { describe, expect, it } from 'vitest'

import type { CliProcessRun } from '../../forged-cli-run.types.ts'
import type { World } from './create-world.types.ts'
import type { StationFront, WalkAgent } from './play-walk.types.ts'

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
const IMPLEMENTER_LINE = `dialecte lot station ${LOT} start implementer --step 1`

/** A position `lot status` reports, with the line it gives as next. */
type Scripted = {
	next: string
	state?: string
	kind?: string
	station?: string | null
	step?: number | null
}

type Call = { argv: string[]; cwd: string }

/** What a failed walk throws: the turns run, and the error it began with. */
type WalkFailure = Error & { turns?: { verb: string }[]; cause?: Error }

/** One host call of each kind the fake host keeps, and the words a failure names each by. */
const HOST_CALLS = {
	unknownCalls: [['stack', 'link', 'a', 'b']],
	failedCalls: [{ argv: ['pr', 'view', '1'], error: 'git rev-parse: unknown revision' }],
}
const NAMED_HOST_CALLS = ['stack link a b', 'pr view 1: git rev-parse: unknown revision']

/** A state file as a call killed while it rewrote it leaves it. */
const CUT_STATE_TEXT = '{"unknownCalls": [['
const UNREAD_STATE_TEXT = "the host's state could not be read"

async function failureOf(walk: Parameters<typeof playWalk>[0]): Promise<WalkFailure> {
	return playWalk(walk).then(
		() => {
			throw new Error('the walk passed')
		},
		(error: WalkFailure) => error,
	)
}

/** The failure carries the turns, begins with its cause's words and names each of `named` once after them. */
function expectFailure(params: {
	failure: WalkFailure
	own: string | RegExp
	named: readonly string[]
	verbs: readonly string[]
}): void {
	const { failure, own, named, verbs } = params
	expect(failure.turns?.map((turn) => turn.verb)).toEqual(verbs)
	const words = failure.cause?.message ?? '<no cause>'
	expect(words).toEqual(typeof own === 'string' ? own : expect.stringMatching(own))
	expect(failure.message.slice(0, words.length)).toBe(words)
	const after = failure.message.slice(words.length)
	for (const name of named) expect(after.split(name)).toHaveLength(2)
}

function textOf(file: string): string {
	return existsSync(file) ? readFileSync(file, 'utf8') : '<absent>'
}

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
	/** The files the agent's work names. */
	files?: Record<string, string>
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
		work({ station, step }) {
			events.push(`work ${station} ${step}`)
			return { files: params.files ?? {} }
		},
	}
	return { world, agent, run, worktree, repository, events, calls }
}

/** A front that takes what `takes` says and records, among the walk's events, what it is asked to ready. */
function frontOf(params: { events: string[]; takes: StationFront['takes'] }) {
	const prepared: Parameters<StationFront['prepare']>[0][] = []
	const front: StationFront = {
		takes: params.takes,
		prepare(station) {
			params.events.push(`prepare ${station.station} ${station.step}`)
			prepared.push(station)
		},
	}
	return { front, prepared }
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
		const path = 'src/nested/greet.ts'
		const seen: string[] = []
		const walk = scripted({
			positions: [
				{ next: START_LINE, kind: 'station', ...at },
				{ next: END_LINE, kind: 'running', ...at },
				{ next: 'dialecte tdd red', kind: 'check', step: 1 },
			],
			files: { [path]: 'export {}\n' },
			line(call) {
				seen.push(textOf(join(walk.worktree, path)))
				// the station's end changes the file: a second write of the work would undo it
				if (call.argv.includes('end'))
					writeFiles({ root: walk.worktree, files: { [path]: 'changed\n' } })
				return ran()
			},
		})

		await expect(playWalk(walk)).resolves.toMatchObject({ lot: LOT })

		expect(seen).toEqual(['<absent>', 'export {}\n', 'changed\n'])
		expect(walk.events).toEqual([
			`run lot station ${LOT} start test-writer --step 1`,
			'work test-writer 1',
			`run lot station ${LOT} end test-writer --run ${RUN}`,
			'run tdd red',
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

	it.each([
		[
			'a non-zero exit',
			{
				positions: [{ next: 'dialecte tdd red' }, { next: 'dialecte tdd green' }],
				line: (call: Call) =>
					call.argv[1] === 'green' ? ran({ exitCode: 2, stderr: 'refused' }) : ran(),
			},
			() => 'dialecte tdd green exited 2: refused',
			['tdd red', 'tdd green'],
		],
		[
			'a line it cannot run',
			{ positions: [{ next: 'dialecte tdd red' }, { next: 'git push' }] },
			() => 'not a command the player can run: git push',
			['tdd red'],
		],
		[
			'a repeated next',
			{ positions: [{ next: 'dialecte tdd red' }, { next: 'dialecte tdd red' }] },
			() => 'next repeats: dialecte tdd red',
			['tdd red'],
		],
		[
			'a failed lot start',
			{ positions: [], start: ran({ exitCode: 2, stderr: 'refused' }) },
			(briefPath: string) => `dialecte lot start ${briefPath} exited 2: refused`,
			[],
		],
	])(
		'on %s, says its own words, then each host call unanswered once, with the turns so far',
		async (_what, script, own, verbs) => {
			const walk = scripted({ ...script, ...HOST_CALLS })

			const failure = await failureOf(walk)

			expectFailure({ failure, own: own(walk.world.briefPath), named: NAMED_HOST_CALLS, verbs })
		},
	)

	it('keeps its own words and says the state could not be read when the state file is cut short', async () => {
		const walk = scripted({
			positions: [{ next: 'dialecte tdd red' }, { next: 'dialecte tdd green' }],
			line(call) {
				if (call.argv[1] !== 'green') return ran()
				writeFileSync(walk.world.hostStateFile, CUT_STATE_TEXT)
				return ran({ exitCode: 2, stderr: 'refused' })
			},
		})

		const failure = await failureOf(walk)

		expectFailure({
			failure,
			own: 'dialecte tdd green exited 2: refused',
			named: [UNREAD_STATE_TEXT],
			verbs: ['tdd red', 'tdd green'],
		})
	})

	it('fails at the end, with its turns, when the state file is cut short', async () => {
		const walk = scripted({
			positions: [{ next: 'dialecte tdd red' }],
			line() {
				writeFileSync(walk.world.hostStateFile, CUT_STATE_TEXT)
				return ran()
			},
		})

		const failure = await failureOf(walk)

		expect(failure.turns?.map((turn) => turn.verb)).toEqual(['tdd red'])
		expect(failure.message.split(UNREAD_STATE_TEXT)).toHaveLength(2)
	})

	it('names each host call once when the walk ends with calls the host did not answer', async () => {
		const walk = scripted({ positions: [{ next: 'dialecte tdd red' }], ...HOST_CALLS })

		const failure = await failureOf(walk)

		expect(failure.turns?.map((turn) => turn.verb)).toEqual(['tdd red'])
		for (const name of NAMED_HOST_CALLS) expect(failure.message.split(name)).toHaveLength(2)
	})

	it('on a commit git refuses, says what git said, then each host call, with the turns so far', async () => {
		const walk = scripted({
			positions: [{ next: 'dialecte tdd red' }, { next: LAND_LINE }],
			...HOST_CALLS,
		})
		const hook = join(walk.worktree, '.git', 'hooks', 'pre-commit')
		writeFiles({
			root: walk.worktree,
			files: {
				'.git/hooks/pre-commit': '#!/bin/sh\necho refused by the hook >&2\nexit 1\n',
				'src/greet.ts': 'export {}\n',
			},
		})
		chmodSync(hook, 0o755)

		const failure = await failureOf(walk)

		expectFailure({
			failure,
			own: /^Command failed: git commit [\s\S]*refused by the hook/,
			named: NAMED_HOST_CALLS,
			verbs: ['tdd red'],
		})
	})

	it.each([
		['lot start', { positions: [], start: ran({ stdout: 'not json' }) }, []],
		[
			'lot status',
			{
				positions: [{ next: 'dialecte tdd red' }],
				status: { read: 1, answer: ran({ stdout: 'not json' }) },
			},
			['tdd red'],
		],
	])(
		'on an answer of %s that is not JSON, says so, then each host call, with the turns so far',
		async (_what, script, verbs) => {
			const walk = scripted({ ...script, ...HOST_CALLS })

			const failure = await failureOf(walk)

			expectFailure({ failure, own: /not valid JSON/, named: NAMED_HOST_CALLS, verbs })
		},
	)

	it('hands a station the front takes to the runner from the main checkout, and does the others by hand', async () => {
		const path = 'src/greet.ts'
		const work = { files: { [path]: 'export {}\n' } }
		const byRunner = { station: 'test-writer', step: 1 }
		const walk = scripted({
			positions: [
				{ next: START_LINE, kind: 'station', ...byRunner },
				{ next: VERDICT_LINE, kind: 'running', station: 'test-reviewer', step: 1 },
				{ next: IMPLEMENTER_LINE, kind: 'station', station: 'implementer', step: 1 },
			],
			files: work.files,
		})
		const seen: string[] = []
		const inner = walk.run
		function run(call: Parameters<typeof inner>[0]) {
			if (call.argv[0] !== 'lot' || call.argv[1] !== 'status')
				seen.push(textOf(join(walk.worktree, path)))
			return inner(call)
		}
		// it would take the reviewer too: only a start line goes to the runner
		const { front, prepared } = frontOf({
			events: walk.events,
			takes: ({ station }) => station !== 'implementer',
		})

		const played = await playWalk({ ...walk, run, front })

		expect(played.turns.map((turn) => [turn.station, turn.verb])).toEqual([
			['test-writer', 'runner run'],
			['test-reviewer', 'lot station end'],
			['implementer', 'lot station start'],
		])
		expect(walk.calls[0]).toEqual({ argv: ['runner', 'run', LOT], cwd: walk.repository })
		expect(walk.calls.slice(1).map((call) => call.cwd)).toEqual([walk.worktree, walk.worktree])
		expect(walk.events).toEqual([
			'work test-writer 1',
			'prepare test-writer 1',
			`run runner run ${LOT}`,
			`run lot station ${LOT} end test-reviewer --run ${RUN} --verdict approve`,
			`run lot station ${LOT} start implementer --step 1`,
			'work implementer 1',
		])
		expect(prepared).toEqual([{ ...byRunner, work, verdict: 'approve' }])
		// no file from the player for the runner's station: the first is written after the hand's start
		expect(seen).toEqual(['<absent>', '<absent>', '<absent>', '<absent>'])
		expect(textOf(join(walk.worktree, path))).toBe('export {}\n')
	})

	it.each([1, 2])('fails when the runner exits %i, with what it printed', async (exit) => {
		const printed = 'runner: the station start was refused: a reason'
		const walk = scripted({
			positions: [{ next: START_LINE, kind: 'station', station: 'test-writer', step: 1 }],
			line: () => ran({ exitCode: exit, stdout: printed }),
		})
		const { front } = frontOf({ events: walk.events, takes: () => true })

		const failure = await failureOf({ ...walk, front })

		expect(failure.message).toContain(`runner run ${LOT} exited ${exit}: ${printed}`)
		expect(failure.turns).toEqual([expect.objectContaining({ verb: 'runner run', exit })])
		expect(walk.calls).toHaveLength(1)
	})
})
