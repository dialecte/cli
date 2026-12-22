// Generated from lot-risk.schema.json by npm run schema:generate. Do not edit.

/** The answer of lot risk --json */
export type LotRisk = {
	class: LotRiskClass | null
	reasons: readonly LotRiskReason[]
	effort: 'low' | 'medium' | 'high' | null
	below: boolean
	cap: number
}

export type LotRiskClass = 'light' | 'medium' | 'high'

export type LotRiskReason = {
	kind: 'declared' | 'destructive' | 'api' | 'broad-scope' | 'size' | 'docs' | 'more'
	file?: string
	line?: number
	detail: string
}
