/** What a fault line says after its path, per fault kind; a kind without an entry carries its own detail. */
export const SCHEMA_CHECK_REASONS = {
	missing: 'missing generated module',
	stale: 'stale',
	orphan: 'orphaned generated module',
	stray: 'not a generated module',
	'not-json': 'not JSON',
	unreadable: 'unreadable',
	id: '$id is not the basename',
} as const

/** The detail of a schema file that parses to something other than a schema object. */
export const NOT_A_SCHEMA_OBJECT = 'not a schema object'

/** The detail of a formatter fault, per reason the formatter gave. */
export const FORMATTER_FAULTS = {
	failed: 'formatter failed',
	'not-found': 'formatter not found',
} as const

/** The fault kinds the writer fixes: every other kind blocks writing. */
export const FIXABLE_FAULT_KINDS = ['missing', 'stale', 'orphan'] as const

/** The purpose prefix of the scratch folder the generated texts are formatted in, removed after. */
export const FORMAT_FOLDER_PREFIX = 'schema-types-format-'

/** The package of the formatter the cli declares, and its binary. */
export const OXFMT_PACKAGE = 'oxfmt'

/** The flag of the script that checks instead of writing. */
export const CHECK_FLAG = '--check'

/** The option of the script naming the package folder (`--root <path>`). */
export const ROOT_OPTION = 'root'

/** What the script prints when nothing is at fault: `{folder}` the generated folder, `{count}` numbers. */
export const SCHEMA_TYPES_LINES = {
	fresh: '{folder}: {count} modules match the schemas',
	written: '{folder}: {written} written, {deleted} deleted',
} as const

/** The detail of an `unreadable` fault on the generated folder whose status cannot be read: `{code}` the error code. */
export const GENERATED_UNREADABLE = 'the folder cannot be read ({code})'
