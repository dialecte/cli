import { printFallbackOf } from '../fallback/run-print.ts'
import { relayAddressOf } from '../relay/relay-address.ts'
import { relayEntryClearedOf } from '../relay/relay-folder.ts'
import { startRelay } from '../relay/relay-server.ts'
import { startAgent } from '../start-agent.ts'
import { heldLineOf } from './held-line.ts'
import { protectedFoldersOf } from './permission-rule.ts'
import { endingOf, interruptedRefusalOf } from './run-ending.ts'
import { runOutcomeOf, runnerAttestationOf } from './run-outcome.ts'
import { relayFolderForRunOf, relaySocketHoldOf } from './run-relay.ts'
import { runResultOf, settledOf } from './run-result.ts'
import { DIALECTE_RUNNER_AGENT_ENV } from './run-station.constants.ts'
import { closeFollowUpOf, stallWatchOf } from './stall-watch.ts'
import { runRefusalOf } from './start-refusal.ts'
import { stationPlanOf } from './station-plan.ts'
import { isStationRefusal, stationRefusalOf } from './station-refusal.ts'
import { stationStartWordsOf } from './station-words.ts'
import { transcriptOf } from './transcript.ts'
import { unaskedWatchOf } from './unasked-watch.ts'

import type { Relay, RelayAddress, RelaySocketHold } from '../relay/relay.types.ts'
import type { AgentConnection, PinnedAgent, RunnerSession } from '../runner.types.ts'
import type { RunEnding } from './run-ending.types.ts'
import type {
	RunnerDeps,
	StationPlan,
	StationRunRefusal,
	StationRunReport,
	StationRunRequest,
	StationRunResult,
} from './station-run.types.ts'

/**
 * Runs the station the lot's walk names next as one session of the pinned agent (design SO5-A section 3): the plan,
 * the agent, its session, the start recorded through the station verb, the prompt under the stall watch, the one
 * paired end. A refusal before the start leaves nothing recorded; the lock is released and the agent stopped on
 * every path. An agent that is not installed or refuses at start goes to the print fallback.
 */
export async function runStation(
	params: StationRunRequest,
): Promise<StationRunReport | StationRunRefusal> {
	const { lot, cwd, deps } = params
	const prime = deps.prime({ lot, cwd })
	if (isStationRefusal(prime)) return prime
	const [row] = deps.rows.acp
	if (row === undefined) throw new Error('no pinned agent row to run a station on')
	// a lot without a worktree has no settings to read: the plan refuses it
	const tiers =
		prime.worktree === null ? deps.vocabulary.tiers : deps.tiersAt({ worktree: prime.worktree })
	if (isStationRefusal(tiers)) return tiers
	// read once, before the plan and the agent: a folder that cannot be read ends the run here
	const protectedFolders =
		prime.worktree === null
			? []
			: protectedFoldersOf({ worktree: prime.worktree, hooksFolderAt: deps.hooksFolderAt })
	if (isStationRefusal(protectedFolders)) return protectedFolders
	const vocabulary = { ...deps.vocabulary, tiers }
	const plan = stationPlanOf({ prime, row, vocabulary, protectedFolders })
	if (isStationRefusal(plan)) return plan
	const folder = relayFolderForRunOf({ deps })
	if (isStationRefusal(folder)) return folder
	if (deps.findExecutable({ word: row.command }) === undefined) {
		const refusal = stationRefusalOf({
			refusal: 'agent-not-installed',
			values: { command: row.command, id: row.id, version: row.adapterVersion },
		})
		return await printFallbackOf({ refusal, plan, request: params })
	}
	const connection = await startAgent({
		agent: { ...row, env: { ...row.env, [DIALECTE_RUNNER_AGENT_ENV]: '1' } },
		cwd: plan.worktree,
		clock: deps.clock,
		stateHome: deps.stateHome,
	})
	if ('refusal' in connection) {
		if (deps.interrupted()) return interruptedRefusalOf()
		const refusal = runRefusalOf({ refusal: connection, otherwise: 'agent-refused' })
		if (refusal.refusal !== 'agent-refused') return refusal
		return await printFallbackOf({ refusal, plan, request: params })
	}
	return runOnConnection({
		connection,
		row,
		plan,
		deps,
		folder,
		onStarted: params.onStarted,
	})
}

