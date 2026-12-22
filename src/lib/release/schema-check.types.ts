/** What a fault of the schema type modules is. */
export type SchemaCheckFaultKind =
	/** A schema has no generated module. */
	| 'missing'
	/** A generated module differs from what the schema generates. */
	| 'stale'
	/** A generated module has no schema. */
	| 'orphan'
	/** A file in the generated folder that is not a generated module. */
	| 'stray'
	| 'not-json'
	| 'unreadable'
	/** Two schemas share one basename. */
	| 'clash'
	/** A schema whose `$id` is not its basename. */
	| 'id'
	/** A schema that breaks the supported subset. */
	| 'schema'
	/** Two generated names of one module clash. */
	| 'name-clash'
	/** The formatter is missing or failed. */
	| 'formatter'

export type SchemaCheckFault = {
	kind: SchemaCheckFaultKind
	/** The file the fault is in, relative to the root with `/` separators. */
	path: string
	/** Why, when the kind alone does not say. */
	detail?: string
}

/** The faults found, and the line printed for each, in the same order. */
export type SchemaCheck = {
	faults: SchemaCheckFault[]
	lines: string[]
}

/** What generating did: the faults that blocked writing, and the paths it wrote and deleted (none on any fault). */
export type SchemaWrite = SchemaCheck & {
	written: string[]
	deleted: string[]
}

export type SchemaFormatResult = { ok: true } | { ok: false; reason: 'failed' | 'not-found' }

/**
 * Formats the files in place, as the repository's formatter would. `files` are absolute paths of existing files in a
 * scratch folder of their own, outside `root`; `root` is handed so the formatter applies the package's config.
 */
export type SchemaFormat = (params: {
	root: string
	files: readonly string[]
}) => SchemaFormatResult

export type SchemaCheckParams = {
	/** The package folder: its `src/` holds the schemas. */
	root: string
	/** The formatter; `defaultSchemaFormatOf` over the cli's declared oxfmt when left out, a missing one is a failure. */
	format?: SchemaFormat
}

export type DefaultSchemaFormatParams = {
	/** The oxfmt binary to run; a path that does not exist gives `{ ok: false, reason: 'not-found' }`. */
	oxfmtPath: string
}

/** A generated module the schemas call for: its path under the root and its formatted text. */
export type ExpectedModule = { path: string; text: string }

/** What reading the schemas of a package gives: their faults, and the schemas that generate a module. */
export type SchemaReading = {
	faults: SchemaCheckFault[]
	/** The readable schemas, by basename: what a sibling `$ref` resolves against. */
	schemas: Readonly<Record<string, Record<string, unknown>>>
	/** The basenames whose module is generated and compared: no fault blocks them. */
	healthy: string[]
	/** The stems of every schema file found, healthy or not: a module of one of them is never an orphan. */
	stems: string[]
	/** The path under the root of each basename's file. */
	pathOf: Readonly<Record<string, string>>
}

/** Everything the check and the writer judge: all faults, the expected modules and the orphans. */
export type SchemaAnalysis = {
	faults: SchemaCheckFault[]
	/** The modules to write: missing or stale ones. */
	toWrite: ExpectedModule[]
	/** The orphan modules, by path under the root. */
	orphans: string[]
}

/** One raw read of a path: its value, absent (ENOENT), or unreadable with the error code. */
export type PathRead<Value> =
	| { state: 'present'; value: Value }
	| { state: 'absent' }
	| { state: 'unreadable'; code: string }

/** The generated folder as the check reads it. */
export type GeneratedFolder =
	/** The folder cannot be read or is no folder: its one fault, none of its modules judged. */
	| { state: 'blocked'; fault: SchemaCheckFault }
	| {
			state: 'listed'
			/** A stray or unreadable entry each. */
			faults: SchemaCheckFault[]
			/** The paths of those entries: never read. */
			faulted: string[]
			/** The paths of the regular module files. */
			modules: string[]
			/** The modules of no schema file. */
			orphans: string[]
	  }

/** A generated module as found: its text, absent, unreadable, or faulted by the listing (never read). */
export type ModuleState = PathRead<string> | { state: 'faulted' }
