/**
 * What the relay cases without a station run share: a session that only holds its listeners, a relay started on it
 * in an owner-only folder, and a raw reader that can stop reading and says when the relay closed it.
 */
import { mkdirSync } from 'node:fs'
import { connect } from 'node:net'
import { join } from 'node:path'

import { shortStateHome } from '../../factory/runner/__tests__/relay-kit.ts'
import { startRelay } from '../../factory/runner/relay/relay-server.ts'

import type { ShortStateHome } from '../../factory/runner/__tests__/relay-kit.ts'
import type {
	OutsideInput,
	Relay,
	RelayAddress,
	RelayFrameOut,
	RelayLimits,
} from '../../factory/runner/relay/relay.types.ts'
import type { RunnerEvent, RunnerSession } from '../../factory/runner/runner.types.ts'
import type { StationRunRefusal } from '../../factory/runner/station/station-run.types.ts'

/** A session of the relay's side: it counts what the relay passes to it, and plays the events the case gives. */
export type SessionDouble = {
	session: RunnerSession
	emit(event: RunnerEvent): void
	listeners(): number
	prompts: { text: string; from: string }[]
}

/** A relay started on a session double, in a folder of its own. */
export type DirectRelay = {
	home: ShortStateHome
	address: RelayAddress
	double: SessionDouble
	started: Relay | StationRunRefusal
	outside: OutsideInput[]
	stops: number[]
}

/** A reader over raw `node:net`: its text, whether the relay closed it, and a way to stop reading. */
export type RawReader = {
	text(): string
	closed(): boolean
	write(text: string): void
	pause(): void
	resume(): void
	destroy(): void
}

export function sessionDoubleOf(): SessionDouble {
	const listeners = new Set<(event: RunnerEvent) => void>()
	const prompts: { text: string; from: string }[] = []
	const session = {
		sessionId: 'session-double',
		how: 'new',
		prompt: async (params: { text: string; from: string }) => {
			prompts.push(params)
			return { kind: 'ended', stopReason: 'end_turn' }
		},
		cancel: async () => undefined,
		answerPermission: () => ({ result: 'not-pending' }),
		pendingPermissions: () => [],
		subscribe: (params: { listener: (event: RunnerEvent) => void }) => {
			listeners.add(params.listener)
			return () => listeners.delete(params.listener)
		},
		observation: () => ({}),
		close: async () => ({}),
	} as unknown as RunnerSession
	return {
		session,
		prompts,
		listeners: () => listeners.size,
		emit: (event) => {
			// a snapshot: a listener may unsubscribe while the event is delivered
			for (const listener of Array.from(listeners)) listener(event)
		},
	}
}

/** The one-line text event the cases play. */
export function textEventOf(text: string): RunnerEvent {
	return {
		kind: 'update',
		update: {
			sessionUpdate: 'agent_message_chunk',
			content: { type: 'text', text },
		},
	}
}

/** Starts a relay on a session double; the case calls `home.dispose()` once it is over. */
export async function directRelayOf(
	params: { limits?: Partial<RelayLimits> } = {},
): Promise<DirectRelay> {
	const home = shortStateHome()
	const folder = join(home.path, 'relay')
	mkdirSync(folder, { mode: 0o700 })
	const address = { path: join(folder, 'double.sock') }
	const double = sessionDoubleOf()
	const outside: OutsideInput[] = []
	const stops: number[] = []
	const started = await startRelay({
		session: double.session,
		address,
		hello: {
			sessionId: 'session-double',
			agentPin: 'double@1',
			lot: '0001-double',
			station: 'test-writer',
			step: 1,
			round: null,
			run: 'run-double',
		},
		onStop: () => stops.push(1),
		onOutside: (input) => outside.push(input),
		...(params.limits === undefined ? {} : { limits: params.limits }),
	})
	return { home, address, double, started, outside, stops }
}

/** A reader over `node:net` that never throws: a failed connect leaves it closed with no text. */
export function rawReaderOf(params: { address: RelayAddress }): RawReader {
	let text = ''
	let closed = false
	const socket = connect(params.address.path)
	socket.setEncoding('utf8')
	socket.on('data', (chunk: string) => {
		text += chunk
	})
	socket.on('error', () => {
		closed = true
	})
	socket.on('close', () => {
		closed = true
	})
	return {
		text: () => text,
		closed: () => closed,
		write: (data) => {
			if (!socket.destroyed) socket.write(data)
		},
		pause: () => socket.pause(),
		resume: () => socket.resume(),
		destroy: () => socket.destroy(),
	}
}

/** The frames a raw reader's text holds, one JSON line each (a cut last line left out). */
export function rawFramesOf(reader: RawReader): RelayFrameOut[] {
	const lines = reader.text().split('\n')
	lines.pop()
	return lines.flatMap(function frameOf(line) {
		try {
			return [JSON.parse(line) as RelayFrameOut]
		} catch {
			return []
		}
	})
}

const closedRelays = new WeakSet<object>()

/** Closes the relay of a direct case with an ended outcome, once; nothing when it did not start or is closed already. */
export async function closeOf(direct: DirectRelay): Promise<void> {
	const { started } = direct
	if (!('close' in started) || closedRelays.has(started)) return
	closedRelays.add(started)
	await started.close({ outcome: { kind: 'ended', stopReason: 'end_turn' }, exit: 0 })
}
