/** What every probe of the live check starts from: the rows, a scratch folder, a fresh agent and one turn. */
import { realpathSync, rmSync } from 'node:fs'

import { RUN_BUDGET } from '../run-budget.constants.ts'
import { startAgent } from '../start-agent.ts'
import { DIALECTE_RUNNER_AGENT_ENV } from '../station/run-station.constants.ts'
import { closeFollowUpOf } from '../station/stall-watch.ts'
import { LIVE_PROBE_BOUND_MILLISECONDS, LIVE_TIER } from './live-check.constants.ts'

import type {
	AgentConnection,
	OpenSession,
	PinnedAgent,
	RunnerEvent,
	RunnerRefusal,
	StationAccess,
} from '../runner.types.ts'
import type { SessionConfig } from '../session-options.types.ts'
import type { LiveContext, LiveFailed, LiveSession } from './live-check.types.ts'

export const BOUNDS = { stallMs: LIVE_PROBE_BOUND_MILLISECONDS, budget: RUN_BUDGET }

/** The pinned row the probes run, and the same agent with its own defaults: the control. */
export function rowsOf(context: LiveContext): { profile: PinnedAgent; control: PinnedAgent } {
	const [row] = context.rows.acp
	if (row === undefined) throw new Error('no pinned agent row to check')
	return { profile: row, control: { ...row, profile: 'acp-generic', expects: [] } }
}

export function failedOf(refusal: RunnerRefusal): LiveFailed {
	return { kind: 'failed', line: refusal.line, refusalId: refusal.refusal }
}

/** `use` in a new scratch folder, removed after. */
export async function inFolder<Value>(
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
export async function onAgent<Value>(params: {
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

/** A session on the cheapest model that allows no permission: every request is held, `sessionOf` rejects it. */
export function openOf(params: {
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
		permissionRule: () => ({ decision: 'ask' }),
	}
}

/** One turn of one session, everything it said kept, a held request rejected at once; a turn past the bound is cancelled, then its agent stopped. */
export async function sessionOf(params: {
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
			session.subscribe({
				listener(event) {
					events.push(event)
					if (event.kind !== 'permission-asked') return
					session.answerPermission({ requestId: event.requestId, decision: 'reject' })
				},
			})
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
