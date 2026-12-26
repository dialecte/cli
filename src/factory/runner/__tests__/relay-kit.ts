/** What the relay cases share: a short owner-only state home, and a reader over the relay's socket that never throws. */
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { connect } from 'node:net'
import { join } from 'node:path'

import type { RelayAddress, RelayFrameIn, RelayFrameOut } from '../relay/relay.types.ts'
import type { StationRunRefusal } from '../station/station-run.types.ts'
import type { Socket } from 'node:net'

/** The bound a `waitFor` holds by default, under the suite's `testTimeout`. */
export const READER_WAIT_MILLISECONDS = 10_000

/** How often `waitFor` looks at the frames. */
const READER_POLL_MILLISECONDS = 10

/** A state home short enough for a socket address, and the environment that points at it. */
export type ShortStateHome = {
	path: string
	env: { XDG_STATE_HOME: string }
	dispose(): void
}

/** A reader of the relay: the frames it got, and what it may send. */
export type RelayReader = {
	frames(): readonly RelayFrameOut[]
	send(frame: RelayFrameIn): void
	waitFor(params: { type: RelayFrameOut['type']; ms?: number }): Promise<RelayFrameOut | undefined>
	stopReading(): void
	close(): void
}

/** A folder of mode 0700 under `/tmp` (the default temporary folder of macOS makes an address too long). */
export function shortStateHome(): ShortStateHome {
	const path = mkdtempSync(join(realpathSync.native('/tmp'), 'r-'))
	function dispose(): void {
		rmSync(path, { recursive: true, force: true })
	}
	return { path, env: { XDG_STATE_HOME: path }, dispose }
}

/**
 * A reader over `node:net`, in process. It never throws: a refused connect, a connect that throws at once on an
 * empty or invalid path and a refusal given as the address are held as its state (`frames()` answers `[]`, `send` does
 * nothing, `waitFor` answers undefined at its bound).
 */
export function readerOf(params: { address: RelayAddress | StationRunRefusal }): RelayReader {
	const received: RelayFrameOut[] = []
	let socket: Socket | undefined = connectedTo(params.address)
	let pending = ''
	socket?.setEncoding('utf8')
	socket?.on('data', function onData(chunk: string) {
		const lines = `${pending}${chunk}`.split('\n')
		pending = lines.pop() ?? ''
		for (const line of lines) {
			const frame = parsedFrameOf(line)
			if (frame !== undefined) received.push(frame)
		}
	})
	socket?.on('error', function onError() {
		socket = undefined
	})

	function frames(): readonly RelayFrameOut[] {
		return received
	}
	function send(frame: RelayFrameIn): void {
		if (socket !== undefined && !socket.destroyed) socket.write(`${JSON.stringify(frame)}\n`)
	}
	async function waitFor(params: {
		type: RelayFrameOut['type']
		ms?: number
	}): Promise<RelayFrameOut | undefined> {
		const until = Date.now() + (params.ms ?? READER_WAIT_MILLISECONDS)
		for (;;) {
			const found = received.find(function isType(frame) {
				return frame.type === params.type
			})
			if (found !== undefined || Date.now() >= until) return found
			await new Promise<void>(function waitOut(resolve) {
				setTimeout(resolve, READER_POLL_MILLISECONDS)
			})
		}
	}
	function stopReading(): void {
		socket?.pause()
	}
	function close(): void {
		socket?.destroy()
	}
	return { frames, send, waitFor, stopReading, close }
}

/** The connection to the address, or undefined: a refusal given as the address, or a connect that throws. */
function connectedTo(address: RelayAddress | StationRunRefusal): Socket | undefined {
	if (!('path' in address)) return undefined
	try {
		return connect(address.path)
	} catch {
		return undefined
	}
}

function parsedFrameOf(line: string): RelayFrameOut | undefined {
	try {
		return JSON.parse(line) as RelayFrameOut
	} catch {
		return undefined
	}
}
