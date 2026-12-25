/** The files of the export-reading rows of the lot symbol evidence: whole texts, one constant each. */
import { textOf } from './lot-symbol-evidence-fixtures.ts'

const VITEST = "import { it } from 'vitest'"

export const TEST_FILE = 'src/a.test.ts'
export const MODULE_FILE = 'src/mod.ts'
export const JSON_FILE = 'src/package.json'

export const JSON_BASE_TEXT = '{"version":"1.0.0"}\n'
export const JSON_LOT_TEXT = '{"version":"1.1.0"}\n'
export const JSON_DEFAULT_IMPORT_TEST_TEXT = textOf(
	"import PACKAGE_JSON from './package.json' with { type: 'json' }",
	VITEST,
	'const version = PACKAGE_JSON.version',
)

export const OLD_ONLY_TEXT = textOf('export const OLD = 1')
export const OLD_AND_OTHER_TEXT = textOf('export const OLD = 1', 'export const OTHER = 2')

export const NEVER_NAMED_IMPORT_TEST_TEXT = textOf("import { NEVER } from './mod.ts'", VITEST)
export const NEVER_NAMESPACE_READ_TEST_TEXT = textOf(
	"import * as M from './mod.ts'",
	VITEST,
	'const value = M.NEVER',
)

export const OLD_AND_INTERFACE_TEXT = textOf('export const OLD = 1', 'export interface Shape {}')
export const INTERFACE_WITHOUT_TYPE_KEYWORD_TEST_TEXT = textOf(
	"import { Shape } from './mod.ts'",
	VITEST,
)

/** The second target: modified, gaining another export, and read by a name neither side exports (a false read). */
export const SECOND_FILE = 'src/second.ts'
const NEVER_FROM_SECOND_LINE = "import { NEVER } from './second.ts'"

export const NEW_AND_NEVER_TEST_TEXT = textOf(
	"import { NEW } from './mod.ts'",
	NEVER_FROM_SECOND_LINE,
	VITEST,
)
export const SHAPE_AND_NEVER_TEST_TEXT = textOf(
	"import { Shape } from './mod.ts'",
	NEVER_FROM_SECOND_LINE,
	VITEST,
)

export const OLD_AND_EXPORT_STAR_TEXT = textOf('export const OLD = 1', "export * from './other.ts'")
export const OLD_AND_UNPARSABLE_TEXT = textOf('export const OLD = 1', 'export const NEW =')
export const OLD_AND_TYPE_ALIAS_TEXT = textOf(
	'export const OLD = 1',
	'export type Shape = { a: number }',
)
export const OLD_AND_INTERFACE_AND_CONST_TEXT = textOf(
	'export const OLD = 1',
	'export interface Shape {}',
	'export const Shape = {}',
)
