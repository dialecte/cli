/** One update of a tool call, without what the call read or wrote, at its place among a session's events. */
export type ToolUpdate = { index: number; id: string; kind: unknown; status: unknown }

/** A permission request as it was heard: its call, and its place among the session's events. */
export type HeardRequest = { id: string; index: number }

/** A call that completed with no request: every kind it states. */
export type UnaskedCall = { kind: string }
