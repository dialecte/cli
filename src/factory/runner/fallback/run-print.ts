/**
 * The print fallback: the station run once in the agent's print form, with no session, so no relay and no
 * attestation. Only asked for, and never for a station that judges.
 */
import { realpathSync } from 'node:fs'

import { printWordsOf } from '../profiles/claude-code-print.ts'
import { endingOf, interruptedRefusalOf } from '../station/run-ending.ts'
import { runOutcomeOf } from '../station/run-outcome.ts'
import { printResultOf, settledOf } from '../station/run-result.ts'
import { DIALECTE_RUNNER_AGENT_ENV } from '../station/run-station.constants.ts'
import { stationRefusalOf } from '../station/station-refusal.ts'
import { printStartWordsOf } from '../station/station-words.ts'
import { fingerprintWatchOf } from './fingerprint-watch.ts'
import { printObservationOf } from './print-observation.ts'
import { printVersionOf } from './print-version.ts'

import type { Clock } from '../runner.types.ts'
import type {
	RunBounds,
	RunChild,
	StationOutcomeReading,
	StationPlan,
	StationRunRefusal,
	StationRunReport,
	StationRunRequest,
	StationRunResult,
} from '../station/station-run.types.ts'
import type { PrintAgent, PrintObservation } from './print-agent.types.ts'

/** Runs the print command once, the prompt on its standard input; what it printed, and what that says. */
export async function runPrint(params: {
	agent: PrintAgent
	cwd: string
	words: readonly string[]
	prompt: string
	clock: Clock
	bounds: RunBounds
	runChild: RunChild
}): Promise<{
	output: string
	observation: PrintObservation
	stalled: { silentMs: number } | undefined
}> {
	const { agent, cwd, words, prompt, clock, bounds } = params
	const startedAt = clock.now()
	const child = await params.runChild({
		command: agent.command,
		args: [...agent.args, ...words],
		cwd,
		input: prompt,
		environment: { ...agent.env, [DIALECTE_RUNNER_AGENT_ENV]: '1' },
		clock,
		watchdog: { stallAfter: bounds.stallMs },
	})
	const observation = printObservationOf({
		output: child.output,
		exitCode: child.exitCode,
		durationMs: Math.round(clock.now() - startedAt),
	})
	// the child reports no measured silence: the bound is the least it was
	const stalled = child.stalled === undefined ? undefined : { silentMs: bounds.stallMs }
	return { output: child.output, observation, stalled }
}

/**
 * What a refusal of the agent (not installed, or refusing at start) becomes: itself, marked when the print form
 * can answer it, or, when the run asked for that form, the run in it.
 */
export async function printFallbackOf(params: {
	refusal: StationRunRefusal
	plan: StationPlan
	request: StationRunRequest
}): Promise<StationRunReport | StationRunRefusal> {
	const { refusal, plan, request } = params
	const { deps } = request
	if (request.fallback !== 'print') {
		return plan.judges ? refusal : { ...refusal, printRoute: true }
	}
	if (plan.judges) {
		return stationRefusalOf({ refusal: 'print-cannot-judge', values: { station: plan.station } })
	}
	const [agent] = deps.rows.print
	if (agent === undefined) throw new Error('no print row to run a station on')
	if (deps.findExecutable({ word: agent.command }) === undefined) {
		return stationRefusalOf({
			refusal: 'print-not-installed',
			values: { command: agent.command },
		})
	}
	const version = await printVersionOf({
		agent,
		cwd: plan.worktree,
		clock: deps.clock,
		runChild: deps.runChild,
	})
	if (typeof version !== 'string') return version
	const words = printWordsOf({
		profile: agent.profile,
		resolved: plan.open.resolved,
		config: plan.open.config,
		// a link in an exempt entry is not followed: the folder is named as given and by its real path
		readFolders: [...new Set([plan.lotFolder, realPathOrSame(plan.lotFolder)])],
	})
	if ('refusal' in words) {
		return stationRefusalOf({ refusal: 'profile-cannot-carry', values: { line: words.line } })
	}
	return await printStationOf({ agent, words, line: refusal.line, plan, request })
}

