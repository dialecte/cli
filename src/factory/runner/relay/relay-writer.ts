import { relayLineOf } from './relay-lines.ts'
import { RELAY_LATE_TIMER_MILLISECONDS } from './relay.constants.ts'

import type {
	RelayDrainWait,
	RelayFrameOut,
	RelayLimits,
	RelayQueuedLine,
	RelayWriter,
} from './relay.types.ts'
import type { Socket } from 'node:net'

/** Calls `onStuck` when an armed wait passes `milliseconds` without being cleared. */
function drainWaitOf(params: { milliseconds: number; onStuck(): void }): RelayDrainWait {
	const { milliseconds, onStuck } = params
	let timer: NodeJS.Timeout | undefined

	function arm(each: { isRearmed: boolean }): void {
		const armedAt = performance.now()
		timer = setTimeout(function noProgress() {
			const late = performance.now() - armedAt - milliseconds
			// the loop was blocked: a finished drain may still wait to be told
			if (!each.isRearmed && late > RELAY_LATE_TIMER_MILLISECONDS) {
				arm({ isRearmed: true })
				return
			}
			onStuck()
		}, milliseconds)
	}

	return {
		arm: () => arm({ isRearmed: false }),
		clear: () => clearTimeout(timer),
	}
}

/** A frame as a line that counts its bytes. */
function waitingLineOf(params: { frame: RelayFrameOut }): RelayQueuedLine {
	const line = relayLineOf({ frame: params.frame })
	return { line, bytes: Buffer.byteLength(line) }
}

/**
 * Writes one reader's frames under backpressure (design SO5-A section 4): the history whole however large, live frames
 * behind it within a bound, an acknowledgement ahead of both. A reader whose socket takes nothing for the drain wait,
 * or whose queue passes the bound, is destroyed; an ended one is destroyed after the close wait.
 */
export function relayWriterOf(params: { socket: Socket; limits: RelayLimits }): RelayWriter {
	const { socket, limits } = params
	const history: RelayFrameOut[] = []
	const acks: RelayQueuedLine[] = []
	const live: RelayQueuedLine[] = []
	let queuedBytes = 0
	let isBlocked = false
	let isFinishing = false
	let isEnded = false
	let isRefused = false
	let closeTimer: NodeJS.Timeout | undefined
	let markFlushed: () => void = () => undefined
	const flushed = new Promise<void>((resolve) => {
		markFlushed = resolve
	})

	function destroy(): void {
		socket.destroy()
	}

	const drainWait = drainWaitOf({ milliseconds: limits.drainWaitMilliseconds, onStuck: destroy })

	function nextLine(): string | undefined {
		const ack = acks.shift()
		if (ack !== undefined) {
			queuedBytes -= ack.bytes
			return ack.line
		}
		const frame = history.shift()
		if (frame !== undefined) return relayLineOf({ frame })
		const next = live.shift()
		if (next === undefined) return undefined
		queuedBytes -= next.bytes
		return next.line
	}

	function end(): void {
		if (isEnded) return
		isEnded = true
		drainWait.arm()
		socket.end(function onFlushed() {
			drainWait.clear()
			markFlushed()
			if (!socket.destroyed) closeTimer = setTimeout(destroy, limits.closeWaitMilliseconds)
		})
	}

	function pump(): void {
		while (!isBlocked && !isEnded && !socket.destroyed) {
			const line = nextLine()
			if (line === undefined) {
				if (isFinishing) end()
				return
			}
			if (!socket.write(line)) {
				isBlocked = true
				drainWait.arm()
			}
		}
	}

	/** Writes what it can once a line joined a queue; the reader whose queue passes its bound is destroyed. */
	function flushQueued(queued: RelayQueuedLine): void {
		queuedBytes += queued.bytes
		pump()
		// the line being written is out of the queue: only what waits behind it counts
		if (queuedBytes > limits.readerBufferBytes) destroy()
	}

	socket.on('drain', function onDrain() {
		drainWait.clear()
		isBlocked = false
		pump()
	})
	socket.on('close', function onClose() {
		drainWait.clear()
		clearTimeout(closeTimer)
		markFlushed()
	})

	return {
		replay({ frames }) {
			history.push(...frames)
			pump()
		},
		send({ frame }) {
			if (isFinishing) return
			const queued = waitingLineOf({ frame })
			live.push(queued)
			flushQueued(queued)
		},
		ack({ frame }) {
			if (isEnded || isRefused) return
			const queued = waitingLineOf({ frame })
			acks.push(queued)
			flushQueued(queued)
		},
		finish({ frame }) {
			if (isFinishing) return
			isFinishing = true
			live.push({ line: relayLineOf({ frame }), bytes: 0 })
			pump()
		},
		refuse({ frame }) {
			isRefused = true
			isFinishing = true
			history.length = 0
			acks.length = 0
			live.length = 0
			queuedBytes = 0
			live.push({ line: relayLineOf({ frame }), bytes: 0 })
			pump()
		},
		isRead: () => !isRefused && !socket.destroyed,
		flushed,
		destroy,
	}
}
