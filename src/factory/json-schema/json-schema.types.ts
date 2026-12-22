import type {
	ANCHOR_KEYWORDS,
	LIMIT_KEYWORDS,
	SCHEMA_TYPE_TARGETS,
	TYPE_NAMES,
	TYPE_PRECEDENCES,
	VALUE_CONSTRAINT_KEYWORDS,
} from './json-schema.constants.ts'

/** A JSON Schema node, as read from its file. */
export type JsonSchema = Record<string, unknown>

/** The schemas of a check, keyed by the basename (or test label) a `$ref` names them by. */
export type JsonSchemas = Readonly<Record<string, JsonSchema>>

/** One way a value breaks its schema. */
export type SchemaValueFault =
	| {
			kind: 'missing'
			/** The segments from the root; it ends with the missing key. */
			path: readonly (string | number)[]
			/** The property's schema node as written (`$ref` unresolved); absent for a required name with no `properties` entry. */
			schema?: JsonSchema
	  }
	| {
			kind: 'unknown-key'
			/** The segments from the root; it ends with the key. */
			path: readonly (string | number)[]
	  }
	| {
			kind: 'type'
			path: readonly (string | number)[]
			/** The accepted type names, in schema order. */
			expected: readonly string[]
	  }
	| {
			kind: 'enum'
			path: readonly (string | number)[]
			/** The schema's enum. */
			values: readonly unknown[]
	  }
	| {
			kind: 'const'
			path: readonly (string | number)[]
			/** The schema's const. */
			value: unknown
	  }
	| {
			kind: 'one-of'
			path: readonly (string | number)[]
			/** How many branches held: none, or several. */
			matched: number
	  }
	| ({
			kind: 'value'
			path: readonly (string | number)[]
	  } & (
			| {
					constraint: LimitKeyword
					limit: number
			  }
			| { constraint: Extract<ValueConstraintKeyword, 'pattern'> }
			| {
					constraint: Extract<ValueConstraintKeyword, 'dependentRequired'>
					/** The key whose presence requires `dependent`. */
					key: string
					/** The name that is missing. */
					dependent: string
			  }
	  ))

/** A fault of a schema itself (not of a value). */
export type SchemaFault = {
	/** The label of the schema file the fault is in. */
	schema: string
	/** The JSON pointer of the offending keyword, e.g. `/properties/a/format`. */
	pointer: string
	/** Why, naming the keyword. */
	cause: string
}

export type SchemaFaultsParams = {
	value: unknown
	/** One entry of `schemas`. */
	schema: JsonSchema
	schemas: JsonSchemas
}

/** The faults `faultLinesOf` prints, one line each. */
export type FaultLinesParams = {
	readonly faults: readonly SchemaValueFault[]
}

export type SchemaShapeFaultsParams = {
	schemas: JsonSchemas
}

/** A value constraint keyword. */
export type ValueConstraintKeyword = (typeof VALUE_CONSTRAINT_KEYWORDS)[number]

/** A value constraint whose bound is a number. */
export type LimitKeyword = (typeof LIMIT_KEYWORDS)[number]

/** A name `type` may give. */
export type TypeName = (typeof TYPE_NAMES)[number]

/** A keyword that holds one node alone. */
export type AnchorKeyword = (typeof ANCHOR_KEYWORDS)[number]

/** A schema node and where it stands: the label of its file and its JSON pointer there. */
export type SchemaNodeAt = {
	label: string
	pointer: string
	node: JsonSchema
}

/** What a `$ref` names: the node, or why it names nothing. */
export type RefTarget = { found: true; at: SchemaNodeAt } | { found: false; cause: string }

export type RefTargetParams = {
	reference: string
	/** The label of the file the `$ref` stands in; a `#/$defs/<name>` reads its root. */
	label: string
	schemas: JsonSchemas
}

export type NodeShapeParams = {
	at: SchemaNodeAt
	/** True at a schema file's root. */
	isRoot: boolean
	schemas: JsonSchemas
}

export type KeywordShapeParams = NodeShapeParams & {
	keyword: string
	/** The keyword's value as written. */
	value: unknown
}

export type NodeAtParams = {
	at: SchemaNodeAt
	schemas: JsonSchemas
}

export type ValueWalkParams = {
	value: unknown
	at: SchemaNodeAt
	schemas: JsonSchemas
	path: readonly (string | number)[]
}

/** Where a generated module is written and how it names its siblings. */
export type SchemaTypeTarget = 'source' | 'declaration'

export type SchemaTypeModulesParams = {
	/** The schemas by basename (`orchestrator-state.schema.json`); a sibling `$ref` names one of them. */
	schemas: JsonSchemas
	target: SchemaTypeTarget
}

/** One generated module: where it goes and its text, unformatted. */
export type SchemaTypeModule = {
	/** `src/factory/json-schema/generated/<stem>.schema.generated.ts` (source) or `<stem>.schema.d.ts` (declaration). */
	path: string
	text: string
}

/** What a target writes: its folder, its file and specifier endings and its header (`{basename}` the schema file). */
export type SchemaTypeTargetForm = (typeof SCHEMA_TYPE_TARGETS)[SchemaTypeTarget]

export type SchemaTypeModuleParams = SchemaTypeModulesParams & {
	/** The schema to generate the module of: one key of `schemas`. */
	basename: string
}

/** One module, or the clash of two of its generated names (`<Name> names both <origin> and <origin>`). */
export type SchemaTypeModuleResult =
	| { ok: true; module: SchemaTypeModule }
	| { ok: false; clash: string }

/** A type name a module declares or imports, and what it names (`the root`, `def "lane"`, `the root of x.schema.json`). */
export type GeneratedName = {
	name: string
	origin: string
	/** The stem of the sibling module it is imported from; absent for the module's own names. */
	stem?: string
}

/** The binding strength of a type expression. */
export type TypePrecedence = (typeof TYPE_PRECEDENCES)[number]

/** A type expression and how strongly it binds. */
export type TypeText = { text: string; precedence: TypePrecedence }

/** Where a node is rendered: its module and the tabs of the line it starts on. */
export type TypeTextParams = {
	node: unknown
	/** The schema file the node stands in. */
	label: string
	/** The root type name of that file, the prefix of its defs. */
	rootName: string
	depth: number
	/** True below a list item: objects are written on one line. */
	inline: boolean
	/** True for a part of an `allOf`: an open object gets no index signature (the other parts own the shape). */
	allOfPart: boolean
}
