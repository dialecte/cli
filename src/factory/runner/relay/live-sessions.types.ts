/** A live run found through its session lock: the row id, the session id and the writer's pid. */
export type LiveSession = { sessionId: string; agentId: string; pid: number }

/** The live sessions of a state home, and the lines of the locks no runner can read. */
export type LiveSessions = { sessions: readonly LiveSession[]; unreadable: readonly string[] }
