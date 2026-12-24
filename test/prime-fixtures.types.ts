import type {
	LotStatusJson,
	LotStatusSession,
	LotStatusStation,
} from '../src/factory/json-schema/generated/lot-status.schema.generated.ts'
import type { PrimeParams, PrimeRecords } from '../src/lib/session/prime.types.ts'

/** What a prime fixture changes: the status and session fields, the walk's station, the records. */
export type PrimeParamsOverrides = {
	status?: Partial<LotStatusJson>
	station?: Partial<LotStatusStation> | null
	session?: Partial<LotStatusSession>
	records?: Partial<PrimeRecords>
	findings?: PrimeParams['findings']
	handedOver?: PrimeParams['handedOver']
	files?: Partial<PrimeParams['files']>
}
