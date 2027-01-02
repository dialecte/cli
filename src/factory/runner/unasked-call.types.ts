/** One update of a tool call, without what the call read or wrote, at its place among a session's events. */
export type ToolUpdate = {
	index: number
	id: string
	kind: unknown
	status: unknown
	/** The update says its call failed after it ran; left out, a failed call counts as not run. */
	ranAndFailed?: boolean
}

/**
 * A permission request or its answer as it was heard: its call, and its place among the session's events. The call
 * is withheld while no answer is heard and after any answer but an allow; left out, it counts as allowed.
 */
export type HeardRequest = { id: string; index: number; isWithheld?: boolean }

/** A call that ran without permission: every kind it states. */
export type UnaskedCall = { kind: string }
