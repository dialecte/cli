import type { StationSkip } from '../../factory/json-schema/generated/station-skip.schema.generated.ts'

/** The skips of a lot in file order, and the lines that do not read (counted, never read). */
export type StationSkips = { skips: StationSkip[]; unreadable: number }

/** What `lot station skip`'s words ask for, once read: the lot word, the station, its step or round, the signer and the reason. */
export type StationSkipRequest = {
	id: string
	station: string
	step?: number
	round?: number
	by: string
	reason: string
	json: boolean
}
