/** The name a default export carries in a file's export and declared-name lists. */
export const DEFAULT_EXPORT_NAME = 'default'

/** The name an `export * from` carries in a file's export list: any name may be exported through it. */
export const EXPORT_STAR_NAME = '*'

/** The imported name of a namespace import (`import * as ns`). */
export const NAMESPACE_IMPORT_NAME = '*'

/** The imported name of a side-effect-only import (`import './x.ts'`), which binds nothing. */
export const SIDE_EFFECT_IMPORT_NAME = ''

/** The start of a specifier that names a file relative to the importing file. */
export const RELATIVE_SPECIFIER_PREFIX = '.'

/** The suffixes a run-time specifier is written with, and the source suffix each one names. */
export const SOURCE_SUFFIX_MAPPINGS: readonly (readonly [string, string])[] = [
	['.js', '.ts'],
	['.mjs', '.mts'],
	['.cjs', '.cts'],
]

/** The suffix a specifier written without one gets. */
export const DEFAULT_SOURCE_SUFFIX = '.ts'

/** The file a folder specifier names. */
export const FOLDER_INDEX_FILE = 'index.ts'

/** The separator of an import binding's key parts. */
export const BINDING_KEY_SEPARATOR = '\u0000'

/** The calls that add members to the object they take first, beside the writes `mutationsAt` reads. */
export const OBJECT_WRITER_CALLS: readonly string[] = [
	'Object.defineProperty',
	'Object.defineProperties',
]

/** The members every object has, which no object ever lacks. */
export const EVERY_OBJECT_MEMBERS: readonly string[] = Object.getOwnPropertyNames(Object.prototype)

/** The separator of a dotted key. */
export const KEY_PATH_SEPARATOR = '.'
