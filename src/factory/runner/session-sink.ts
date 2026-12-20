import { escapedModeOf, sessionUpdateOf } from './mode-escape.ts'
import { usageUpdateOf } from './observation.ts'
import { JSON_RPC_METHOD_NOT_FOUND, UNSERVED_REQUEST_MESSAGE } from './runner.constants.ts'
import { ACP_CLIENT_METHODS } from './start-agent.constants.ts'

import type { EventHub } from './event-hub.types.ts'
import type { UsageUpdateFact } from './observation.types.ts'
import type { PermissionDesk } from './permission-desk.types.ts'
import type { PromptTurns } from './runner-session.types.ts'
import type { SessionSink } from './session-inbox.types.ts'
import type { VendorProfile } from './session-options.types.ts'

/**
 * What a session does with what its agent sends: updates and notices become events (a mode left mid-turn goes to the
 * turns, R4), permission requests go to the desk, any other request is answered `-32601` (R14), a framing fault
 * ends the turn and stops the agent (R19).
 */
export function sessionSinkOf(params: {
	profile: VendorProfile
	hub: EventHub
	desk: PermissionDesk
	turns: PromptTurns
	/** Hears each `usage_update` the agent sends. */
	onUsage(fact: UsageUpdateFact): void
	stopAgent(): Promise<unknown>
}): SessionSink {
	const { profile, hub, desk, turns, onUsage, stopAgent } = params

	function onUpdate(each: { params: unknown }): void {
		const update = sessionUpdateOf(each)
		if (update === undefined) return
		hub.emit({ kind: 'update', update })
		const usage = usageUpdateOf({ update })
		if (usage !== undefined) onUsage(usage)
		const mode = escapedModeOf({
			update,
			modeConfigId: profile.configIds.mode,
			by: profile.configLookup,
			askedMode: profile.askMode,
		})
		if (mode !== undefined) turns.modeEscaped({ mode })
	}

	return {
		onNotification(each) {
			if (each.method === ACP_CLIENT_METHODS.sessionUpdate) return onUpdate(each)
			hub.emit({ kind: 'notice', method: each.method, params: each.params })
		},
		async onRequest(each) {
			if (each.method === ACP_CLIENT_METHODS.requestPermission)
				return desk.request({ params: each.params })
			hub.emit({ kind: 'unsupported-request', method: each.method })
			return { error: { code: JSON_RPC_METHOD_NOT_FOUND, message: UNSERVED_REQUEST_MESSAGE } }
		},
		onFault(each) {
			turns.faulted(each)
			stopAgent().catch(function ignoreStopFault() {})
		},
	}
}
