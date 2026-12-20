import type { StateFolderLocation } from './runner.types.ts'

/** Which session a lock is for: the pinned row's id and the agent's session id. */
export type SessionLockKey = { agentId: string; sessionId: string }

/** Where the lock lives: the machine state home (default the process's). */
export type SessionLockLocation = SessionLockKey & { stateHome?: StateFolderLocation }

/** A lock this runner took; `release` removes it when it still is this runner's. */
export type SessionLock = { path: string; release(): void }
