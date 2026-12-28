import type {
	LotStatusForecastLine,
	LotStatusForecastVerdict,
} from '../factory/json-schema/generated/lot-status.schema.generated.ts'

/** What `lot forecast --json` prints: the lot, its worst verdict, the lines of the run it appended. */
export type LotForecastJson = {
	lot: string
	verdict: LotStatusForecastVerdict
	lines: LotStatusForecastLine[]
}
