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
	repos?: { readonly [key: string]: ConfigYmlRepoOverride }
}

export type ConfigYmlEditor = string

export type ConfigYmlHost = string

export type ConfigYmlLoad = {
	budget?: number
}

export type ConfigYmlRepoOverride = {
	editor?: ConfigYmlEditor
	host?: ConfigYmlHost
	load?: ConfigYmlLoad
	personProcesses?: ConfigYmlWords
	forbiddenWords?: ConfigYmlWords
	consumerNames?: ConfigYmlWords
}

export type ConfigYmlWords = readonly string[]
