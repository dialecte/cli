// Generated from dialecterc-local.schema.json by npm run schema:generate. Do not edit.

export type DialectercLocal = {
	schema: 1
	editor?: string
	host?: string
	load?: {
		budget?: number
	}
	personProcesses?: readonly string[]
	models?: DialectercLocalModels
}

export type DialectercLocalModels = {
	anthropic?: DialectercLocalVendorTiers
	openai?: DialectercLocalVendorTiers
	google?: DialectercLocalVendorTiers
	microsoft?: DialectercLocalVendorTiers
}

export type DialectercLocalTierRow = {
	model: string
	effort?: string
}

export type DialectercLocalVendorTiers = {
	fast?: DialectercLocalTierRow
	standard?: DialectercLocalTierRow
	strong?: DialectercLocalTierRow
	frontier?: DialectercLocalTierRow
}
