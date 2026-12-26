import type { LotEvent } from '../events/event.types.ts'

/** Whether git holds a tree whole (`held`), or not, in whole or in part (`lost`). */
export type HeldTree = { held: string } | { lost: true }

/**
 * A lot's last station end: none, or the end with its tree (held by git, or lost with the reason why), the events after
 * it, whether an end of the lot recorded a ledger entry, and how many lines of the events cannot be read.
 */
export type LastEnd =
	| { kind: 'none'; damaged: number }
	| {
			kind: 'end'
			end: LotEvent
			tree: { held: string } | { lost: string }
			later: LotEvent[]
			earlierCount: boolean
			damaged: number
	  }
