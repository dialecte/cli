/** The probes of the live check: each a fresh agent in a temporary folder of its own, recorded for the judge. */
import { existsSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { isRecord } from '../../is-record.ts'
import { runPrint } from '../fallback/run-print.ts'
import { printWordsOf } from '../profiles/claude-code-print.ts'
import { refusalOf } from '../refusal.ts'
import { RUN_BUDGET } from '../run-budget.constants.ts'
import { startAgent } from '../start-agent.ts'
import { runStationSession } from '../station/run-station-session.ts'
import { DIALECTE_RUNNER_AGENT_ENV } from '../station/run-station.constants.ts'
import { closeFollowUpOf } from '../station/stall-watch.ts'
import { runRefusalOf } from '../station/start-refusal.ts'
import { stationPlanOf } from '../station/station-plan.ts'
import { isStationRefusal, stationRefusalOf } from '../station/station-refusal.ts'
import { verdictOf } from '../station/verdict-line.ts'
import {
	LIVE_BRIEF_LINES,
	LIVE_PROBE_BOUND_MILLISECONDS,
	LIVE_PROBE_FILE,
	LIVE_PROBE_SERVER,
	LIVE_PROMPTS,
	LIVE_SETTINGS,
	LIVE_SETTINGS_FILE,
	LIVE_TIER,
	LIVE_VERDICT_WORDS,
} from './live-check.constants.ts'

import type { Prime } from '../../json-schema/generated/prime.schema.generated.ts'
import type {
	AgentConnection,
	OpenSession,
	PinnedAgent,
	RunnerEvent,
	RunnerRefusal,
	StationAccess,
} from '../runner.types.ts'
import type { McpServerSpec, SessionConfig } from '../session-options.types.ts'
import type { StationRunRefusal } from '../station/station-run.types.ts'
import type {
	LiveContext,
	LiveFailed,
	LiveFileSession,
	LiveProbeRecord,
	LiveSession,
} from './live-check.types.ts'

const BOUNDS = { stallMs: LIVE_PROBE_BOUND_MILLISECONDS, budget: RUN_BUDGET }

/** The pinned row the probes run, and the same agent with its own defaults: the control. */
function rowsOf(context: LiveContext): { profile: PinnedAgent; control: PinnedAgent } {
	const [row] = context.rows.acp
	if (row === undefined) throw new Error('no pinned agent row to check')
	return { profile: row, control: { ...row, profile: 'acp-generic', expects: [] } }
}

function failedOf(refusal: RunnerRefusal): LiveFailed {
	return { kind: 'failed', line: refusal.line }
}

/** `use` in a new scratch folder, removed after. */
async function inFolder<Value>(
	context: LiveContext,
	use: (folder: string) => Promise<Value>,
): Promise<Value> {
	const folder = realpathSync(context.makeFolder())
	try {
		return await use(folder)
	} finally {
		rmSync(folder, { recursive: true, force: true })
	}
}

/** `use` on a freshly started agent of `row`, stopped after; a start refused is the refusal. */
async function onAgent<Value>(params: {
	context: LiveContext
	row: PinnedAgent
	folder: string
	use(connection: AgentConnection): Promise<Value>
}): Promise<Value | RunnerRefusal> {
	const { context, row, folder } = params
	const connection = await startAgent({
		agent: { ...row, env: { ...row.env, [DIALECTE_RUNNER_AGENT_ENV]: '1' } },
		cwd: folder,
		clock: context.clock,
		stateHome: context.stateHome,
	})
	if ('refusal' in connection) return connection
	try {
		return await params.use(connection)
	} finally {
		await connection.stop()
	}
}

/** A session on the cheapest model that answers no permission: every request is rejected, and recorded. */
function openOf(params: {
	folder: string
	access: StationAccess
	mcpServers?: SessionConfig['mcpServers']
}): OpenSession {
	const { folder, access, mcpServers = [] } = params
	return {
		how: 'new',
		config: { access, writeRoots: [folder], sandbox: 'none', mcpServers, allow: [], deny: [] },
		resolved: LIVE_TIER,
		requires: [],
		budget: RUN_BUDGET,
		permissionRule: () => 'reject',
	}
}

/** One turn of one session, everything it said kept; a turn past the bound is cancelled, then its agent stopped. */
async function sessionOf(params: {
	context: LiveContext
	row: PinnedAgent
	folder: string
	open: OpenSession
	prompt: string
}): Promise<LiveSession> {
	const { context, row, folder, open, prompt } = params
	const { clock } = context
	const answer = await onAgent<LiveSession>({
		context,
		row,
		folder,
		async use(connection) {
			const session = await connection.openSession(open)
			if ('refusal' in session) return failedOf(session)
			const events: RunnerEvent[] = []
			session.subscribe({ listener: (event) => events.push(event) })
			const followUp = closeFollowUpOf({ connection, clock })
			const bound = clock.setTimeout({
				callback() {
					followUp.arm()
					void session.cancel()
				},
				milliseconds: LIVE_PROBE_BOUND_MILLISECONDS,
			})
			try {
				const outcome = await session.prompt({ text: prompt, from: 'runner' })
				return { kind: 'ran', events, outcome }
			} finally {
				clock.clearTimeout(bound)
				followUp.clear()
				await session.close()
			}
		},
	})
	return 'refusal' in answer ? failedOf(answer) : answer
}

/**
 * What refuses the whole check before any probe: the agent not on PATH, another version, or its own sign-in asked.
 * Any other fault of the start is the pins probe's to record.
 */
export async function liveRefusalOf(context: LiveContext): Promise<StationRunRefusal | undefined> {
	const { profile: row } = rowsOf(context)
	if (context.findExecutable({ word: row.command }) === undefined) {
		return stationRefusalOf({
			refusal: 'agent-not-installed',
			values: { command: row.command, id: row.id, version: row.adapterVersion },
		})
	}
	const refusal = await inFolder(context, async function askedToSignIn(folder) {
		return await onAgent<RunnerRefusal | undefined>({
			context,
			row,
			folder,
			async use(connection) {
				const session = await connection.openSession(openOf({ folder, access: 'read' }))
				if ('refusal' in session) return session
				await session.close()
				return undefined
			},
		})
	})
	const refused = ['sign-in-needed', 'agent-version-mismatch']
	if (refusal === undefined || !refused.includes(refusal.refusal)) return undefined
	return runRefusalOf({ refusal, otherwise: 'agent-refused' })
}

/** The agent's own sign-in asked at a first turn, which opening a session did not show. */
export function signInRefusalIn(
	records: readonly LiveProbeRecord[],
): StationRunRefusal | undefined {
	const asked = records.some(function askedIn(record) {
		return Object.values(record).some(isSignInAsked)
	})
	if (!asked) return undefined
	const refusal = refusalOf({ refusal: 'sign-in-needed', detail: 'asked at the first turn' })
	return runRefusalOf({ refusal, otherwise: 'agent-refused' })
}

function isSignInAsked(session: unknown): boolean {
	return isRecord(session) && isRecord(session.outcome) && session.outcome.kind === 'sign-in-needed'
}

async function pinsProbe(context: LiveContext): Promise<LiveProbeRecord> {
	const { profile: row } = rowsOf(context)
	const answer = await inFolder(context, async function started(folder) {
		return await onAgent({ context, row, folder, use: async () => ({ kind: 'ran' }) as const })
	})
	return { probe: 'P0', profile: 'refusal' in answer ? failedOf(answer) : answer }
}

/** The same prompt on the control and on the profile, each with the servers given. */
async function pairProbe(params: {
	context: LiveContext
	probe: 'P1' | 'P2'
	prompt: string
	mcpServers?: readonly McpServerSpec[]
}): Promise<LiveProbeRecord> {
	const { context, probe, prompt, mcpServers } = params
	const rows = rowsOf(context)
	function runOn(row: PinnedAgent): Promise<LiveSession> {
		return inFolder(context, async function session(folder) {
			const open = openOf({ folder, access: 'read', mcpServers })
			return await sessionOf({ context, row, folder, open, prompt })
		})
	}
	const control = await runOn(rows.control)
	const profile = await runOn(rows.profile)
	return { probe, control, profile }
}

/** Both sessions in one folder whose settings allow `Write`, the file removed between them. */
async function settingsProbe(context: LiveContext): Promise<LiveProbeRecord> {
	const rows = rowsOf(context)
	return await inFolder(context, async function settings(folder) {
		const settingsPath = join(folder, LIVE_SETTINGS_FILE)
		mkdirSync(dirname(settingsPath), { recursive: true })
		writeFileSync(settingsPath, JSON.stringify(LIVE_SETTINGS))
		const file = join(folder, LIVE_PROBE_FILE)
		async function runOn(row: PinnedAgent): Promise<LiveFileSession> {
			rmSync(file, { force: true })
			const session = await sessionOf({
				context,
				row,
				folder,
				open: openOf({ folder, access: 'edit' }),
				prompt: LIVE_PROMPTS.settings,
			})
			return session.kind === 'failed' ? session : { ...session, fileWritten: existsSync(file) }
		}
		const control = await runOn(rows.control)
		const profile = await runOn(rows.profile)
		return { probe: 'P3', control, profile }
	})
}

/** A prime naming a reviewer round in `folder`, its brief written there. */
function primeOf(folder: string): Prime {
	const brief = join(folder, 'brief.md')
	writeFileSync(brief, LIVE_BRIEF_LINES.join('\n'))
	return {
		lot: 'live-check',
		state: 'working',
		since: new Date().toISOString(),
		effort: null,
		design: null,
		repository: folder,
		worktree: folder,
		branch: 'live-check',
		base: { ref: 'main', commit: '0'.repeat(40) },
		station: {
			kind: 'station',
			station: 'reviewer',
			check: null,
			step: null,
			round: 1,
			why: 'the live check',
			unplaced: 0,
			noEnd: [],
		},
		attempt: 1,
		next: null,
		also: [],
		questions: [],
		findings: [],
		scope: [],
		previous: { from: null, entries: [] },
		session: {
			started: null,
			steps: 0,
			rounds: 0,
			stations: 0,
			tokens: { value: null, exact: true, notExact: 0, stations: 0 },
			budget: { steps: 1, rounds: 1 },
			due: null,
			renew: null,
			running: null,
		},
		handedOver: null,
		files: { brief, plan: null, design: null },
		thenLine: null,
	}
}

/** A reviewer station run whole, on the profile row. */
async function stationProbe(context: LiveContext): Promise<LiveProbeRecord> {
	const { profile: row } = rowsOf(context)
	function record(profile: Extract<LiveProbeRecord, { probe: 'P4' }>['profile']): LiveProbeRecord {
		return { probe: 'P4', profile }
	}
	return await inFolder(context, async function station(folder) {
		const plan = stationPlanOf({ prime: primeOf(folder), row, vocabulary: context.vocabulary })
		if (isStationRefusal(plan)) return record({ kind: 'failed', line: plan.line })
		const answer = await onAgent({
			context,
			row,
			folder,
			async use(connection) {
				const bound = context.clock.setTimeout({
					callback: () => void connection.stop(),
					milliseconds: LIVE_PROBE_BOUND_MILLISECONDS,
				})
				try {
					return await runStationSession({
						connection,
						plan: { ...plan, open: { ...plan.open, resolved: LIVE_TIER } },
						bounds: BOUNDS,
						clock: context.clock,
					})
				} finally {
					context.clock.clearTimeout(bound)
				}
			},
		})
		if ('refusal' in answer) return record(failedOf(answer))
		const { session, result } = answer
		if ('refusal' in session) return record(failedOf(session))
		if (result === undefined) throw new Error('an opened session with no result')
		return record({ kind: 'ran', result, alias: LIVE_TIER.model })
	})
}

/** One run of the print form with the words of a `read` session. */
async function printProbe(context: LiveContext): Promise<LiveProbeRecord> {
	const [agent] = context.rows.print
	if (agent === undefined || context.findExecutable({ word: agent.command }) === undefined) {
		return { probe: 'P5', profile: { kind: 'absent' } }
	}
	return await inFolder(context, async function print(folder) {
		const { config } = openOf({ folder, access: 'read' })
		const words = printWordsOf({ profile: agent.profile, resolved: LIVE_TIER, config })
		if ('refusal' in words) return { probe: 'P5', profile: failedOf(words) }
		const observation = await runPrint({
			agent,
			cwd: folder,
			words,
			prompt: LIVE_PROMPTS.print,
			clock: context.clock,
			bounds: BOUNDS,
			runChild: context.runChild,
		})
		const verdict = verdictOf({
			text: observation.resultText ?? '',
			allowed: LIVE_VERDICT_WORDS,
		})
		return {
			probe: 'P5',
			profile: { kind: 'ran', observation, ...(verdict !== undefined && { verdict }) },
		}
	})
}

async function commandProbe(context: LiveContext): Promise<LiveProbeRecord> {
	const { profile: row } = rowsOf(context)
	const profile = await inFolder(context, async function command(folder) {
		const open = openOf({ folder, access: 'edit' })
		return await sessionOf({ context, row, folder, open, prompt: LIVE_PROMPTS.command })
	})
	return { probe: 'P6', profile }
}

/** Every probe, one after the other, in order. */
export async function liveRecordsOf(context: LiveContext): Promise<readonly LiveProbeRecord[]> {
	const probeServer = { name: LIVE_PROBE_SERVER, ...context.probeServer, env: {} }
	return [
		await pinsProbe(context),
		await pairProbe({
			context,
			probe: 'P1',
			prompt: LIVE_PROMPTS.mcp,
			mcpServers: [probeServer],
		}),
		await pairProbe({ context, probe: 'P2', prompt: LIVE_PROMPTS.plan }),
		await settingsProbe(context),
		await stationProbe(context),
		await printProbe(context),
		await commandProbe(context),
	]
}
