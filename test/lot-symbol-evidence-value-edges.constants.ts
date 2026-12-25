/** The files of the value-edge rows of the lot symbol evidence: whole texts, one constant each. */
import { textOf } from './lot-symbol-evidence-fixtures.ts'

export { MODULE_FILE, OLD_ONLY_TEXT, TEST_FILE } from './lot-symbol-evidence-exports.constants.ts'

const VITEST = "import { it, vi } from 'vitest'"

export const TYPES_FILE = 'src/x.types.ts'
export const HELPER_FILE = 'src/x.constants.ts'
export const TYPE_ONLY_FILE = 'src/y.types.ts'

export const OLD_AND_FRESH_TEXT = textOf('export const OLD = 1', 'export const fresh = 2')

/** An overlaid file that value-imports the name the lot adds. */
export const TYPES_READING_FRESH_TEXT = textOf(
	"import { fresh } from './mod.ts'",
	'export type R = ReturnType<typeof fresh>',
)
export const HELPER_READING_FRESH_TEXT = textOf(
	"import { fresh } from './mod.ts'",
	'export const y = fresh',
)
export const VALUE_EXPORT_READING_FRESH_TEXT = textOf(
	"import { fresh } from './mod.ts'",
	'export const y = fresh',
)

export const IMPORT_TYPE_ONLY_TEST_TEXT = textOf("import type { R } from './x.types.ts'", VITEST)
export const EXPORT_TYPE_FROM_TEST_TEXT = textOf("export type { R } from './x.types.ts'", VITEST)
export const MOCKED_HELPER_TEST_TEXT = textOf(VITEST, "vi.mock('./x.constants.ts', () => ({}))")
/** A value import of one overlaid file, beside an import type of another (a false edge). */
export const VALUE_IMPORT_AND_TYPE_ONLY_TEST_TEXT = textOf(
	"import { y } from './x.types.ts'",
	"import type { Q } from './y.types.ts'",
	VITEST,
)

/** The unreadable target: the base copy's test file reads `fresh` from a module the lot's tree cannot give. */
export const READS_FRESH_TEST_TEXT = textOf("import { fresh } from './mod.ts'", VITEST)

/** A helper reached only by a dynamic import(). */
export const DYNAMIC_IMPORT_AND_TYPE_ONLY_TEST_TEXT = textOf(
	VITEST,
	"import type { Q } from './y.types.ts'",
	"it('a', async () => { await import('./x.constants.ts') })",
)
