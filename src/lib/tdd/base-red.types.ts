import type { CaseFailure } from './tdd.types.ts'

/** The parts of a base run's bound a caller may set: its floor, its multiple of the head run time and its cap, in milliseconds (the constants by default). */
export type BaseRunBound = { floorMs?: number; multiple?: number; capMs?: number }

/**
 * The files of the change laid over the base's tree for a base run: `write` at their current bytes (new and changed
 * test code, then the constants and types files the lot adds), `remove` for the test code the change deletes.
 * `overlaid`: the production subset of `write` (the added constants and types files); absent when there is none.
 */
export type BaseOverlay = { write: string[]; remove: string[]; overlaid?: string[] }

/**
 * What a revised case does on the base's production with the lot's current test code: red (the failure and the
 * production hash of the base), passing, or a run that proves nothing (its reason).
 */
export type BaseRedVerdict =
	| { kind: 'red'; failure: CaseFailure; productionHash: string; overlaid?: string[] }
	| { kind: 'passes'; overlaid?: string[] }
	| { kind: 'refused'; reason: string; timedOut?: true }
