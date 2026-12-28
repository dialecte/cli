import type {
	RiskLineClass,
	RiskLineEffort,
	RiskLineEffortLine,
	RiskLineReason,
} from '../factory/json-schema/generated/risk-line.schema.generated.ts'

/** What a read of `lot risk` answers; the JSON form prints it as is. */
export type LotRiskReading = {
	/** The class derived now, else the last derived line's; null when neither is there (unknown). */
	class: RiskLineClass | null
	reasons: readonly RiskLineReason[]
	effort: RiskLineEffort | null
	/** The effort's class is below the highest of the class and the last effort line's class. */
	below: boolean
	/** The rounds the next snapshot allows. */
	cap: number
}

/** The options of a `lot risk --effort` write, checked. */
export type LotRiskEffortOptions = {
	effort: RiskLineEffort
	class?: RiskLineClass
	by: string
	reason?: string
}

/**
 * A read, the class its effort is compared to (the line `! effort <e> below risk class <c>` names it) and the
 * `! risk class not derived: <reason>` line of a derivation that could not run.
 */
export type LotRiskAnswer = {
	reading: LotRiskReading
	comparedClass: RiskLineClass | undefined
	/** The last effort line: its reason is the go-ahead the below line names. */
	effortLine: RiskLineEffortLine | undefined
	warning: string | undefined
}
