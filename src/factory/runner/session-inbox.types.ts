import type { JsonRpcAnswer, JsonRpcHandlers } from './json-rpc.types.ts'

/** What a session hears from its agent: notifications, requests it must answer, and stdout that is not protocol. */
export type SessionSink = {
	onNotification(params: { method: string; params: unknown }): void
	onRequest(params: { method: string; params: unknown }): Promise<JsonRpcAnswer>
	onFault(params: { detail: string }): void
}

/** The connection's handlers, and where sessions attach to hear what concerns them. */
export type AgentInbox = {
	handlers: JsonRpcHandlers
	/** Routes the session's own messages to the sink; returns the detach. */
	attach(params: { sessionId: string; sink: SessionSink }): () => void
}
