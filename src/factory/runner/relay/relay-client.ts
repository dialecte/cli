import { connect } from 'node:net'

import { linesOf } from '../line-reader.ts'
import { stationRefusalOf } from '../station/station-refusal.ts'
import { relayAddressOf } from './relay-address.ts'
import { relayFolderOf } from './relay-folder.ts'
import { relayLineOf } from './relay-lines.ts'
import { RELAY_HELLO_WAIT_MILLISECONDS } from './relay.constants.ts'

import type { StateFolderLocation } from '../../../lib/store/store.types.ts'
import type { StationRunRefusal } from '../station/station-run.types.ts'
import type { LiveSession } from './live-sessions.types.ts'
import type {
	RelayAddress,
	RelayClient,
	RelayFrameIn,
	RelayFrameOut,
	RelayHello,
} from './relay.types.ts'

/** The frame lines a socket delivers, parsed; a line that is no JSON is left out. */
function frameOf(params: { line: string }): RelayFrameOut | undefined {
	try {
		return JSON.parse(params.line) as RelayFrameOut
	} catch {
		return undefined
	}
}

/**
 * Connects to the relay of a live session: the folder of `stateHome` checked as the run checked it, the address
 * derived from the lock's hash. Refuses `relay-socket-gone` when no socket is at the address, `relay-not-listening`
 * when the connect is refused, fails or closes before any hello, and `relay-no-hello` when the address answers no
 * hello within `RELAY_HELLO_WAIT_MILLISECONDS` (something else listens there, not a live run's relay). It never says
 * `session-not-live`: it is handed a live session.
 */
export async function connectRelay(params: {
	session: LiveSession
	stateHome: StateFolderLocation
	uid?: number
}): Promise<RelayClient | StationRunRefusal> {
	const { session, stateHome } = params
	const folder = relayFolderOf({ stateHome, ...(params.uid !== undefined && { uid: params.uid }) })
	if ('refusal' in folder) return folder
	const address = relayAddressOf({
		folder: folder.path,
		agentId: session.agentId,
		sessionId: session.sessionId,
	})
	if ('refusal' in address) return address
	return await helloOf({ address, sessionId: session.sessionId })
}

/** The refusal of a connect that gave no hello: the socket gone, or no relay listening at it. */
function unreachableOf(params: {
	address: RelayAddress
	sessionId: string
	code?: string
}): StationRunRefusal {
	const { address, sessionId, code } = params
	const values = { session: sessionId, path: address.path }
	if (code === 'ENOENT') return stationRefusalOf({ refusal: 'relay-socket-gone', values })
	return stationRefusalOf({
		refusal: 'relay-not-listening',
		values: {
			...values,
			code: code === undefined || code === 'ECONNREFUSED' ? '' : ` (${code})`,
		},
	})
}

/** The client once the address sends its hello, or the refusal when it is not a live relay. */
function helloOf(params: {
	address: RelayAddress
	sessionId: string
}): Promise<RelayClient | StationRunRefusal> {
	const { address, sessionId } = params
	return new Promise((resolve) => {
		const socket = connect(address.path)
		socket.setEncoding('utf8')
		const received: RelayFrameOut[] = []
		const listeners = new Set<(frame: RelayFrameOut) => void>()
		const closed = new Promise<void>((done) => socket.once('close', () => done()))
		let hello: RelayHello | undefined
		let pending = ''

		function refuse(refusal: StationRunRefusal): void {
			clearTimeout(timer)
			socket.destroy()
			resolve(refusal)
		}
		function noHello(): StationRunRefusal {
			return stationRefusalOf({
				refusal: 'relay-no-hello',
				values: { path: address.path, ms: RELAY_HELLO_WAIT_MILLISECONDS },
			})
		}
		function client(first: RelayHello): RelayClient {
			return {
				hello: first,
				frames: () => received,
				subscribe({ listener }) {
					listeners.add(listener)
					return () => listeners.delete(listener)
				},
				send(frame: RelayFrameIn) {
					if (!socket.destroyed) socket.write(relayLineOf({ frame }))
				},
				closed,
				close: () => socket.destroy(),
			}
		}
		function onFrame(frame: RelayFrameOut): void {
			if (hello !== undefined) {
				received.push(frame)
				for (const listener of listeners) listener(frame)
				return
			}
			if (frame.type !== 'hello') return refuse(noHello())
			hello = frame
			clearTimeout(timer)
			resolve(client(frame))
		}

		const timer = setTimeout(() => refuse(noHello()), RELAY_HELLO_WAIT_MILLISECONDS)
		socket.on('error', (error: NodeJS.ErrnoException) => {
			const code = error.code
			if (hello === undefined) {
				refuse(unreachableOf({ address, sessionId, ...(code !== undefined && { code }) }))
			}
		})
		socket.on('close', () => {
			if (hello === undefined) refuse(unreachableOf({ address, sessionId }))
		})
		socket.on('data', (chunk: string) => {
			const read = linesOf({ pending, chunk })
			pending = read.pending
			for (const line of read.lines) {
				const frame = frameOf({ line })
				if (frame !== undefined) onFrame(frame)
			}
		})
	})
}
