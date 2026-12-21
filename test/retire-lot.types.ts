import type { RebuiltLot } from './carry-tdd-workspace.types.ts'

/** A lot whose first red is orphaned: A4 red on the buggy production, its call renamed A4b. */
export type StrandedLot = {
	lot: RebuiltLot
	/** The lot's name in the store. */
	name: string
}

/** What a refused verb must leave as it found it. */
export type LotState = {
	retirements: Array<Record<string, unknown>>
	ledger: string | undefined
	lotFile: string | undefined
	testFile: string
}
