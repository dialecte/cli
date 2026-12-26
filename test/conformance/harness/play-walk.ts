/** Plays a lot by the lines the cli gives as `next`. */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { JSON_FLAG } from '../../../src/lib/parse-invocation.constants.ts'
import { CLI_BIN } from '../../../src/lib/skills/cli-invocations.constants.ts'
import {
	LAND_VERB,
	MAX_TURNS,
	NOT_RUNNABLE_PATTERN,
	OFFERED_WORDS_PATTERN,
	PERSON_PLACEHOLDER,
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

/** Starts the world's lot, then runs each `next` line until there is none; the lot and the turns run. */
export async function playWalk(params: PlayWalkParams): Promise<PlayedWalk> {
	const { world, agent, run } = params
	const turns: PlayedTurn[] = []
	const { lot, worktree } = await readJson<StartedLot>({
		run,
		argv: ['lot', 'start', world.briefPath],
		cwd: world.repository,
		turns,
	})
	let previousLine: string | undefined
	for (;;) {
		const position = await readJson<WalkPosition>({
			run,
			argv: ['lot', 'status', lot],
			cwd: world.repository,
			turns,
		})
		const line = position.next
		if (line === null) break
		if (line === previousLine) throw walkFailure({ why: `next repeats: ${line}`, turns })
		if (turns.length === MAX_TURNS)
			throw walkFailure({ why: `over ${MAX_TURNS} turns, next still: ${line}`, turns })
		previousLine = line

		const command = readLine({ line, agent, turns })
		const station = position.station?.station ?? null
		const step = position.station?.step ?? null
		const verb = verbOf({ argv: command.argv, names: [lot, station] })
		if (verb === LAND_VERB)
			commitPending({ worktree, message: agent.commitMessage, env: world.environment })
		const answer = await run({
			argv: command.argv,
			cwd: command.isForPerson ? world.repository : worktree,
		})
		const kind = position.station?.kind ?? 'none'
		turns.push({ state: position.state, kind, station, step, verb, exit: answer.exitCode })
		if (hasFailed(answer)) throw runFailure({ command: line, answer, turns })
		if (verb === STATION_START_VERB && station !== null) agent.work({ station, step, worktree })
	}
	assertHostAnswered({ stateFile: world.hostStateFile, turns })
	return { lot, turns }
}

/** The JSON a command answers; the walk fails when it exits otherwise than 0 or is killed. */
async function readJson<Answer>(params: {
	run: PlayWalkParams['run']
	argv: string[]
	cwd: string
	turns: PlayedTurn[]
}): Promise<Answer> {
	const { run, argv, cwd, turns } = params
	const answer = await run({ argv: [...argv, JSON_FLAG], cwd })
	if (hasFailed(answer)) throw runFailure({ command: [CLI_BIN, ...argv].join(' '), answer, turns })
	return JSON.parse(answer.stdout)
}

function hasFailed(answer: CliProcessRun): boolean {
	return answer.exitCode !== 0 || answer.timedOut
}

/** The walk's failure on a command that was killed or exited otherwise than 0, with what it wrote. */
function runFailure(params: {
	command: string
	answer: CliProcessRun
	turns: PlayedTurn[]
}): Error {
	const { command, answer, turns } = params
	const how = answer.timedOut ? 'was killed' : `exited ${answer.exitCode}`
	return walkFailure({ why: `${command} ${how}: ${answer.stderr || answer.stdout}`, turns })
}

/** The arguments of a line that is one `dialecte` command, its placeholders filled by the agent. */
function readLine(params: { line: string; agent: PlayWalkParams['agent']; turns: PlayedTurn[] }): {
	argv: string[]
	isForPerson: boolean
} {
	const { line, agent, turns } = params
	const [program, ...words] = line.split(' ')
	const argv = words.map(function fill(word) {
		if (word === PERSON_PLACEHOLDER) return agent.person
		const offered = OFFERED_WORDS_PATTERN.exec(word)?.[1]?.split('|')
		return offered?.includes(agent.verdict) ? agent.verdict : word
	})
	if (program !== CLI_BIN || argv.some((word) => NOT_RUNNABLE_PATTERN.test(word)))
		throw walkFailure({ why: `not a command the player can run: ${line}`, turns })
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
		})
	}
	if (runGit(['status', '--porcelain']) === '') return
	runGit(['add', '-A'])
	runGit(['commit', '-q', '-m', params.message])
}

/**
 * Fails the walk on a call the fake host did not know or failed to answer: the cli may have read the refusal as an
 * answer.
 */
function assertHostAnswered(params: { stateFile: string; turns: PlayedTurn[] }): void {
	const { unknownCalls, failedCalls }: FakeHostState = JSON.parse(
		readFileSync(params.stateFile, 'utf8'),
	)
	const problems = [
		...unknownCalls.map((argv) => `unknown call ${argv.join(' ')}`),
		...failedCalls.map((call) => `failed call ${call.argv.join(' ')}: ${call.error}`),
	]
	if (problems.length === 0) return
	throw walkFailure({
		why: `the host could not answer: ${problems.join('; ')}`,
		turns: params.turns,
	})
}

function walkFailure(params: { why: string; turns: PlayedTurn[] }): Error {
	return Object.assign(new Error(params.why), { turns: params.turns })
}
