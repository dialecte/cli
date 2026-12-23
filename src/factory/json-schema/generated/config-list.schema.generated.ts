// Generated from config-list.schema.json by npm run schema:generate. Do not edit.

/** The answer of config list|get|check --json */
export type ConfigList = ConfigListList | ConfigListGet | ConfigListCheck

export type ConfigListCheck = {
	schema: ConfigListSchema
	ok: boolean
	findings: readonly ConfigListFinding[]
	notes: readonly string[]
}

export type ConfigListFinding = {
	file: string
	line: number
	key?: string
	problem: string
	refused: boolean
}

export type ConfigListGet = {
	schema: ConfigListSchema
	key: string
	value: unknown
	source: ConfigListSource | null
	findings?: readonly ConfigListFinding[]
}

export type ConfigListList = {
	schema: ConfigListSchema
	projectFile: string
	personalFile: string
	repo: {
		key: string
		from: 'remote' | 'path'
	}
	values: readonly ConfigListValue[]
	findings: readonly ConfigListFinding[]
	notes: readonly string[]
}

export type ConfigListSchema = 1

export type ConfigListSource =
	| {
			kind: 'project'
			file: string
			line: number
	  }
	| {
			kind: 'personal'
			file: string
			line: number
	  }
	| {
			kind: 'repo'
			file: string
			line: number
			repo: string
	  }
	| {
			kind: 'local'
			file: string
			line: number
	  }
	| {
			kind: 'policy'
			file: string
			line: number
	  }
	| {
			kind: 'flag'
			flag: string
	  }
	| {
			kind: 'environment'
			variable: string
	  }

export type ConfigListValue = {
	key: string
	value: unknown
	hidden?: true
	source: ConfigListSource
}
