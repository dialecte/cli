// Generated from dialecterc.schema.json by npm run schema:generate. Do not edit.

export type Dialecterc = {
	schema: 1
	profile?: string
	baseBranch?: string
	gate?: {
		[key: string]: unknown
	}
	contrib?: {
		[key: string]: unknown
	}
	tdd?: {
		[key: string]: unknown
	}
	references?: {
		allow?: readonly string[]
		patterns?: readonly string[]
	}
	mutation?: {
		[key: string]: unknown
	}
	generatedDocs?: readonly string[]
	risk?: {
		[key: string]: unknown
	}
	rebuiltIgnored?: readonly string[]
	tsconfig?: string
	namespace?: string
	entry?: string
	constantsDir?: string
	out?: string
	changelog?: {
		[key: string]: unknown
	}
}
