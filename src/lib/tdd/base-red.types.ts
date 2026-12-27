import type { LotSymbolEvidence } from './lot-symbol-evidence.types.ts'
import type { CaseFailure } from './tdd.types.ts'

/** The parts of a base run's bound a caller may set: its floor, its multiple of the head run time and its cap, in milliseconds (the constants by default). */
export type BaseRunBound = {
	floorMs?: number
	multiple?: number
	capMs?: number
}

/**
 * The files of the change laid over the base's tree for a base run: `write` at their current bytes (new and changed
 * test code, then the constants and types files the lot adds), `remove` for the test code the change deletes.
 * `overlaid`: the production subset of `write` (the constants and types files the lot adds, then those it modifies
 * when the change is additive); absent when there is none. `additive`: the modified ones among them; `declined`: the
 * modified constants and types files left as the base has them. Each is absent when empty.
 */
export type BaseOverlay = {
	write: string[]
	remove: string[]
	overlaid?: string[]
	additive?: string[]
	declined?: string[]
}

/**
 * What a revised case does on the base's production with the lot's current test code: red (the failure and the
 * production hash of the base), passing, or a run that proves nothing (its reason).
 */
export type BaseRedVerdict =
	| {
			kind: 'red'
			failure: CaseFailure
			productionHash: string
			overlaid?: string[]
			overlaidAdditive?: string[]
	  }
	| { kind: 'passes'; overlaid?: string[]; overlaidAdditive?: string[] }
	| {
			kind: 'refused'
			reason: string
			timedOut?: true
			/** The whole run failed without a timeout (a runner, copy, production-hash or project failure): every case of it is refused alike. */
			wholeRun?: true
			/** The base cannot judge the case: a missing module the lot adds, a name the lot adds that the case reads, or a git-ignored input it lacks. In memory only. */
			cannotJudge?: true
			/** What the lot adds that the case reads, which the base lacks (set with `cannotJudge` when a name explains the failure). In memory only. */
			evidence?: LotSymbolEvidence
			/** The case ran and failed on the base copy: the base's own judgement of it. In memory only. */
			failedOnBase?: true
	  }
