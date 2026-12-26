/**
 * The MCP server of the live check's tool probe: one tool that takes nothing and answers `ok`, over standard input
 * and output. Never shipped.
 */
import { isRecord } from '../factory/is-record.ts'
import { lineReaderOf } from '../factory/runner/line-reader.ts'
import { LIVE_PROBE_TOOL } from '../factory/runner/live-check/live-check.constants.ts'
import { jsonOf, printOut } from '../lib/print/print.ts'

/** The answer to a request of `method`, or undefined for a method this server does not serve. */
function resultOf(params: { method: unknown; request: unknown }): object | undefined {
	const { method, request } = params
	if (method === 'initialize') {
		const asked = isRecord(request) ? request.protocolVersion : undefined
		return {
			protocolVersion: asked,
			capabilities: { tools: {} },
			serverInfo: { name: LIVE_PROBE_TOOL, version: '1' },
		}
	}
	if (method === 'tools/list') {
		const description = 'Answers ok.'
		const inputSchema = { type: 'object', properties: {} }
		return { tools: [{ name: LIVE_PROBE_TOOL, description, inputSchema }] }
	}
	if (method === 'tools/call') return { content: [{ type: 'text', text: 'ok' }] }
	return method === 'ping' ? {} : undefined
}

lineReaderOf({
	input: process.stdin,
	onLine(line) {
		if (line === '') return
		const message: unknown = JSON.parse(line)
		// a notification has no id and takes no answer
		if (!isRecord(message) || message.id === undefined) return
		const result = resultOf({ method: message.method, request: message.params })
		const answer =
			result === undefined ? { error: { code: -32_601, message: 'method not found' } } : { result }
		printOut({ stream: 'stdout', text: jsonOf({ jsonrpc: '2.0', id: message.id, ...answer }) })
	},
	onEnd() {},
})