/** The run on a started agent: the interrupt hook held while it lasts, the agent stopped when it is over. */
async function runOnConnection(params: {
	connection: AgentConnection
	row: PinnedAgent
	plan: StationPlan
	deps: RunnerDeps
	folder: { path: string }
	onStarted: StationRunRequest['onStarted']
}): Promise<StationRunReport | StationRunRefusal> {
	const { connection, row, plan, deps, folder, onStarted } = params
	const ending = endingOf({ plan, agent: row.id, deps })
	const held = relaySocketHoldOf()
	const removeHook = deps.onInterrupt(function onInterrupt() {
		ending.fire()
		held.unlink()
	})
	try {
		return await runOnSession({
			connection,
			row,
			plan,
			deps,
			ending,
			folder,
			held,
			onStarted,
		})
	} finally {
		removeHook()
		await connection.stop()
	}
}

/** The run from the session's open to the end: refused before the start, or reported. */
async function runOnSession(params: {
	connection: AgentConnection
	row: PinnedAgent
	plan: StationPlan
	deps: RunnerDeps
	ending: RunEnding
	folder: { path: string }
	/** The relay address once it is cleared, so the interrupt hook can unlink its socket. */
	held: RelaySocketHold
	onStarted: StationRunRequest['onStarted']
}): Promise<StationRunReport | StationRunRefusal> {
	const { connection, row, plan, deps, ending, folder, held, onStarted } = params
	const opened = await connection.openSession({ ...plan.open, budget: deps.bounds.budget })
	if ('refusal' in opened) {
		if (ending.fired() || deps.interrupted()) return interruptedRefusalOf()
		return runRefusalOf({ refusal: opened, otherwise: 'session-not-opened' })
	}
	const session = opened
	// From here to the relay's subscribe (in startRelay) must stay synchronous, with no await: the relay's
	// history since the session opened depends on it.
	try {
		const address = relayAddressOf({
			folder: folder.path,
			agentId: row.id,
			sessionId: session.sessionId,
		})
		if (isStationRefusal(address)) return address
		const unclear = relayEntryClearedOf({ address })
		if (unclear !== undefined) return unclear
		held.hold(address)
		if (ending.fired() || deps.interrupted()) return interruptedRefusalOf()
		const started = deps.station({
			cwd: plan.worktree,
			words: [
				plan.lot,
				'start',
				plan.station,
				...stationStartWordsOf({ plan, observation: session.observation() }),
			],
			runner: runnerAttestationOf({ session: session.sessionId, agent: row.id }),
		})
		if (started.exitCode !== 0 || started.run === undefined) {
			return stationRefusalOf({
				refusal: 'station-start-refused',
				values: { lines: started.lines.join('; ') },
			})
		}
		const { run } = started
		for (const line of started.lines) deps.out(line)
		ending.begin({ run, session })
		if (ending.fired()) {
			return stoppedReportOf({ plan, run, session, ending })
		}
		return await runRecorded({
			connection,
			plan,
			deps,
			session,
			run,
			address,
			ending,
			onStarted,
		})
	} finally {
		await session.close()
	}
}

/**
 * The run once its start is recorded: the relay listening, the prompt, the closes, the one paired end, then the
 * relay's close. A throw on the way still writes the end and closes the relay before it goes on.
 */
async function runRecorded(params: {
	connection: AgentConnection
	plan: StationPlan
	deps: RunnerDeps
	session: RunnerSession
	run: string
	address: RelayAddress
	ending: RunEnding
	onStarted: StationRunRequest['onStarted']
}): Promise<StationRunReport> {
	const { connection, plan, deps, session, run, address, ending, onStarted } = params
	const stopped = { byOutside: false }
	const stopFollowUp = closeFollowUpOf({ connection, clock: deps.clock })
	let relay: Relay | StationRunRefusal | undefined
	try {
		relay = await startRelay({
			session,
			address,
			hello: {
				sessionId: session.sessionId,
				agentPin: session.observation().agentPin,
				lot: plan.lot,
				station: plan.station,
				step: plan.step,
				round: plan.round,
				run,
			},
			onStop() {
				stopped.byOutside = true
				stopFollowUp.arm()
				void session.cancel()
			},
			...(deps.onOutside !== undefined && { onOutside: deps.onOutside }),
		})
		if (!isStationRefusal(relay)) {
			ending.heard({ outside: relay.outside })
			onStarted({ plan, run, observation: session.observation() })
		}
		const result = await resultOf({ connection, plan, deps, session, relay, stopped })
		stopFollowUp.clear()
		await session.close()
		if (!isStationRefusal(relay)) relay.detach()
		await connection.stop()
		ending.end({ result })
		await relayClosedOf({ relay, result })
		return reportOf({ plan, run, session, result, ending })
	} catch (error) {
		stopFollowUp.clear()
		const result = runResultOf({
			reading: {
				outcome: { kind: 'relay-failed', detail: 'the run failed before its end' },
			},
			observation: session.observation(),
			...(relay !== undefined && !isStationRefusal(relay) && { outside: relay.outside() }),
		})
		ending.end({ result })
		ending.sayRefusal()
		await relayClosedOf({ relay, result })
		throw error
	}
}

