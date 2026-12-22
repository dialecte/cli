/** The annotations: words for a reader, never judged against a value; they may stand beside `$ref` and `oneOf`. */
export const ANNOTATION_KEYWORDS = ['description', '$comment', 'title'] as const

/** The keywords only a schema file's root holds; there they may also stand beside `$ref` and `oneOf`. */
export const ROOT_KEYWORDS = ['$schema', '$id', '$defs'] as const

/** The keywords that say what a value is: its type, its literal values, its parts. */
export const STRUCTURE_KEYWORDS = [
	'$ref',
	'type',
	'enum',
	'const',
	'properties',
	'required',
	'additionalProperties',
	'items',
	'oneOf',
	'allOf',
] as const

/** The value constraints whose bound is a count: a non-negative whole number. */
export const COUNT_KEYWORDS = ['minItems', 'maxItems', 'minLength', 'minProperties'] as const

/** The value constraints whose bound is a number. */
export const LIMIT_KEYWORDS = [...COUNT_KEYWORDS, 'minimum'] as const

/** The value constraints, in the order they are checked at one value. */
export const VALUE_CONSTRAINT_KEYWORDS = [
	...LIMIT_KEYWORDS,
	'pattern',
	'dependentRequired',
] as const

/** Every keyword the cli's schemas may use; any other keyword is a schema fault. */
export const SCHEMA_KEYWORDS = [
	...ROOT_KEYWORDS,
	...ANNOTATION_KEYWORDS,
	...STRUCTURE_KEYWORDS,
	...VALUE_CONSTRAINT_KEYWORDS,
] as const

/** The names `type` may give. `integer` means a whole number. */
export const TYPE_NAMES = [
	'string',
	'number',
	'integer',
	'boolean',
	'null',
	'object',
	'array',
] as const

/** The keywords that may hold one value alone at a node: everything else beside them is a schema fault. */
export const ANCHOR_KEYWORDS = ['$ref', 'oneOf'] as const

/** `#/$defs/<name>`: a def of the same file. */
export const LOCAL_REF_PATTERN = /^#\/\$defs\/([^/]+)$/

/** `<sibling>.schema.json`, optionally followed by `#/$defs/<name>`: a sibling file or one of its defs. */
export const SIBLING_REF_PATTERN = /^([^#/]+\.schema\.json)(?:#\/\$defs\/([^/]+))?$/

/** The flags a `pattern` is compiled with: the standard reads patterns as unicode expressions. */
export const PATTERN_FLAGS = 'u'

/** The ending of a schema file (`lot-risk.schema.json`); its stem names the generated types. */
export const SCHEMA_FILE_SUFFIX = '.schema.json'

/** The folder of the generated type modules, from the package root. */
export const GENERATED_FOLDER = 'src/factory/json-schema/generated'

/** Per target: the ending of a module's file, the ending of a sibling's import specifier, and the module's header. */
export const SCHEMA_TYPE_TARGETS = {
	source: {
		folder: GENERATED_FOLDER,
		fileSuffix: '.schema.generated.ts',
		specifierSuffix: '.schema.generated.ts',
		header: '// Generated from {basename} by npm run schema:generate. Do not edit.',
	},
	declaration: {
		folder: '',
		fileSuffix: '.schema.d.ts',
		specifierSuffix: '.schema.js',
		header: '// Generated from {basename} by @dialecte/cli. Do not edit.',
	},
} as const

/** A property name written bare; any other is quoted. */
export const IDENTIFIER_PATTERN = /^[A-Za-z_$][A-Za-z0-9_$]*$/

/** The characters that split a basename stem or a def key into the words of its PascalCase name. */
export const NAME_WORD_SEPARATOR = /[^A-Za-z0-9]+/

/** The index signature of an open object: any other key, any value. */
export const OPEN_INDEX_SIGNATURE = '[key: string]: unknown'

/** The binding strength of a type expression, weakest first: a part weaker than its place needs parentheses. */
export const TYPE_PRECEDENCES = ['union', 'intersection', 'operator', 'atom'] as const

/** A type name that starts with one of these letters takes `an`, any other `a`. */
export const VOWEL_INITIAL = /^[aeiou]/
