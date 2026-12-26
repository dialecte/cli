import { chmodSync } from 'node:fs'
import { createServer } from 'node:net'

import { stationRefusalOf } from '../station/station-refusal.ts'
import { relaySocketRemovedOf } from './relay-folder.ts'
import { relayHistoryOf } from './relay-history.ts'
import { relayReadersOf } from './relay-readers.ts'
import { relayTalkOf } from './relay-talk.ts'
import { RELAY_LIMITS, RELAY_SOCKET_MODE } from './relay.constants.ts'

import type { RunnerSession } from '../runner.types.ts'
import type { StationRunRefusal } from '../station/station-run.types.ts'
import type {
	OutsideInput,
	Relay,
	RelayAddress,
	RelayHello,
	RelayLimits,
	RelayReaders,
} from './relay.types.ts'
import type { Server } from 'node:net'

/**
 * Listens at the address and relays the session to its readers (design SO5-A section 4): the hello, the history and
 * the live events in order, then one `ended` frame when the run closes the relay. The reader's frames are handled by
 * the talk side. The socket is made owner-only once it listens.
 */
export async function startRelay(params: {
	session: RunnerSession
	address: RelayAddress
	hello: Omit<RelayHello, 'schema' | 'type' | 'historyCut'>
	onStop(): void
	onOutside?(input: OutsideInput): void
	limits?: Partial<RelayLimits>
}): Promise<Relay | StationRunRefusal> {
	const { session, address, hello, onStop, onOutside } = params
	const limits: RelayLimits = { ...RELAY_LIMITS, ...params.limits }
	const history = relayHistoryOf({ limit: limits.historyEvents })
	const talk = relayTalkOf({ session, onStop, ...(onOutside !== undefined && { onOutside }) })
	const readers = relayReadersOf({ limits, history, hello, talk })
	const unsubscribe = session.subscribe({
		listener(event) {
			readers.broadcast({ frame: history.add(event) })
		},
	})
	const server = createServer((socket) => readers.join({ socket }))
	const refusal = await listeningOf({ server, address })
	if (refusal !== undefined) {
		unsubscribe()
		return refusal
	}
	return {
		outside: talk.outside,
		settle: talk.settle,
		detach: unsubscribe,
		async close({ outcome, exit }) {
			// a run that threw closes unsettled, while readers may still send
			talk.seal()
			unsubscribe()
			server.close()
			relaySocketRemovedOf({ address })
			const flushed = readers.finish({ frame: { type: 'ended', outcome, exit } })
			// an interrupted run waits for no reader
			if (outcome.kind === 'stopped' && outcome.by === 'interrupt') return
			await flushedWithin({ flushed, readers, milliseconds: limits.backlogWaitMilliseconds })
		},
	}
}

/** Waits for the readers' queues, at most `milliseconds` in all, then destroys what is left. */
async function flushedWithin(params: {
	flushed: Promise<void>
	readers: RelayReaders
	milliseconds: number
}): Promise<void> {
	const { flushed, readers, milliseconds } = params
	let timer: NodeJS.Timeout | undefined
	const bound = new Promise<void>((resolve) => {
		timer = setTimeout(() => {
			readers.destroy()
			resolve()
		}, milliseconds)
	})
	await Promise.race([flushed, bound])
	clearTimeout(timer)
}

/** Listens at the address and makes the socket owner-only, or says why it could not. */
function listeningOf(params: {
	server: Server
	address: RelayAddress
}): Promise<StationRunRefusal | undefined> {
	const { server, address } = params
	function refusalOf(error: unknown): StationRunRefusal {
		return stationRefusalOf({
			refusal: 'relay-folder-unsafe',
			values: {
				path: address.path,
				why: error instanceof Error ? error.message : String(error),
			},
		})
	}
	return new Promise((resolve) => {
		server.once('error', (error) => resolve(refusalOf(error)))
		server.listen(address.path, () => {
			try {
				chmodSync(address.path, RELAY_SOCKET_MODE)
				resolve(undefined)
			} catch (error) {
				server.close()
				resolve(refusalOf(error))
			}
		})
	})
}