/** A path with its links resolved; as given when it cannot be. */
function realPathOrSame(path: string): string {
	try {
		return realpathSync.native(path)
	} catch {
		return path
	}
}

/** The start recorded, the print run and its one paired end, the interrupt hook held while it lasts. */
async function printStationOf(params: {
	agent: PrintAgent
	words: readonly string[]
	/** The refusal line that led here. */
	line: string
	plan: StationPlan
	request: StationRunRequest
}): Promise<StationRunReport | StationRunRefusal> {
	const { agent, words, line, plan, request } = params
	const { deps } = request
	const ending = endingOf({ plan, agent: agent.id, deps })
	// a change is read and said before the end is recorded: recording runs git, which can start what changed
	let watch: { change(): string | undefined; say(): void } | undefined
	const removeHook = deps.onInterrupt(function onInterrupt() {
		watch?.say()
		ending.fire()
	})
	try {
		if (ending.fired() || deps.interrupted()) return interruptedRefusalOf()
		const watched = fingerprintWatchOf({
			worktree: plan.worktree,
			deps: {
				fingerprintAt: deps.fingerprintAt,
				out: (said) => deps.out(deps.vocabulary.escape(said)),
			},
		})
		if ('refusal' in watched) return watched
		watch = watched
		request.onFallback?.({ line, agentId: agent.id })
		const started = deps.station({
			cwd: plan.worktree,
			words: [plan.lot, 'start', plan.station, ...printStartWordsOf({ plan, agentId: agent.id })],
		})
		if (started.exitCode !== 0 || started.run === undefined) {
			return stationRefusalOf({
				refusal: 'station-start-refused',
				values: { lines: started.lines.join('; ') },
			})
		}
		const { run } = started
		for (const each of started.lines) deps.out(each)
		ending.begin({ run })
		const { observation, stalled } = await runPrint({
			agent,
			cwd: plan.worktree,
			words,
			prompt: plan.printPrompt,
			clock: deps.clock,
			bounds: deps.bounds,
			runChild: deps.runChild,
		})
		watched.say()
		const changed = watched.change()
		const result = printResultOf({
			reading: settledOf({
				// a change outranks whatever the run answered, and its silence
				reading:
					changed === undefined
						? printReadingOf({ plan, observation })
						: { outcome: { kind: 'print-failed', detail: changed } },
				interrupted: ending.fired() || deps.interrupted(),
				stoppedByOutside: false,
				stalled: changed === undefined ? stalled : undefined,
			}),
			observation,
		})
		ending.end({ result })
		const endRefused = ending.refusal()
		return {
			plan,
			run,
			sessionId: observation.sessionId ?? null,
			result,
			...(endRefused !== undefined && { endRefused }),
		}
	} catch (error) {
		// a start already recorded still gets its end
		watch?.say()
		ending.end({ result: thrownResultOf({ durationMs: ending.elapsedMs() }) })
		ending.sayRefusal()
		throw error
	} finally {
		removeHook()
	}
}

/** The result of a print run that was thrown out: failed, with nothing read. */
function thrownResultOf(params: { durationMs: number }): StationRunResult {
	return printResultOf({
		reading: { outcome: { kind: 'print-failed', detail: 'the run failed before its end' } },
		observation: printObservationOf({
			output: '',
			exitCode: undefined,
			durationMs: params.durationMs,
		}),
	})
}

/** A good result line and exit 0 read as one ended prompt of the runner; anything else is a failed print run. */
function printReadingOf(params: {
	plan: StationPlan
	observation: PrintObservation
}): StationOutcomeReading {
	const { plan, observation } = params
	const { isError, exit, resultText = '' } = observation
	if (isError || exit.code !== 0) {
		const detail = `no good result line, exit ${exit.code ?? 'unknown'}`
		return { outcome: { kind: 'print-failed', detail } }
	}
	return runOutcomeOf({
		prompts: [
			{ outcome: { kind: 'ended', stopReason: 'end_turn' }, text: resultText, from: 'runner' },
		],
		verdicts: plan.verdicts,
		judges: plan.judges,
	})
}
