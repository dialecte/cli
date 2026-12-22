import { DEFAULT_CONFIG, DEFAULT_CONFIG_TEXT } from './tdd-bugs-zero-cases.constants.ts'

/** The files, texts and times of the rows where a changed test file's cases are not listed (BRK-1). */
export const A_FILE = 'src/a.test.ts'
export const B_FILE = 'src/b.test.ts'

/** A test file whose one `it` is registered, then a top level that throws (vitest reports the file failed, no case). */
export const TOP_LEVEL_THROW_TEXT =
	"import { it } from 'vitest'\nit('one', () => {})\nthrow new Error('top level boom')\n"

/** A test file with no test call at all. */
export const NO_TEST_CALL_TEXT = "import { describe } from 'vitest'\nexport const none = describe\n"

/** A test file whose only case is skipped. */
export const ALL_SKIPPED_TEXT =
	"import { describe, expect, it } from 'vitest'\ndescribe('a unit', () => {\n\tit.skip('skipped one → never runs', () => { expect(1).toBe(2) })\n})\n"

/** The case of `ALL_SKIPPED_TEXT`, as a label names it with its file. */
export const SKIPPED_CASE_NAME = 'a unit > skipped one → never runs'

/** The lot rows: the second changed file, with a case that is only text because the file does not parse. */
export const LOT_B_FILE = 'src/dataflow/b.test.ts'
export const LOT_B_CASE_NAME = 'b > b one → ok'
export const LOT_B_BROKEN_TEXT = [
	"import { describe, expect, it } from 'vitest'",
	"describe('b', () => {",
	"\tit('b one → ok', () => { expect(1).toBe(1) })",
	"\tit('b two → broken', () => {",
	'',
].join('\n')

/** The reason the lane or the person gives to accept the case of B. */
export const LOT_ACCEPT_REASON = 'the base already does it'
export const LOT_ACCEPT_PERSON = 'a-person'

/** What a broken first test file leaves after a call is kept: an `it` that never closes. */
export const UNCLOSED_CALL_TAIL = "it('broken → never closed', () => {\n"

/** Two vitest projects holding `src`: both load the file, or p2 answers its `./add.ts` import with a missing file. */
export const TWO_PROJECTS_CONFIG = [
	"import { defineConfig } from 'vitest/config'",
	'export default defineConfig({ test: { projects: [',
	"\t{ test: { name: 'p1', include: ['src/**/*.test.ts'] } },",
	"\t{ test: { name: 'p2', include: ['src/**/*.test.ts'] } },",
	'] } })',
	'',
].join('\n')

export const P2_BROKEN_CONFIG = [
	"import { defineConfig } from 'vitest/config'",
	"import { fileURLToPath } from 'node:url'",
	"const MISSING = fileURLToPath(new URL('./src/dataflow/missing.ts', import.meta.url))",
	'export default defineConfig({ test: { projects: [',
	"\t{ test: { name: 'p1', include: ['src/**/*.test.ts'] } },",
	"\t{ resolve: { alias: [{ find: /^\\.\\/add\\.ts$/, replacement: MISSING }] }, test: { name: 'p2', include: ['src/**/*.test.ts'] } },",
	'] } })',
	'',
].join('\n')

export const VITEST_CONFIG_FILE = 'vitest.config.ts'

/** The proven package of the reader rows: `add` red on its stub, then green on its implementation. */
export const ADD_FILE = 'src/add.ts'
export const ADD_TEST_FILE = 'src/add.test.ts'
export const ADD_STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
export const ADD_IMPLEMENTED =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
/** The implementation after a production edit that no longer parses. */
export const ADD_BROKEN = 'export function add(left: number, right: number): number {\n'
export const ADD_TEST_TEXT = [
	"import { add } from './add.ts'",
	"import { expect, it } from 'vitest'",
	"it('one plus two → three', () => { expect(add(1, 2)).toBe(3) })",
	'',
].join('\n')

/** What a file whose cases cannot be listed prints in `tdd status` and the gate, before its failure. */
export const CANNOT_LIST_LABEL = 'cannot list'
/** What a file whose cases cannot be listed prints in `tdd green`. */
export const GREEN_REFUSED_LABEL = 'refused'
/** The gate's reason for a frozen file a production edit broke. */
export const NOT_LISTED_REASON_SEGMENT = '; 1 test file(s) whose cases cannot be listed'
/** The gate's reason for a file red never froze. */
export const UNFROZEN_REASON_PREFIX = 'test code changed outside tdd red: '
/** The hook's first line prefix when the tdd step fails. */
export const HOOK_TDD_FAIL_PREFIX = 'FAIL  tdd  '

/** The listing rows' shared times and file of the pure `readRunCases` row (L-6). */
export const LISTING_FILE = 'src/f.test.ts'
export const LISTING_FILE_TEXT = "import { it } from 'vitest'\nit('a', () => {})\n"
export const LISTING_LOAD_ERROR_MESSAGE = 'Failed to resolve import "./missing.ts" from "src/f.ts"'
export const LISTING_PACKAGE_JSON = { name: 'demo' }

/** The label of B's case in the lot rows. */
export const LOT_B_LABEL = `${LOT_B_FILE}::${LOT_B_CASE_NAME}`

/** The package's default vitest config only. */
export const DEFAULT_ONLY_CONFIGS = { [DEFAULT_CONFIG]: DEFAULT_CONFIG_TEXT }

/** The detail `tdd green` prints on the refused line of a test file that fails to load in a project (unlisted, fail closed). */
export const GREEN_CANNOT_LIST_DETAIL =
	'cannot list its cases: error (not a red): cannot load in this project'
