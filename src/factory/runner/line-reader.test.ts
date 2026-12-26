/**
 * The one line reader (design SO5-A section 4.1): it splits on `\n` only, so U+2028 and U+2029, which JSON leaves
 * raw, stay inside their line, and the runner and the agent read each other's messages whole.
 */
import { PassThrough } from 'node:stream'

import { END_TURN, promptTextsOf } from './__tests__/chat-kit.ts'
import { LIFECYCLE_SCRIPT, lifecycleKitOf, openOf } from './__tests__/lifecycle-kit.ts'
import { openJsonRpc } from './json-rpc.ts'
import { lineReaderOf } from './line-reader.ts'

import { afterEach, describe, expect, it } from 'vitest'

/** Feeds `chunks` to a stream, ends it, and answers once `onEnd` ran, or after a wait, what was told. */
async function readOf(chunks: readonly Buffer[]): Promise<string[]> {
	const input = new PassThrough()
	const told: string[] = []
	const ended = new Promise<void>((resolve) => {
		lineReaderOf({
			input,
			onLine: (line) => told.push(`line ${line}`),
			onEnd: () => {
				told.push('end')
				resolve()
			},
		})
	})
	for (const chunk of chunks) input.write(chunk)
	input.end()
	await ended
	return told
}

const CUT_CHARACTER = Buffer.from('é\n')

describe('lineReaderOf: chunks -> whole lines split on the line feed only, then the end', () => {
	it.each<{ name: string; chunks: Buffer[]; told: string[] }>([
		{
			name: 'L-12 a message holding U+2028 and U+2029 -> one line',
			chunks: [Buffer.from('a\u2028b\u2029c\n')],
			told: ['line a\u2028b\u2029c', 'end'],
		},
		{
			name: 'L-12 a character cut across two chunks -> whole',
			chunks: [CUT_CHARACTER.subarray(0, 1), CUT_CHARACTER.subarray(1)],
			told: ['line é', 'end'],
		},
		{
			name: 'L-12 a line cut across three chunks -> whole',
			chunks: [Buffer.from('ab'), Buffer.from('cd'), Buffer.from('e\nf'), Buffer.from('g\n')],
			told: ['line abcde', 'line fg', 'end'],
		},
		{
			name: 'L-12 a trailing carriage return -> stripped',
			chunks: [Buffer.from('a\r\n')],
			told: ['line a', 'end'],
		},
		{
			name: 'L-12 a last line with no newline -> delivered at the end, then the end',
			chunks: [Buffer.from('a\nb')],
			told: ['line a', 'line b', 'end'],
		},
	])('$name', async ({ chunks, told }) => {
		const read = await readOf(chunks)

		expect(read).toEqual(told)
	})
})

const kit = lifecycleKitOf()

afterEach(() => kit.cleanup())

describe('openJsonRpc and the agent: a message holding U+2028 -> one message', () => {
	it('L-12 an agent notification holding U+2028 and U+2029 -> one notification, no fault', async () => {
		const input = new PassThrough()
		const notified: unknown[] = []
		const faults: string[] = []
		openJsonRpc({
			input,
			output: new PassThrough(),
			handlers: {
				onNotification: (each) => notified.push(each.params),
				onRequest: async () => ({ result: null }),
				onFault: (each) => faults.push(each.line),
			},
		})

		input.end(`${JSON.stringify({ jsonrpc: '2.0', method: 'm', params: 'a\u2028b\u2029c' })}\n`)
		await new Promise((resolve) => input.on('close', resolve))

		expect({ notified, faults }).toEqual({ notified: ['a\u2028b\u2029c'], faults: [] })
	})

	it('L-12 a prompt holding U+2028 sent to the fake agent -> it reaches it as one line', async () => {
		const fake = kit.fakeOf({
			script: { ...LIFECYCLE_SCRIPT, turns: [{ steps: [], end: END_TURN }] },
		})
		const connection = await kit.start({ fake })
		const session = await connection.openSession(openOf())
		if ('refusal' in session) throw new Error(session.line)

		await session.prompt({ text: 'a\u2028b', from: 'runner' })

		expect(promptTextsOf(fake)).toEqual(['a\u2028b'])
	})
})
