import { appendFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { lotStation } from '../src/commands/lot-station.ts'
import { isJudging } from '../src/lib/events/station-words.ts'
import { ownProcessStartTime } from '../src/lib/process-start-time.ts'
import { AGAIN_VERDICTS } from '../src/lib/store/next-station.constants.ts'
import { STORE_FILES } from '../src/lib/store/store.constants.ts'
import { RUN_TOKEN } from './lot-station-workspace.constants.ts'
import {
	createStationLot,
	recordWalkUpTo,
	station as handStation,
	withRunToken,
	workplaceOf,
} from './lot-station-workspace.ts'
import { eventOf } from './report-events.ts'
import {
	ATTESTED_AGENT,
	ATTESTED_SESSION,
	RAW_START_AT,
	RAW_START_ID,
} from './runner-attestation.constants.ts'
import { playMoves, setIdentityEffort, writeLotBrief } from './station-records-workspace.ts'

import type { RunnerAttestation } from '../src/factory/runner/runner-attestation.types.ts'
import type { CommandResult } from '../src/lib/command-result.types.ts'
import type { StationLot } from './lot-station-workspace.types.ts'

/** The attestation the runner hands in: its `session` (the call's `--session` must equal it), `verdictFrom` at an own-word end. */
export function attestationOf(params: {
	session: string
	agent?: string
	verdictFrom?: RunnerAttestation['verdictFrom']
}): RunnerAttestation {
	return {
		session: params.session,
		agent: params.agent ?? ATTESTED_AGENT,
		...(params.verdictFrom !== undefined && { verdictFrom: params.verdictFrom }),
	}
}

/** `lot station <lot's full name> <words>` through the verb in process, from the lot's repository, with the runner's attestation. */
export function attestedStation(params: {
	lot: StationLot
	words: string[]
	runner: RunnerAttestation
	now?: Date
	/** The folder the verb runs from: the lot's workplace when left out. */
	cwd?: string
}): CommandResult {
	const { lot } = params
	return lotStation({
		cwd: params.cwd ?? workplaceOf({ lot }),
		argv: [lot.name, ...withRunToken({ lot, words: params.words })],
		runner: params.runner,
		...(params.now !== undefined && { now: params.now }),
	})
}

/** A working lot of effort medium, one step, its first snapshot taken, the walk's records up to the test review of step 1. */
export function reviewLot(): StationLot {
	const lot = createStationLot({ repositoryIsWorktree: true })
	setIdentityEffort({ lot, level: 'medium' })
	writeLotBrief({ lot, stepCount: 1 })
	playMoves({ lot, moves: [{ snapshot: 1 }] })
	recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
	return lot
}

/** The words of the test review's start, naming `session` unless it is null. */
export function reviewStartWords(params: { session: string | null }): string[] {
	return [
		'start',
		'test-reviewer',
		'--step',
		'1',
		...(params.session === null ? [] : ['--session', params.session]),
	]
}

/** The words of the test review's end: its run, `--verdict` and `--exit` as given, naming `session` unless it is null. */
export function reviewEndWords(params: {
	session: string | null
	verdict?: string
	exit?: number
	/** The run the end names: that of the lot's last start (`RUN_TOKEN`) when left out, none when null. */
	run?: string | null
}): string[] {
	return [
		'end',
		'test-reviewer',
		...(params.run === null ? [] : ['--run', params.run ?? RUN_TOKEN]),
		...(params.verdict === undefined ? [] : ['--verdict', params.verdict]),
		...(params.exit === undefined ? [] : ['--exit', String(params.exit)]),
		...(params.session === null ? [] : ['--session', params.session]),
	]
}

/** The attested start of the test review, written by the runner of `session`. */
export function attestedStart(params: { lot: StationLot; session: string }): void {
	const { lot, session } = params
	const started = attestedStation({
		lot,
		words: reviewStartWords({ session }),
		runner: attestationOf({ session }),
	})
	if (started.exitCode !== 0)
		throw new Error(`the Given's attested start refused: ${started.output}`)
}

/** A start of the test review written raw: its `runner` as given (none: a hand start), its envelope `pid` the one of this process unless given. */
export function rawStart(params: {
	lot: StationLot
	session: string
	runner?: Record<string, unknown>
	pid?: number
}): void {
	const event = eventOf({
		id: RAW_START_ID,
		at: RAW_START_AT,
		kind: 'station.start',
		lot: params.lot.name,
		run: RAW_START_ID,
		station: 'test-reviewer',
		step: 1,
		session: params.session,
		...(params.runner !== undefined && { runner: params.runner }),
		pid: params.pid ?? process.pid,
	})
	appendFileSync(join(params.lot.lotFolder, STORE_FILES.events), `${JSON.stringify(event)}\n`)
}

/** A raw start of this process whose `runner.session` (`ATTESTED_SESSION` unless said) and `runner` fields vary as given; its envelope session stays `ATTESTED_SESSION`. */
export function rawRunnerStart(params: {
	lot: StationLot
	session?: string
	fields?: Record<string, unknown>
	pid?: number
}): void {
	const session = params.session ?? ATTESTED_SESSION
	rawStart({
		lot: params.lot,
		session: ATTESTED_SESSION,
		runner: {
			session,
			agent: ATTESTED_AGENT,
			processStarted: ownProcessStartTime(),
			...params.fields,
		},
		pid: params.pid,
	})
}

/** An attested start of the test review naming `session`, handed `runner`. */
export function startCall(params: {
	lot: StationLot
	session: string | null
	runner: RunnerAttestation
}): CommandResult {
	const { lot, runner } = params
	return attestedStation({ lot, words: reviewStartWords({ session: params.session }), runner })
}

/** An attested end of the test review with the words given, handed `runner`. */
export function endCall(params: {
	lot: StationLot
	words: Parameters<typeof reviewEndWords>[0]
	runner: RunnerAttestation
}): CommandResult {
	const { lot, runner } = params
	return attestedStation({ lot, words: reviewEndWords(params.words), runner })
}

/** What a judging station call's words say: its phase, station, verdict and `--session`; read from the `--from` file when the words name one. */
function callFacts(params: { words: string[] }): {
	phase?: string
	station?: string
	verdict?: string
	session?: string
} {
	const { words } = params
	function wordAfter(flag: string): string | undefined {
		return words.includes(flag) ? words[words.indexOf(flag) + 1] : undefined
	}
	const from = wordAfter('--from')
	const fields =
		from === undefined ? {} : (JSON.parse(readFileSync(from, 'utf8')) as Record<string, string>)
	const direct = words[0] === 'start' || words[0] === 'end'
	return {
		phase: direct ? words[0] : fields.phase,
		station: direct ? words[1] : fields.station,
		verdict: wordAfter('--verdict') ?? fields.verdict,
		session: wordAfter('--session') ?? fields.session,
	}
}

/**
 * The words and attestation of a call the runner would make: a start or an end of a judging station (its session the
 * words' `--session`, else `ATTESTED_SESSION`, added to the words; `verdictFrom` `station` at an own-word end, none at
 * an again-word end or an `--exit`-only end); undefined for any other call, which stays a hand call.
 */
export function judgingCallOf(params: {
	words: string[]
}): { words: string[]; runner: RunnerAttestation } | undefined {
	const { phase, station, verdict, session } = callFacts({ words: params.words })
	if (station === undefined || phase === undefined || !isJudging({ station })) return undefined
	const named = session ?? ATTESTED_SESSION
	const ownWord =
		phase === 'end' &&
		verdict !== undefined &&
		!(AGAIN_VERDICTS as readonly string[]).includes(verdict)
	const isNamedByWords = session === undefined && !params.words.includes('--from')
	return {
		words: isNamedByWords ? [...params.words, '--session', named] : params.words,
		runner: attestationOf({ session: named, ...(ownWord && { verdictFrom: 'station' as const }) }),
	}
}

/**
 * `lot station <lot> <words>` for a call the runner would make: a judging station's start or end goes through
 * `attestedStation` with a test attestation (`judgingCallOf`); any other call is the hand call.
 */
export function judgingStation(params: {
	lot: StationLot
	words: string[]
	now?: Date
	cwd?: string
}): CommandResult {
	const judged = judgingCallOf({ words: params.words })
	if (judged === undefined) return handStation(params.lot, params.words)
	return attestedStation({
		lot: params.lot,
		...judged,
		...(params.now !== undefined && { now: params.now }),
		...(params.cwd !== undefined && { cwd: params.cwd }),
	})
}
