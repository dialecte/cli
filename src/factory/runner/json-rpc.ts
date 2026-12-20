import { createInterface } from 'node:readline'

import { isRecord } from '../../lib/knowledge/ask/read-report-fields.ts'
import {
	JSON_RPC_CONNECTION_CLOSED,
	JSON_RPC_INTERNAL_ERROR,
	JSON_RPC_VERSION,
} from './json-rpc.constants.ts'

import type {
	JsonRpcAnswer,
	JsonRpcConnection,
	JsonRpcError,
	JsonRpcHandlers,
	OpenJsonRpcParams,
	PendingRequests,
	TakePending,
} from './json-rpc.types.ts'

/** Frames ndjson JSON-RPC 2.0 over a stream pair: requests, notifications, agent requests, framing faults. */
export function openJsonRpc(params: OpenJsonRpcParams): JsonRpcConnection {
	const { input, output, handlers } = params
	const pending: PendingRequests = new Map()
	let nextId = 1
	let closed = false

	// a write to a gone agent is not a crash: its requests end with the closed answer
	output.on('error', function ignoreWriteError() {})

	function send(message: Readonly<Record<string, unknown>>): void {
		if (closed || output.writableEnded) return
		output.write(`${JSON.stringify({ jsonrpc: JSON_RPC_VERSION, ...message })}\n`)
	}

	function takePending(id: number): ((answer: JsonRpcAnswer) => void) | undefined {
		const resolve = pending.get(id)
		pending.delete(id)
		return resolve
	}

	const lines = createInterface({ input })
	lines.on('line', function onLine(line) {
		routeLine({ line, handlers, takePending, send })
	})
	function closeAll(): void {
		closed = true
		for (const resolve of pending.values()) resolve(closedAnswer())
		pending.clear()
	}
	lines.on('close', closeAll)

	return {
		request(request) {
			if (closed || output.writableEnded) return Promise.resolve(closedAnswer())
			const id = nextId++
			return new Promise<JsonRpcAnswer>(function waitFor(resolve) {
				pending.set(id, resolve)
				send({ id, method: request.method, params: request.params })
			})
		},
		notify(notification) {
			send({ method: notification.method, params: notification.params })
		},
		closeAll,
		end() {
			output.end()
		},
	}
}

function closedAnswer(): JsonRpcAnswer {
	return { error: { code: JSON_RPC_CONNECTION_CLOSED, message: 'the connection is closed' } }
}

/** Hands one line to the handler that owns its kind: a response, a notification or an agent request. */
function routeLine(params: {
	line: string
	handlers: JsonRpcHandlers
	takePending: TakePending
	send(message: Readonly<Record<string, unknown>>): void
}): void {
	const { line, handlers, takePending, send } = params
	if (line.trim() === '') return
	const message = parsedMessage(line)
	if (typeof message === 'string') return handlers.onFault({ line, detail: message })
	if (typeof message.method !== 'string')
		return onResponse({ line, message, takePending, onFault: handlers.onFault })
	const { method, id } = message
	if (id === undefined) return handlers.onNotification({ method, params: message.params })
	handlers.onRequest({ method, params: message.params }).then(
		function answered(answer) {
			send({ id, ...answer })
		},
		function failed(error: unknown) {
			send({
				id,
				error: {
					code: JSON_RPC_INTERNAL_ERROR,
					message: error instanceof Error ? error.message : String(error),
				},
			})
		},
	)
}

function onResponse(params: {
	line: string
	message: Record<string, unknown>
	takePending: TakePending
	onFault: JsonRpcHandlers['onFault']
}): void {
	const { line, message, takePending, onFault } = params
	const { id } = message
	const error = errorOf(message.error)
	if (typeof id !== 'number') return onFault({ line, detail: 'a response to no request' })
	if (error === undefined && !('result' in message))
		return onFault({ line, detail: 'a response with neither result nor error' })
	const resolve = takePending(id)
	if (resolve === undefined) return onFault({ line, detail: 'a response to no request' })
	resolve(error === undefined ? { result: message.result } : { error })
}

/** A JSON-RPC 2.0 message, or why the line is not one. */
function parsedMessage(line: string): Record<string, unknown> | string {
	let message: unknown
	try {
		message = JSON.parse(line)
	} catch {
		return 'not JSON'
	}
	if (!isRecord(message)) return 'not a JSON object'
	if (message.jsonrpc !== JSON_RPC_VERSION) return `not a ${JSON_RPC_VERSION} message`
	return message
}

function errorOf(value: unknown): JsonRpcError | undefined {
	if (!isRecord(value) || typeof value.code !== 'number' || typeof value.message !== 'string')
		return undefined
	return { code: value.code, message: value.message, data: value.data }
}
