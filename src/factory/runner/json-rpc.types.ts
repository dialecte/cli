import type { Readable, Writable } from 'node:stream'

export type JsonRpcError = { code: number; message: string; data?: unknown }

/** What answers a request: a result, or a JSON-RPC error. */
export type JsonRpcAnswer = { result: unknown } | { error: JsonRpcError }

/** What the connection hands outward: agent notifications, agent requests, and lines that are not JSON-RPC. */
export type JsonRpcHandlers = {
	onNotification(params: { method: string; params: unknown }): void
	onRequest(params: { method: string; params: unknown }): Promise<JsonRpcAnswer>
	/** A line the agent wrote on stdout that is not a JSON-RPC 2.0 message (R19). */
	onFault(params: { line: string; detail: string }): void
}

/** ndjson JSON-RPC 2.0 over a stream pair. */
export type JsonRpcConnection = {
	request(params: { method: string; params?: unknown }): Promise<JsonRpcAnswer>
	notify(params: { method: string; params?: unknown }): void
	/** Answers every request still waiting as closed, and every later one: the agent is gone. */
	closeAll(): void
	/** Ends the writing side. */
	end(): void
}

export type OpenJsonRpcParams = { input: Readable; output: Writable; handlers: JsonRpcHandlers }

/** The requests sent and not answered yet, by id. */
export type PendingRequests = Map<number, (answer: JsonRpcAnswer) => void>

/** Takes a request's resolver out of the pending ones: undefined when no such request waits. */
export type TakePending = (id: number) => ((answer: JsonRpcAnswer) => void) | undefined
