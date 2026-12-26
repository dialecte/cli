import type { RunnerEvent } from '../runner.types.ts'
import type { StationRunOutcome, StationRunResult } from '../station/station-run.types.ts'
import type { Socket } from 'node:net'

/** A POSIX socket; there is no relay on win32 yet. */
export type RelayAddress = { path: string }

/** The bounds a relay keeps, each one default from `relay.constants.ts`. */
export type RelayLimits = {
	historyEvents: number
	readerBufferBytes: number
	frameLineLimit: number
	drainWaitMilliseconds: number
	closeWaitMilliseconds: number
	backlogWaitMilliseconds: number
}

export type RelayHello = {
	schema: 1
	type: 'hello'
	sessionId: string
	agentPin: string
	lot: string
	station: string
	step: number | null
	round: number | null
	run: string
	historyCut: number
}

/** What a reader receives: the hello, the history and live events in order, acknowledgements, the end. */
export type RelayFrameOut =
	| RelayHello
	| { type: 'event'; seq: number; event: RunnerEvent }
	| {
			type: 'ack'
			id: string
			result: 'queued' | 'cancel-sent' | 'answered' | 'not-pending' | 'stopping' | 'refused'
			line?: string
	  }
	| { type: 'ended'; outcome: StationRunOutcome; exit: number }

/** What a reader may send. */
export type RelayFrameIn =
	| { type: 'prompt'; id: string; text: string }
	| { type: 'cancel'; id: string }
	| { type: 'answer'; id: string; requestId: string; decision: 'allow' | 'reject' }
	| { type: 'stop'; id: string }

/** What `onOutside` receives, once a frame is accepted. */
export type OutsideInput = RelayFrameIn

/** A started relay: what the outside readers did so far, the wait for their prompts, and its close. */
export type Relay = {
	outside(): StationRunResult['outside']
	/** Waits until no outside prompt is in flight or queued, then refuses any later one (the run is ending). */
	settle(): Promise<void>
	/** Stops taking the session's events: what the runner does to close its own agent is not told to readers. */
	detach(): void
	close(params: { outcome: StationRunOutcome; exit: number }): Promise<void>
}

/** What `connectRelay` hands back: the hello, every frame since it, and the way to send. */
export type RelayClient = {
	hello: RelayHello
	/** The frames received after the hello, in order. */
	frames(): readonly RelayFrameOut[]
	/** Calls the listener with each later frame; answers the way to stop. */
	subscribe(params: { listener: (frame: RelayFrameOut) => void }): () => void
	send(frame: RelayFrameIn): void
	/** Resolves once the connection is closed, by either side. */
	closed: Promise<void>
	close(): void
}

/** One event of the history ring: its number since the relay started, and the event. */
export type RelayEventFrame = Extract<RelayFrameOut, { type: 'event' }>

/** The events a late reader gets: the ring and the count of events it dropped. */
export type RelayHistory = {
	add(event: RunnerEvent): RelayEventFrame
	frames(): readonly RelayEventFrame[]
	cut(): number
}

/** An acknowledgement frame. */
export type RelayAck = Extract<RelayFrameOut, { type: 'ack' }>

/** How a reader is answered: the acknowledgement is written to its socket. */
export type RelayReply = (ack: RelayAck) => void

/** A line no frame could be read from: the id it named (or none), and why. */
export type RelayFrameRefused = { refused: string; id: string }

/** The talk side of a relay: what readers' frames do to the session, and the counts of what was accepted. */
export type RelayTalk = {
	/** Passes the frame a line holds to the session and answers through `reply`. */
	handle(params: { line: string; reply: RelayReply }): void
	outside: Relay['outside']
	settle: Relay['settle']
	/** The run is ending: every later prompt, cancel, stop and answer is turned away. */
	seal(): void
}

/** The readers of a relay: what is sent to all of them, and the way a socket joins. */
export type RelayReaders = {
	join(params: { socket: Socket }): void
	broadcast(params: { frame: RelayFrameOut }): void
	/** Sends the last frame to every reader and ends them; resolves once every queue is flushed or its reader gone. */
	finish(params: { frame: RelayFrameOut }): Promise<void>
	/** Destroys every reader still there. */
	destroy(): void
}

/** A line waiting for a reader, and the bytes it counts against the reader's bound. */
export type RelayQueuedLine = { line: string; bytes: number }

/** The wait for a reader's socket to take what was written; only one is armed at a time. */
export type RelayDrainWait = { arm(): void; clear(): void }

/** The writing side of one reader: what is queued for it, under backpressure. */
export type RelayWriter = {
	/** The hello and the history, written first; they count against no bound. */
	replay(params: { frames: readonly RelayFrameOut[] }): void
	/** A live frame, queued behind what waits. */
	send(params: { frame: RelayFrameOut }): void
	/** An acknowledgement, written as the next frame. */
	ack(params: { frame: RelayAck }): void
	/** The last frame, behind everything queued, then the end of the socket. */
	finish(params: { frame: RelayFrameOut }): void
	/** A last frame that replaces what is queued, then the end of the socket. */
	refuse(params: { frame: RelayAck }): void
	/** Whether what the reader sends is still read. */
	isRead(): boolean
	/** Resolves once everything queued is out, or the reader is gone. */
	flushed: Promise<void>
	destroy(): void
}

/** The socket of a run, held from the moment its address is cleared until the run is over. */
export type RelaySocketHold = { hold(address: RelayAddress): void; unlink(): void }
