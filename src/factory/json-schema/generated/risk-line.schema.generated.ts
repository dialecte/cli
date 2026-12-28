// Generated from risk-line.schema.json by npm run schema:generate. Do not edit.

/** A line of risk.jsonl */
export type RiskLine = RiskLineEffortLine | RiskLineDerivedLine

export type RiskLineClass = 'light' | 'medium' | 'high'

export type RiskLineDerivedLine = {
	schema: 1
	kind: 'derived'
	at: string
	class: RiskLineClass
	reasons: readonly RiskLineReason[]
	from: 'start' | 'snapshot' | 'handover-write'
}

export type RiskLineEffort = 'low' | 'medium' | 'high'

export type RiskLineEffortLine = {
	schema: 1
	kind: 'effort'
	at: string
	effort: RiskLineEffort
	class?: RiskLineClass
	by: string
	reason?: string
}

export type RiskLineReason = {
	kind: 'declared' | 'destructive' | 'api' | 'broad-scope' | 'size' | 'docs' | 'more'
	file?: string
	line?: number
	detail: string
}
