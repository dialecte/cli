/** The files of the rows where a helper the lot adds reaches a production module the lot adds, by a nested path. */
import { textOf } from './lot-symbol-evidence-fixtures.ts'

export { ONE_CASE_NAME, BASE_FILES } from './base-red-lot-symbol.constants.ts'
export { ADD_TEST_FILE } from './tdd-runners-node-workspace.constants.ts'

export const HELPER_FILE = 'test/station.ts'
export const ADDED_MODULE_FILE = 'src/factory/runner/station/run-station.ts'
/** A modified target whose lot text exports a name only as a type, read by the helper without the type keyword (a false read). */
export const TYPED_FILE = 'src/typed.ts'

const VITEST = "import { it } from 'vitest'"
const ADDED_MODULE_SPECIFIER = '../src/factory/runner/station/run-station.ts'

export const ADDED_MODULE_TEXT = textOf('export function runStation(): number {', '\treturn 6', '}')
export const TYPED_BASE_TEXT = textOf('export const OLD = 1')
export const TYPED_LOT_TEXT = textOf(
	'export const OLD = 1',
	'interface Typed {}',
	'export { type Typed }',
)

export const HELPER_OF_ADDED_MODULE_TEXT = textOf(
	`import { runStation } from '${ADDED_MODULE_SPECIFIER}'`,
	"import { Typed } from '../src/typed.ts'",
	'export function station(): number {',
	'\treturn runStation()',
	'}',
)
export const TEST_OF_HELPER_TEXT = textOf("import { station } from '../test/station.ts'", VITEST)
export const RUNNABLE_TEST_OF_HELPER_TEXT = textOf(
	"import { station } from '../test/station.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one', () => {",
	'\t\texpect(station()).toBe(6)',
	'\t})',
	'})',
)
