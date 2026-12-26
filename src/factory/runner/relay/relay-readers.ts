import { linesOf } from '../line-reader.ts'
import { relayTooLongLineOf } from './relay-talk.ts'
import { relayWriterOf } from './relay-writer.ts'
import { RELAY_UNKNOWN_FRAME_ID } from './relay.constants.ts'

import type {
	RelayFrameOut,
	RelayHello,
	RelayHistory,
	RelayLimits,
	RelayReaders,
	RelayTalk,
	RelayWriter,
} from './relay.types.ts'

/**
 * The readers of a relay: each new socket gets the hello and the history, then every frame broadcast. A reader that
 * makes no progress, falls too far behind, errors or sends a line past the limit is dropped alone; a silent one never
 * is.
 */
export function relayReadersOf(params: {
	limits: RelayLimits
	history: RelayHistory
	hello: Omit<RelayHello, 'schema' | 'type' | 'historyCut'>
	talk: RelayTalk
}): RelayReaders {
	const { limits, history, hello, talk } = params
	const writers = new Set<RelayWriter>()

	function isTooLong(text: string): boolean {
		return Buffer.byteLength(text) > limits.frameLineLimit
	}

	/** A line past the limit: refused, and the reader closed after its refusal. */
	function dropTooLong(writer: RelayWriter): void {
		writer.refuse({
			frame: {
				type: 'ack',
				id: RELAY_UNKNOWN_FRAME_ID,
				result: 'refused',
				line: relayTooLongLineOf({ limit: limits.frameLineLimit }),
			},
		})
	}

	/** The part of a line still open after the chunk; a reader dropped on the way keeps nothing. */
	function read(each: { writer: RelayWriter; pending: string; chunk: string }): string {
		const { writer } = each
		if (!writer.isRead()) return ''
		const lines = linesOf({ pending: each.pending, chunk: each.chunk })
		for (const line of lines.lines) {
			if (isTooLong(line)) {
				dropTooLong(writer)
				return ''
			}
			talk.handle({ line, reply: (frame) => writer.ack({ frame }) })
		}
		if (!isTooLong(lines.pending)) return lines.pending
		dropTooLong(writer)
		return ''
	}

	return {
		join({ socket }) {
			socket.setEncoding('utf8')
			const writer = relayWriterOf({ socket, limits })
			writers.add(writer)
			let pending = ''
			socket.on('error', () => socket.destroy())
			socket.on('close', () => writers.delete(writer))
			socket.on('data', (chunk: string) => {
				pending = read({ writer, pending, chunk })
			})
			// the history is copied here, in the step that counts its cut and joins the reader
			const greeting: RelayFrameOut = {
				...hello,
				schema: 1,
				type: 'hello',
				historyCut: history.cut(),
			}
			writer.replay({ frames: [greeting, ...history.frames()] })
		},
		broadcast({ frame }) {
			for (const writer of writers) writer.send({ frame })
		},
		async finish({ frame }) {
			const flushed = Array.from(writers, function lastOf(writer) {
				writer.finish({ frame })
				return writer.flushed
			})
			await Promise.all(flushed)
		},
		destroy() {
			for (const writer of writers) writer.destroy()
		},
	}
}
