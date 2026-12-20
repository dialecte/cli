import { isRecord } from '../../lib/knowledge/ask/read-report-fields.ts'
import { JSON_RPC_METHOD_NOT_FOUND, UNSERVED_REQUEST_MESSAGE } from './runner.constants.ts'
import { ACP_CLIENT_METHODS } from './start-agent.constants.ts'

import type { JsonRpcAnswer } from './json-rpc.types.ts'
import type { AgentInbox, SessionSink } from './session-inbox.types.ts'

/**
 * Routes what an agent sends to the session it is about: a `session/update` and an agent request by their own
 * session id, any other notification and every framing fault to all sessions. What is about no attached session is
 * dropped (a request of it gets `-32601`). `onFault` hears every fault first, sessions or not.
 */
export function inboxOf(params: {
	onFault(params: { line: string; detail: string }): void
}): AgentInbox {
	const sinks = new Map<string, SessionSink>()

	function sinkOf(value: unknown): SessionSink | undefined {
		const sessionId = isRecord(value) ? value.sessionId : undefined
		return typeof sessionId === 'string' ? sinks.get(sessionId) : undefined
	}

	return {
		handlers: {
			onNotification(each) {
				if (each.method === ACP_CLIENT_METHODS.sessionUpdate)
					return sinkOf(each.params)?.onNotification(each)
				for (const sink of sinks.values()) sink.onNotification(each)
			},
			async onRequest(each): Promise<JsonRpcAnswer> {
				const sink = sinkOf(each.params)
				if (sink !== undefined) return sink.onRequest(each)
				return { error: { code: JSON_RPC_METHOD_NOT_FOUND, message: UNSERVED_REQUEST_MESSAGE } }
			},
			onFault(each) {
				params.onFault(each)
				for (const sink of sinks.values()) sink.onFault({ detail: each.detail })
			},
		},
		attach({ sessionId, sink }) {
			sinks.set(sessionId, sink)
			return function detach() {
				if (sinks.get(sessionId) === sink) sinks.delete(sessionId)
			}
		},
	}
}
