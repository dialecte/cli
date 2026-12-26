/**
 * What the relay cases over a station run share: the socket address of the run (its folder and name come from the
 * session lock's hash, written out here), a reader that waits for the socket to exist, and waits on frames that fail
 * by assertion and never by timeout.
 */
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { eventually } from '../../factory/runner/__tests__/chat-kit.ts'
import { lockFilesOf } from '../../factory/runner/__tests__/lifecycle-kit.ts'
import { readerOf } from '../../factory/runner/__tests__/relay-kit.ts'
import { sessionLockPath } from '../../factory/runner/session-lock.ts'

import type { RelayReader } from '../../factory/runner/__tests__/relay-kit.ts'
import type { RelayAddress, RelayFrameOut } from '../../factory/runner/relay/relay.types.ts'
import type { RunnerEvent } from '../../factory/runner/runner.types.ts'

/** How long a reader waits for the socket to exist, and a frame to come, by default. */
const SOCKET_WAIT_MILLISECONDS = 4_000

/** How long a reader waits for the socket of a run to appear: the relay kit's bound. */
const SOCKET_APPEAR_MILLISECONDS = 10_000

/** The address of the run whose lock sits under `home`: `<home>/dialecte/relay/<lock hash>.sock`; undefined with no lock. */
export function runAddressOf(params: { home: string }): RelayAddress | undefined {
	const [lock] = lockFilesOf(params.home)
	if (lock === undefined) return undefined
	return {
		path: join(params.home, 'dialecte', 'relay', `${lock.slice(0, -'.lock'.length)}.sock`),
	}
}

/** A reader of the run's socket, connected once the socket exists; after the wait it holds the failed connect. */
export async function runReaderOf(params: {
	home: string
	milliseconds?: number
	/** An inode the socket must differ from: a stale socket that was at the path before the run. */
	exceptInode?: number
}): Promise<RelayReader> {
	const found = await eventually({
		check: () => {
			const address = runAddressOf({ home: params.home })
			return (
				address !== undefined &&
				existsSync(address.path) &&
				(params.exceptInode === undefined || statSync(address.path).ino !== params.exceptInode)
			)
		},
		milliseconds: params.milliseconds ?? SOCKET_APPEAR_MILLISECONDS,
	})
	const address = runAddressOf({ home: params.home }) ?? {
		path: join(params.home, 'no-lock.sock'),
	}
	return readerOf({
		address: found ? address : { path: join(params.home, 'no-socket.sock') },
	})
}

/** The first frame `isWanted` accepts, or undefined after the wait. */
export async function frameWhere(params: {
	reader: RelayReader
	isWanted(frame: RelayFrameOut): boolean
	milliseconds?: number
}): Promise<RelayFrameOut | undefined> {
	await eventually({
		check: () => params.reader.frames().some(params.isWanted),
		milliseconds: params.milliseconds ?? SOCKET_WAIT_MILLISECONDS,
	})
	return params.reader.frames().find(params.isWanted)
}

/** The first `event` frame whose event is of `kind`. */
export function eventFrameOf(params: {
	reader: RelayReader
	kind: RunnerEvent['kind']
	milliseconds?: number
}): Promise<RelayFrameOut | undefined> {
	return frameWhere({
		reader: params.reader,
		milliseconds: params.milliseconds,
		isWanted: (frame) => frame.type === 'event' && frame.event.kind === params.kind,
	})
}

/** The `ack` frame of the frame sent with `id`, the `n`th one when a frame is acknowledged twice. */
export async function ackOf(params: {
	reader: RelayReader
	id: string
	nth?: number
	milliseconds?: number
}): Promise<RelayFrameOut | undefined> {
	const nth = params.nth ?? 1
	function isAck(frame: RelayFrameOut): boolean {
		return frame.type === 'ack' && frame.id === params.id
	}
	await eventually({
		check: () => params.reader.frames().filter(isAck).length >= nth,
		milliseconds: params.milliseconds ?? SOCKET_WAIT_MILLISECONDS,
	})
	return params.reader.frames().filter(isAck)[nth - 1]
}

/** The `event` frames of a reader, in order. */
export function eventFramesOf(reader: RelayReader): { seq: number; event: RunnerEvent }[] {
	return reader.frames().flatMap(function eventOf(frame) {
		return frame.type === 'event' ? [{ seq: frame.seq, event: frame.event }] : []
	})
}

/** Makes the owner-only relay folder under the state home and answers the address of the case's session in it. */
export function addressBefore(params: { home: string }): string {
	const folder = join(params.home, 'dialecte', 'relay')
	mkdirSync(folder, { recursive: true, mode: 0o700 })
	const lock = sessionLockPath({
		agentId: 'claude-agent-acp',
		sessionId: 'session-claude',
		stateHome: { environment: { XDG_STATE_HOME: params.home } },
	})
	return join(folder, `${lock.split('/').pop()?.replace('.lock', '')}.sock`)
}
