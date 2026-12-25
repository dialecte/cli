/** The files of the type-only export rows of the lot symbol evidence: whole texts, one constant each. */
import { textOf } from './lot-symbol-evidence-fixtures.ts'

export { MODULE_FILE, SECOND_FILE, TEST_FILE } from './lot-symbol-evidence-exports.constants.ts'

const VITEST = "import { it } from 'vitest'"
/** The false read of the guard rows: a name the second target exports only as a type, read without the type keyword. */
const TYPED_FROM_SECOND_LINE = "import { Typed } from './second.ts'"

export const OLD_LINE = 'export const OLD = 1'

export const OLD_AND_INLINE_TYPE_SPECIFIER_TEXT = textOf(
	OLD_LINE,
	'interface Shape {}',
	'export { type Shape }',
)
export const OLD_AND_LOCAL_LIST_OF_INTERFACE_TEXT = textOf(
	OLD_LINE,
	'interface Shape {}',
	'export { Shape }',
)
export const OLD_AND_LOCAL_LIST_OF_TYPE_ALIAS_TEXT = textOf(
	OLD_LINE,
	'type Shape = { a: number }',
	'export { Shape }',
)
export const OLD_AND_INTERFACE_ONLY_TEXT = textOf(OLD_LINE, 'export interface Shape {}')
export const OLD_AND_VALUE_AND_INLINE_TYPE_TEXT = textOf(
	OLD_LINE,
	'const value = 1',
	'interface Shape {}',
	'export { type Shape, value }',
)

/** The second target in the guard rows: it gains a name exported only as a type. */
export const OLD_AND_TYPED_ONLY_TEXT = textOf(
	OLD_LINE,
	'interface Typed {}',
	'export { type Typed }',
)

/** G1: an imported binding passed on by a local list, and a re-export from a module. */
export const OLD_AND_IMPORTED_BINDING_AND_RELAY_TEXT = textOf(
	"import { helper } from './other.ts'",
	OLD_LINE,
	'export { helper }',
	"export { relay } from './other.ts'",
)
/** G2: an interface and a const of one name, exported by a local list. */
export const OLD_AND_INTERFACE_AND_CONST_LIST_TEXT = textOf(
	OLD_LINE,
	'interface Shape {}',
	'const Shape = {}',
	'export { Shape }',
)
/** G4: the lot adds an interface and a value. */
export const OLD_AND_INTERFACE_AND_VALUE_TEXT = textOf(
	OLD_LINE,
	'export interface Shape {}',
	'export const NEW = 2',
)

export const SHAPE_IMPORT_TEST_TEXT = textOf("import { Shape } from './mod.ts'", VITEST)
export const NAMESPACE_PASSED_WHOLE_TEST_TEXT = textOf(
	"import * as M from './mod.ts'",
	VITEST,
	'use(M)',
)
export const VALUE_AND_SHAPE_IMPORT_TEST_TEXT = textOf(
	"import { value, Shape } from './mod.ts'",
	VITEST,
)
export const HELPER_AND_RELAY_AND_TYPED_TEST_TEXT = textOf(
	"import { helper, relay } from './mod.ts'",
	TYPED_FROM_SECOND_LINE,
	VITEST,
)
export const SHAPE_AND_TYPED_TEST_TEXT = textOf(
	"import { Shape } from './mod.ts'",
	TYPED_FROM_SECOND_LINE,
	VITEST,
)
export const NAMESPACE_AND_TYPED_TEST_TEXT = textOf(
	"import * as M from './mod.ts'",
	TYPED_FROM_SECOND_LINE,
	VITEST,
	'use(M)',
)
