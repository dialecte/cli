import type { PrintedText } from '../print/print.types.ts'
import type { TIER_NAMES, VENDOR_IDS } from './model-tiers.constants.ts'

export type ModelTierName = (typeof TIER_NAMES)[number]

/** A vendor family the tier map has a row for. */
export type VendorId = (typeof VENDOR_IDS)[number]

export type TierModel = {
	model: string
	effort?: string
}

export type VendorModels = {
	/** ISO date the vendor's rows were last checked against its model page. */
	checkedAt: string
	note?: string
	tiers: Record<ModelTierName, TierModel>
}

export type ModelTierMap = {
	vendors: Record<VendorId, VendorModels>
}

/** The personal key `models`: the tiers a person names, each replacing the release's row. */
export type PersonalModels = Partial<Record<VendorId, Partial<Record<ModelTierName, TierModel>>>>

/** An agent a project can be set up for. */
export type VendorHost = {
	agent: string
	/** The `--agent` value of `skills sync` whose folder the host reads. */
	skillTarget: string
	/** The vendor families the agent serves, in tier-map order; one for a single-vendor agent. */
	vendors: readonly VendorId[]
	/** Alternatives; an alternative holds when all its paths exist. */
	anyOf: readonly (readonly string[])[]
	/**
	 * The exact names, mail addresses and mail domains the host's agent writes as a commit author or a trailer value:
	 * never a common word on its own (a lot commit naming one is refused, `commitFaults`).
	 */
	signatures: readonly string[]
	/** Environment variables the host sets in the processes it runs: a non-empty one says the host runs this process. */
	processMarkers: readonly string[]
}

/** What the project folder says about the vendor. */
export type VendorDetection =
	| { kind: 'one'; vendor: VendorId; agent: string }
	| { kind: 'choose'; candidates: VendorId[] }
	| { kind: 'none' }

/** What `skills sync` does about the vendor. */
export type SyncVendorResolution =
	| { kind: 'set'; vendor: VendorId }
	| { kind: 'ask'; candidates: VendorId[] }
	/** Nobody can answer: the sync goes on without a vendor (`models` stays unset) and says how to set it. */
	| { kind: 'unset'; notice: string }

/** The vendor the skills manifests remember, and what was odd about them. */
export type RememberedVendor = {
	vendor: VendorId | undefined
	/** One line each: an unknown id ignored, manifests that disagree. */
	warnings: string[]
}

/** What `skills sync` settles about the vendor before it installs. */
export type VendorChoice = {
	/** To remember; undefined when the sync goes on without one. */
	vendor: VendorId | undefined
	/** Lines for stderr. */
	output: PrintedText
}
