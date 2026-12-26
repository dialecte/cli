/**
 * The one line reader (design SO5-A section 4.1): it splits on `\n` only. U+2028 and U+2029, which `JSON.stringify`
 * leaves raw, stay inside their line.
 */
import { LINE_SEPARATOR } from './line-reader.constants.ts'

import type { Readable } from 'node:stream'

/** What a chunk adds to the part of a line already held: the lines it completes, and the part still open. */
export function linesOf(params: { pending: string; chunk: string }): {
	lines: string[]
	pending: string
} {
	const lines = `${params.pending}${params.chunk}`.split(LINE_SEPARATOR)
	const pending = lines.pop() ?? ''
	return { lines, pending }
}

/**
 * Gives each line of `input` to `onLine`, then calls `onEnd`: a trailing carriage return is stripped, a last line with
 * no newline is given at the end. Only the new chunk is scanned; the parts of an open line are kept apart.
 */
export function lineReaderOf(params: {
	input: Readable
	onLine(line: string): void
	onEnd(): void
}): void {
	const { input, onLine, onEnd } = params
	let parts: string[] = []
	let ended = false

	function give(last: string): void {
		const line = `${parts.join('')}${last}`
		parts = []
		onLine(line.endsWith('\r') ? line.slice(0, -1) : line)
	}

	function end(): void {
		if (ended) return
		ended = true
		if (parts.length > 0) give('')
		onEnd()
	}

	input.setEncoding('utf8')
	input.on('data', function read(chunk: string) {
		const [first = '', ...rest] = chunk.split(LINE_SEPARATOR)
		if (rest.length === 0) {
			if (first !== '') parts.push(first)
			return
		}
		const open = rest.pop() ?? ''
		give(first)
		for (const line of rest) give(line)
		if (open !== '') parts.push(open)
	})
	input.on('end', end)
	// a stream destroyed before its end still closes
	input.on('close', end)
}
