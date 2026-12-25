/** The files of the rows where changed test code listed as a dependency is not a root of the walk: whole texts. */
import { textOf } from './lot-symbol-evidence-fixtures.ts'

export { MODULE_FILE, TEST_FILE } from './lot-symbol-evidence-exports.constants.ts'
export { OLD_AND_FRESH_TEXT, OLD_ONLY_TEXT } from './lot-symbol-evidence-value-edges.constants.ts'

const VITEST = "import { it } from 'vitest'"

/** Changed test code, listed as dependencies of a test file whether or not the file loads it. */
export const TEST_TYPES_FILE = 'test/x.types.ts'
export const TEST_HELPER_FILE = 'test/helper.ts'
export const TEST_TYPE_ONLY_FILE = 'test/y.types.ts'

export const TEST_CODE_READING_FRESH_TEXT = textOf(
	"import { fresh } from '../src/mod.ts'",
	'export const y = fresh',
)
export const TEST_IMPORT_TYPE_ONLY_TEXT = textOf(
	"import type { R } from '../test/x.types.ts'",
	VITEST,
)
export const TEST_NAMING_HELPER_IN_STRING_TEXT = textOf(
	VITEST,
	"it('a', () => { console.log('see test/helper.ts') })",
)
export const TEST_VALUE_IMPORT_AND_TYPE_ONLY_TEXT = textOf(
	"import { y } from '../test/helper.ts'",
	"import type { Q } from '../test/y.types.ts'",
	VITEST,
)