/** Closes the relay with the run's result, when one listens. */
async function relayClosedOf(params: {
	relay: Relay | StationRunRefusal | undefined
	result: StationRunResult
}): Promise<void> {
	const { relay, result } = params
	if (relay === undefined || isStationRefusal(relay)) return
	await relay.close({ outcome: result.outcome, exit: result.exit })
}

/** The result of the run: a relay that could not listen ends it `relay-failed` with no prompt sent. */
async function resultOf(params: {
	connection: AgentConnection
	plan: StationPlan
	deps: RunnerDeps
	session: RunnerSession
	relay: Relay | StationRunRefusal
	stopped: { byOutside: boolean }
}): Promise<StationRunResult> {
	const { relay, session } = params
	if (isStationRefusal(relay)) {
		return runResultOf({
			reading: { outcome: { kind: 'relay-failed', detail: relay.line } },
			observation: session.observation(),
		})
	}
	return await promptOf({ ...params, relay })
}

/**
 * Sends the station's prompt under the stall and unasked-call watches, and settles what its turn and
 * the runner's own causes made of it.
 */
async function promptOf(params: {
	connection: AgentConnection
	plan: StationPlan
	deps: RunnerDeps
	session: RunnerSession
	relay: Relay
	stopped: { byOutside: boolean }
}): Promise<StationRunResult> {
	const { connection, plan, deps, session, relay, stopped } = params
	const transcript = transcriptOf({ session })
	const stopHeldLines = session.subscribe({
		listener(event) {
			if (event.kind !== 'permission-asked') return
			deps.out(
				heldLineOf({
					requestId: event.requestId,
					request: event.request,
					session: session.sessionId,
					escape: deps.vocabulary.escape,
					because: event.because,
				}),
			)
		},
	})
	const watch = stallWatchOf({
		session,
		connection,
		stallMs: deps.bounds.stallMs,
		clock: deps.clock,
	})
	const calls = unaskedWatchOf({ session, connection, clock: deps.clock })
	await session.prompt({ text: plan.prompt, from: 'runner' })
	await relay.settle()
	watch.stop()
	calls.stop()
	stopHeldLines()
	transcript.stop()
	const reading = settledOf({
		reading: runOutcomeOf({
			prompts: transcript.prompts(),
			verdicts: plan.verdicts,
			judges: plan.judges,
		}),
		interrupted: deps.interrupted(),
		stoppedByOutside: stopped.byOutside,
		stalled: watch.stalled(),
		unasked: calls.unasked(),
	})
	return runResultOf({
		reading,
		observation: session.observation(),
		outside: relay.outside(),
	})
}

/** The report of a run that ran. */
function reportOf(params: {
	plan: StationPlan
	run: string
	session: RunnerSession
	result: StationRunResult
	ending: RunEnding
}): StationRunReport {
	const { plan, run, session, result, ending } = params
	const endRefused = ending.refusal()
	return {
		plan,
		run,
		sessionId: session.sessionId,
		result,
		...(endRefused !== undefined && { endRefused }),
	}
}

/** The report of a run an interrupt cut short before its prompt, its start recorded: ended as stopped, now if not yet. */
function stoppedReportOf(params: {
	plan: StationPlan
	run: string
	session: RunnerSession
	ending: RunEnding
}): StationRunReport {
	const { plan, run, session, ending } = params
	const result =
		ending.endStopped() ??
		runResultOf({
			reading: { outcome: { kind: 'stopped', by: 'interrupt' } },
			observation: session.observation(),
		})
	return reportOf({ plan, run, session, result, ending })
}
