import type { RunnerEvent } from '../runner.types.ts'
import type { HeardRequest, UnaskedCall } from '../unasked-call.types.ts'

/** The permission requests and answers of a session, each led to its call. */
export type RequestLedger = {
	/** What was heard of each call, in the order of the events. */
	heard: readonly HeardRequest[]
	/** Reads one event at its place; an event of something else is left out. */
	hear(params: { event: RunnerEvent; index: number }): void
}

/** A watch on the tool calls of a session: none may run without permission. */
export type UnaskedWatch = {
	/** The call that cancelled the turn, once one did. */
	unasked(): UnaskedCall | undefined
	/** Ends the watch: no timer is left, no event read. */
	stop(): void
}
