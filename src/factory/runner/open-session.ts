import { isRecord } from '../../lib/knowledge/ask/read-report-fields.ts'
import { applySettings } from './apply-settings.ts'
import { requirementFaults } from './capabilities.ts'
import { configOptionsOf } from './config-options.ts'
import { PROFILES } from './profiles/profiles.constants.ts'
import { refusalOf } from './refusal.ts'
import { closeAgentSession, sessionOf } from './runner-session.ts'
import { JSON_RPC_AUTH_REQUIRED } from './runner.constants.ts'
import { takeSessionLock } from './session-lock.ts'
import { SESSION_REQUEST_METHODS } from './start-agent.constants.ts'

import type { JsonRpcError } from './json-rpc.types.ts'
import type { OpenSessionContext } from './open-session.types.ts'
import type { OpenSession, RunnerRefusal, RunnerSession } from './runner.types.ts'
import type { SessionLock } from './session-lock.types.ts'
import type { SessionOptions } from './session-options.types.ts'

/**
 * Opens a session: new, resume or load, with the lock (R9), the profile's options and the servers on the request
 * (R3), then model, effort and mode re-sent and read back (R1, R2), the sandbox failing closed (R10).
 */
export async function openSessionOf(params: {
	open: OpenSession
	context: OpenSessionContext
}): Promise<RunnerSession | RunnerRefusal> {
	const { open, context } = params
	const { agent, capabilities, rpc, signIn, stateHome } = context
	const profile = PROFILES[agent.profile]

	const requires = open.how === 'new' ? open.requires : [...open.requires, open.how]
	const [missing] = requirementFaults({ requires, capabilities })
	if (missing !== undefined) return missing
	const options = profile.sessionOptions({ config: open.config, capabilities })
	if ('refusal' in options) return options

	function lockOf(sessionId: string): SessionLock | RunnerRefusal {
		return takeSessionLock({ stateHome, agentId: agent.id, sessionId })
	}
	let lock: SessionLock | undefined
	if (open.how !== 'new') {
		const taken = lockOf(open.sessionId)
		if ('refusal' in taken) return taken
		lock = taken
	}

	const answer = await rpc.request({
		method: SESSION_REQUEST_METHODS[open.how],
		params: sessionRequestOf({ open, options, cwd: context.cwd }),
	})
	if ('error' in answer) {
		lock?.release()
		return requestRefusalOf({ error: answer.error, signIn })
	}

	let sessionId: string
	if (open.how === 'new') {
		const returned = isRecord(answer.result) ? answer.result.sessionId : undefined
		if (typeof returned !== 'string')
			return refusalOf({ refusal: 'session-refused', detail: 'the agent returned no session id' })
		const taken = lockOf(returned)
		if ('refusal' in taken) {
			await closeAgentSession({ rpc, capabilities, sessionId: returned })
			return taken
		}
		lock = taken
		sessionId = returned
	} else sessionId = open.sessionId
	if (lock === undefined)
		throw new Error('unreachable: the session lock is taken before the settings')

	const applied = await applySettings({
		rpc,
		profile,
		sessionId,
		resolved: open.resolved,
		advertised: configOptionsOf({ answer: answer.result }),
	})
	if ('refusal' in applied) {
		await closeAgentSession({ rpc, capabilities, sessionId })
		lock.release()
		return applied
	}
	return sessionOf({
		...context,
		protocolVersion: agent.protocolVersion,
		open,
		sessionId,
		applied,
		lock,
	})
}

/** The one request that opens a session, whatever way: the servers and options of the profile on `new`, `resume` and `load` (R3). */
function sessionRequestOf(params: {
	open: OpenSession
	options: SessionOptions
	cwd: string
}): Record<string, unknown> {
	const { open, options, cwd } = params
	return {
		...(open.how === 'new' ? {} : { sessionId: open.sessionId }),
		cwd,
		mcpServers: options.mcpServers,
		_meta: options.meta,
	}
}

/** What a failed session request means: the agent's own sign-in at -32000, else a refusal naming its message (R10, R15). */
function requestRefusalOf(params: { error: JsonRpcError; signIn: string }): RunnerRefusal {
	const { error, signIn } = params
	if (error.code === JSON_RPC_AUTH_REQUIRED)
		return refusalOf({ refusal: 'sign-in-needed', detail: signIn === '' ? error.message : signIn })
	return refusalOf({ refusal: 'session-refused', detail: error.message })
}
