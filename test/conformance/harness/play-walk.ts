/** Plays a lot by the lines the cli gives as `next`. */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { JSON_FLAG } from '../../../src/lib/parse-invocation.constants.ts'
import { CLI_BIN } from '../../../src/lib/skills/cli-invocations.constants.ts'
import { writeFiles } from '../../scratch-repository.ts'
import {
	HOST_STATE_UNREAD,
	HOST_UNANSWERED,
	LAND_VERB,
	MAX_TURNS,
	NOT_RUNNABLE_PATTERN,
	OFFERED_WORDS_PATTERN,
	PERSON_PLACEHOLDER,
	RUNNER_RUN_WORDS,
	STATION_START_VERB,
} from './play-walk.constants.ts'

import type { CliProcessRun } from '../../forged-cli-run.types.ts'
import type { FakeHostState } from './fake-host.types.ts'
import type {
	PlayedTurn,
	PlayedWalk,
	PlayWalkParams,
	StartedLot,
	WalkPosition,
} from './play-walk.types.ts'

/**
 * Starts the world's lot, then runs each `next` line until there is none; the lot and the turns run. A station the
 * front takes is run by `runner run` in place of its start line. Every failure
 * carries the turns and names what the host could not answer.
 */
export async function playWalk(params: PlayWalkParams): Promise<PlayedWalk> {
	const { hostStateFile } = params.world
	const turns: PlayedTurn[] = []
	let lot: string
	try {
		lot = await playTurns({ ...params, turns })
	} catch (cause) {
		throw walkFailure({ cause, unanswered: unansweredOf({ stateFile: hostStateFile }), turns })
	}
	// the cli may have read a refusal of the fake host as an answer
	const unanswered = unansweredOf({ stateFile: hostStateFile })
	if (unanswered.length > 0)
		throw walkFailure({ cause: new Error(HOST_UNANSWERED), unanswered, turns })
	return { lot, turns }
}

/** Runs the lot's turns, adding each to `turns`; the lot. */
async function playTurns(params: PlayWalkParams & { turns: PlayedTurn[] }): Promise<string> {
	const { world, agent, run, front, turns } = params
	const { lot, worktree } = await readJson<StartedLot>({
		run,
		argv: ['lot', 'start', world.briefPath],
		cwd: world.repository,
	})
	let previousLine: string | undefined
	for (;;) {
		const position = await readJson<WalkPosition>({
			run,
			argv: ['lot', 'status', lot],
			cwd: world.repository,
		})
		const line = position.next
		if (line === null) return lot
		if (line === previousLine) throw new Error(`next repeats: ${line}`)
		if (turns.length === MAX_TURNS) throw new Error(`over ${MAX_TURNS} turns, next still: ${line}`)
		previousLine = line

		const command = readLine({ line, agent })
		const station = position.station?.station ?? null
		const step = position.station?.step ?? null
		const names = [lot, station]
		const lineVerb = verbOf({ argv: command.argv, names })
		if (lineVerb === LAND_VERB)
			commitPending({ worktree, message: agent.commitMessage, env: world.environment })

		const started = lineVerb === STATION_START_VERB ? station : null
		const handed =
			started !== null && front?.takes({ station: started })
				? { front, station: started }
				: undefined
		if (handed)
			handed.front.prepare({
				station: handed.station,
				step,
				work: agent.work({ station: handed.station, step }),
				verdict: agent.verdict,
			})
		const turn = handed
			? runnerTurnOf({ lot, repository: world.repository })
			: { line, argv: command.argv, cwd: command.isForPerson ? world.repository : worktree }

		const answer = await run({ argv: turn.argv, cwd: turn.cwd })
		const kind = position.station?.kind ?? 'none'
		const verb = verbOf({ argv: turn.argv, names })
		turns.push({ state: position.state, kind, station, step, verb, exit: answer.exitCode })
		if (hasFailed(answer)) throw runFailure({ command: turn.line, answer })
		if (started !== null && !handed)
			writeFiles({ root: worktree, files: agent.work({ station: started, step }).files })
	}
}

