/**
 * A reader's drain wait when the process was blocked past it (design SO5-A section 4): the wait is armed once more,
 * so a drain already done is still heard. The socket is a stub that never takes a write; the block is a real one.
 */
import { EventEmitter } from 'node:events'

import { relayWriterOf } from './relay-writer.ts'
import { RELAY_LIMITS } from './relay.constants.ts'

import { describe, expect, it } from 'vitest'

import type { Socket } from 'node:net'

const WAIT_MILLISECONDS = 500

/** Past the wait by more than a late timer's tolerance of 100 ms. */
const BLOCKED_MILLISECONDS = WAIT_MILLISECONDS + 300

/** A socket whose every write returns false, and what the writer did with it. */
function stuckSocketOf() {
	const socket = Object.assign(new EventEmitter(), {
		destroyed: false,
		write: () => false,
		end: () => undefined,
		destroy() {
			socket.destroyed = true
			socket.emit('close')
		},
	})
	return socket
}

/** Holds the event loop, as a synchronous call of the lot does. */
function blockLoop(params: { milliseconds: number }): void {
	Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, params.milliseconds)
}

function sleep(params: { milliseconds: number }): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, params.milliseconds))
}

/**
 * Blocks the loop past the drain wait of a writer whose socket took nothing, lets the late wait fire, tells `afterFire` to
 * the socket, and answers whether the reader was destroyed at the fire and once two more waits have passed.
 */
async function blockedWaitOf(params: { afterFire(socket: EventEmitter): void }) {
	const socket = stuckSocketOf()
	const writer = relayWriterOf({
		socket: socket as unknown as Socket,
		limits: { ...RELAY_LIMITS, drainWaitMilliseconds: WAIT_MILLISECONDS },
	})
	writer.replay({ frames: [{ type: 'ack', id: 'a-1', result: 'queued' }] })
	// set before the block and due just after the writer's wait: it runs once that wait has fired
	const pastTheWait = sleep({ milliseconds: WAIT_MILLISECONDS + 1 })

	blockLoop({ milliseconds: BLOCKED_MILLISECONDS })
	await pastTheWait
	const atLateFire = socket.destroyed
	params.afterFire(socket)
	await sleep({ milliseconds: 2 * WAIT_MILLISECONDS })
	const atEnd = socket.destroyed
	socket.destroy()
	return { atLateFire, atEnd }
}

describe('relayWriterOf: the loop blocked past the drain wait -> the wait armed once more', () => {
	it('a drain told after the block -> the reader kept', async () => {
		const reader = await blockedWaitOf({ afterFire: (socket) => socket.emit('drain') })

		expect(reader).toEqual({ atLateFire: false, atEnd: false })
	})

	it('no drain at all -> the reader destroyed after the one re-arm', async () => {
		const reader = await blockedWaitOf({ afterFire: () => undefined })

		expect(reader).toEqual({ atLateFire: false, atEnd: true })
	})
})
