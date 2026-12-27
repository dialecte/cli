import type { StationLot } from './lot-station-workspace.types.ts'

/** A proven and committed lot on `feat/x` of a vitest package whose `main` is the lot's base. */
export type MovedBaseLot = {
	root: string
	lot: StationLot
	/** The commit of `main` the lot was cut from. */
	cut: string
}
