import type { LandingEvidence } from './landing-state.types.ts'

/**
 * `landed.json` in a lot's folder: the fact that the lot merged, written once by a verb that acts (land, close, prune)
 * when it reads the landing state `merged`. A merge is final; a recorded lot's `ancestor` or `tree` fact whose tip is
 * none of its own commits is stale (`readLiveLanded`), read as no fact and moved aside by the verbs that act.
 */
export type LandedFact = {
	schema: number
	how: LandingEvidence
	/**
	 * The lot's newest own commit that landed (its tip for a lot without a record of its own commits), or the merged
	 * change request's head.
	 */
	tip: string
	/** The base branch it landed on, its short name. */
	base: string
	/** The change request it landed through, when one is known. */
	changeRequest?: { number: number; url: string }
	/** When the fact was written (ISO). */
	at: string
}

/** A `landed.json` that does not read as a fact: why. */
export type LandedDamage = { damage: string }

/** A landed fact a recorded lot holds whose tip is none of its own commits (an `ancestor` or `tree` fact): no fact. */
export type StaleLanded = { stale: { tip: string } }
