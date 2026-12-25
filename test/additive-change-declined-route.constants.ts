/** The files of the declined-route rows: a modified constants file the lot changes additively, read by a test file. */
import { textOf } from './lot-symbol-evidence-fixtures.ts'

export const TEST_FILE = 'src/add.test.ts'
export const LIMITS_FILE = 'src/limits.constants.ts'
export const SECOND_LIMITS_FILE = 'src/extra.constants.ts'
/** A third file whose lot text exports a name only as a type, read without the type keyword (a false read). */
export const TYPED_FILE = 'src/typed.constants.ts'
export const TYPED_BASE_TEXT = textOf('export const TYPED_BASE = 1')
export const TYPED_LOT_TEXT = textOf(
	'export const TYPED_BASE = 2',
	'interface Typed {}',
	'export { type Typed }',
)

export const LIMITS_BASE_TEXT = textOf('export const BASE_LIMIT = 9')
export const LIMITS_LOT_TEXT = textOf('export const BASE_LIMIT = 8', 'export const LIMITS = 1')
export const LIMITS_LOT_WITH_INTERFACE_TEXT = textOf(
	'export const BASE_LIMIT = 8',
	'export interface Shape {}',
)
export const SECOND_LIMITS_BASE_TEXT = textOf('export const EXTRA_BASE = 1')
export const SECOND_LIMITS_LOT_TEXT = textOf(
	'export const EXTRA_BASE = 2',
	'export const EXTRA = 3',
)

/** A read of a name nothing exports, beside a read of a name the second file lacks on the base and the lot supplies. */
export const NEVER_AND_EXTRA_TEST_TEXT = textOf(
	"import { NEVER } from './limits.constants.ts'",
	"import { EXTRA } from './extra.constants.ts'",
	"import { Typed } from './typed.constants.ts'",
	"import { it } from 'vitest'",
)
export const SHAPE_AND_EXTRA_TEST_TEXT = textOf(
	"import { Shape } from './limits.constants.ts'",
	"import { EXTRA } from './extra.constants.ts'",
	"import { Typed } from './typed.constants.ts'",
	"import { it } from 'vitest'",
)
