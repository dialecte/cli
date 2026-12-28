import type { UnaskedCall } from '../unasked-call.types.ts'

/** A watch on the tool calls of a session: none may complete that was never asked for. */
export type UnaskedWatch = {
	/** The call that cancelled the turn, once one did. */
	unasked(): UnaskedCall | undefined
	/** Ends the watch: no timer is left, no event read. */
	stop(): void
}