/** The call that has the runner do the lot's station, in place of its start line: from the main checkout. */
function runnerTurnOf(params: { lot: string; repository: string }): {
	line: string
	argv: string[]
	cwd: string
} {
	const argv = [...RUNNER_RUN_WORDS, params.lot]
	return { line: [CLI_BIN, ...argv].join(' '), argv, cwd: params.repository }
}

/** The JSON a command answers; the walk fails when it exits otherwise than 0 or is killed. */
async function readJson<Answer>(params: {
	run: PlayWalkParams['run']
	argv: string[]
	cwd: string
}): Promise<Answer> {
	const { run, argv, cwd } = params
	const answer = await run({ argv: [...argv, JSON_FLAG], cwd })
	if (hasFailed(answer)) throw runFailure({ command: [CLI_BIN, ...argv].join(' '), answer })
	return JSON.parse(answer.stdout)
}

function hasFailed(answer: CliProcessRun): boolean {
	return answer.exitCode !== 0 || answer.timedOut
}

/** The failure of a command that was killed or exited otherwise than 0, with what it wrote. */
function runFailure(params: { command: string; answer: CliProcessRun }): Error {
	const { command, answer } = params
	const how = answer.timedOut ? 'was killed' : `exited ${answer.exitCode}`
	return new Error(`${command} ${how}: ${answer.stderr || answer.stdout}`)
}

/** The arguments of a line that is one `dialecte` command, its placeholders filled by the agent. */
function readLine(params: { line: string; agent: PlayWalkParams['agent'] }): {
	argv: string[]
	isForPerson: boolean
} {
	const { line, agent } = params
	const [program, ...words] = line.split(' ')
	const argv = words.map(function fill(word) {
		if (word === PERSON_PLACEHOLDER) return agent.person
		const offered = OFFERED_WORDS_PATTERN.exec(word)?.[1]?.split('|')
		return offered?.includes(agent.verdict) ? agent.verdict : word
	})
	if (program !== CLI_BIN || argv.some((word) => NOT_RUNNABLE_PATTERN.test(word)))
		throw new Error(`not a command the player can run: ${line}`)
	return { argv, isForPerson: words.includes(PERSON_PLACEHOLDER) }
}

/** The command words: those before the first flag that name neither the lot nor the station. */
function verbOf(params: { argv: readonly string[]; names: readonly (string | null)[] }): string {
	const { argv, names } = params
	const flag = argv.findIndex((word) => word.startsWith('-'))
	return argv
		.slice(0, flag === -1 ? argv.length : flag)
		.filter((word) => !names.includes(word))
		.join(' ')
}

/** Commits what the worktree holds uncommitted, as the lane does before a landing. */
function commitPending(params: {
	worktree: string
	message: string
	env: Readonly<Record<string, string>>
}): void {
	function runGit(args: string[]): string {
		return execFileSync('git', args, {
			cwd: params.worktree,
			encoding: 'utf8',
			env: { ...process.env, ...params.env },
			// git's words stay in the error, off the suite's own output
			stdio: 'pipe',
		})
	}
	if (runGit(['status', '--porcelain']) === '') return
	runGit(['add', '-A'])
	runGit(['commit', '-q', '-m', params.message])
}

/** The calls the fake host did not know or failed to answer, one line each. */
function unansweredOf(params: { stateFile: string }): string[] {
	let state: FakeHostState
	try {
		state = JSON.parse(readFileSync(params.stateFile, 'utf8'))
	} catch {
		// a call killed while it rewrote the file leaves it cut: that must not hide the walk's own failure
		return [HOST_STATE_UNREAD]
	}
	return [
		...state.unknownCalls.map((argv) => `unknown call ${argv.join(' ')}`),
		...state.failedCalls.map((call) => `failed call ${call.argv.join(' ')}: ${call.error}`),
	]
}

/** What a failed walk throws: the words of `cause`, then what the host left unanswered, with the turns run. */
function walkFailure(params: {
	cause: unknown
	unanswered: readonly string[]
	turns: PlayedTurn[]
}): Error {
	const { cause, unanswered, turns } = params
	const words = cause instanceof Error ? cause.message : String(cause)
	return Object.assign(new Error([words, ...unanswered].join('\n'), { cause }), { turns })
}
