// Generated from config-yml.schema.json by npm run schema:generate. Do not edit.

export type ConfigYml = {
	schema: 1
	editor?: ConfigYmlEditor
	host?: ConfigYmlHost
	load?: ConfigYmlLoad
	personProcesses?: ConfigYmlWords
	forbiddenWords?: ConfigYmlWords
	consumerNames?: ConfigYmlWords
	corpora?: {
		readonly [key: string]: {
			xsd: string
			instances?: string
		}
	}
	models?: ConfigYmlModels
	repos?: { readonly [key: string]: ConfigYmlRepoOverride }
}

export type ConfigYmlEditor = string

export type ConfigYmlHost = string

export type ConfigYmlLoad = {
	budget?: number
}

export type ConfigYmlModels = {
	anthropic?: ConfigYmlVendorTiers
	openai?: ConfigYmlVendorTiers
	google?: ConfigYmlVendorTiers
	microsoft?: ConfigYmlVendorTiers
}

export type ConfigYmlRepoOverride = {
	editor?: ConfigYmlEditor
	host?: ConfigYmlHost
	load?: ConfigYmlLoad
	personProcesses?: ConfigYmlWords
	forbiddenWords?: ConfigYmlWords
	consumerNames?: ConfigYmlWords
	models?: ConfigYmlModels
}

export type ConfigYmlTierRow = {
	model: string
	effort?: string
}

export type ConfigYmlVendorTiers = {
	fast?: ConfigYmlTierRow
	standard?: ConfigYmlTierRow
	strong?: ConfigYmlTierRow
	frontier?: ConfigYmlTierRow
}

export type ConfigYmlWords = readonly string[]
