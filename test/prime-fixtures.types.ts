import type { LotStatusJson } from '../src/commands/lot-status.types.ts'
import type { LotSession } from '../src/lib/session/lot-session.types.ts'
import type { PrimeParams, PrimeRecords } from '../src/lib/session/prime.types.ts'
import type { NextStation } from '../src/lib/store/next-station.types.ts'

/** What a prime fixture changes: the status and session fields, the walk's station, the records. */
export type PrimeParamsOverrides = {
	status?: Partial<LotStatusJson>
	station?: Partial<NextStation> | null
	session?: Partial<LotSession>
	records?: Partial<PrimeRecords>
	findings?: PrimeParams['findings']
	handedOver?: PrimeParams['handedOver']
	files?: Partial<PrimeParams['files']>
}
