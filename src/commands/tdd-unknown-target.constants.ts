/** The scratch texts, names and bounds of the `tdd` target rows: unknown, cut, skipped, bracketed and every-project ids. */

/** The clock of the rows. */
export const NOW = new Date('2026-12-21T12:00:00.000Z')

/** A test file of two `$name` rows: one title of sixty characters, past vitest's default cut, and a short one. */
export const LONG_ROW_FILE = 'src/long-row.test.ts'
export const LONG_NAME = 'b'.repeat(60)
export const LONG_ROW_TEXT = [
	"import { expect, it } from 'vitest'",
	`it.each([{ name: '${LONG_NAME}' }, { name: 'short' }])('$name', () => {`,
	'\texpect(1).toBe(2)',
	'})',
	'',
].join('\n')

/** The whole title vitest gives the long row: its value quoted, never cut. */
export const LONG_ROW_TITLE = `'${LONG_NAME}'`

/** The test file of one `$name` row past vitest's default cut, and its names: whole, and cut at forty characters. */
export const CUT_ROW_FILE = 'src/cut-row.test.ts'
export const CUT_ROW_NAME = 'c'.repeat(60)
export const CUT_ROW_TITLE = `'${CUT_ROW_NAME}'`
export const CUT_ROW_CUT_TITLE = `${CUT_ROW_TITLE.slice(0, 40)}…'`
export const CUT_ROW_TEXT = [
	"import { expect, it } from 'vitest'",
	`it.each([{ name: '${CUT_ROW_NAME}' }])('$name', () => {`,
	'\texpect(1).toBe(2)',
	'})',
	'',
].join('\n')

/** A node test file's case under a wrong name. */
export const WRONG_NODE_NAME = 'add > wrong'

/** Two projects running the same test files. */
export const TWO_PROJECTS_CONFIG = [
	"import { defineConfig } from 'vitest/config'",
	'export default defineConfig({ test: { projects: [',
	"\t{ test: { name: 'alpha', include: ['src/**/*.test.ts'] } },",
	"\t{ test: { name: 'beta', include: ['src/**/*.test.ts'] } },",
	'] } })',
	'',
].join('\n')

/** A file of one failing case, `shared one`, run by both projects. */
export const SHARED_FILE = 'src/shared.test.ts'
export const SHARED_NAME = 'shared one'
export const SHARED_TEXT = [
	"import { expect, it } from 'vitest'",
	`it('${SHARED_NAME}', () => { expect(1).toBe(2) })`,
	'',
].join('\n')

/** A file of one failing case whose title ends in a literal ` [x]`, run by no named project. */
export const BRACKET_FILE = 'src/bracket.test.ts'
export const BRACKET_NAME = 'brackets stay [x]'
export const BRACKET_TEXT = [
	"import { expect, it } from 'vitest'",
	`it('${BRACKET_NAME}', () => { expect(1).toBe(2) })`,
	'',
].join('\n')

/** A file of a case skipped at run time by an environment value, and one skipped as written. */
export const SKIPS_FILE = 'src/skips.test.ts'
export const RUNTIME_SKIP_VARIABLE = 'SKIP_THE_CASE'
export const RUNTIME_SKIP_NAME = 'maybe skipped'
export const WRITTEN_SKIP_NAME = 'skipped as written'
export const SKIPS_TEXT = [
	"import { expect, it } from 'vitest'",
	`it.skipIf(process.env.${RUNTIME_SKIP_VARIABLE})('${RUNTIME_SKIP_NAME}', () => { expect(1).toBe(2) })`,
	`it.skip('${WRITTEN_SKIP_NAME}', () => { expect(1).toBe(2) })`,
	'',
].join('\n')

/** A project `x`. */
export const X_PROJECT_CONFIG = [
	"import { defineConfig } from 'vitest/config'",
	"export default defineConfig({ test: { projects: [{ test: { name: 'x', include: ['src/**/*.test.ts'] } }] } })",
	'',
].join('\n')

/** A file of one failing case, `brackets stay`, run by project `x`: the target `brackets stay [x]` names it by its project. */
export const PROJECT_READING_FILE = 'src/project-reading.test.ts'
export const PROJECT_READING_NAME = 'brackets stay'
export const PROJECT_READING_TARGET = 'brackets stay [x]'
export const PROJECT_READING_TEXT = [
	"import { expect, it } from 'vitest'",
	`it('${PROJECT_READING_NAME}', () => { expect(1).toBe(2) })`,
	'',
].join('\n')

/** A file in the change whose top level throws, so the run does not list it. */
export const THROWING_ERROR = 'fault at load'
export const THROWING_FILE = 'src/throws-at-load.test.ts'
export const THROWING_NAME = 'never listed'
export const THROWING_TEXT = [
	"import { expect, it } from 'vitest'",
	`throw new Error('${THROWING_ERROR}')`,
	`it('${THROWING_NAME}', () => { expect(1).toBe(2) })`,
	'',
].join('\n')

/** A file of one failing case whose title holds a straight quote; the target types it with a curly one. */
export const QUOTED_FILE = 'src/quoted.test.ts'
export const QUOTED_NAME = "it's whole"
export const QUOTED_CURLY_NAME = QUOTED_NAME.replace("'", '\u{2019}')
export const QUOTED_TEXT = [
	"import { expect, it } from 'vitest'",
	`it("${QUOTED_NAME}", () => { expect(1).toBe(2) })`,
	'',
].join('\n')

/** A file the package commits, then moves with its bytes; its case is skipped at run time by an environment value. */
export const MOVED_SKIP_FROM = 'src/maybe.test.ts'
export const MOVED_SKIP_FILE = 'src/perhaps.test.ts'
export const MOVED_SKIP_VARIABLE = 'MOVED_CASE_SKIP'
export const MOVED_SKIP_NAME = 'maybe skipped'
export const MOVED_SKIP_TEXT = [
	"import { expect, it } from 'vitest'",
	`it.skipIf(process.env.${MOVED_SKIP_VARIABLE})('${MOVED_SKIP_NAME}', () => { expect(1).toBe(1) })`,
	'',
].join('\n')
/** The production before the move and after it (a change, so green has work). */
export const MOVED_SKIP_ADD =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
export const MOVED_SKIP_ADD_CHANGED =
	'export function add(left: number, right: number): number {\n\treturn right + left\n}\n'

/** Stands in a line's `{error}` so the text around it can be matched. */
export const ERROR_MARK = '\u{0}error\u{0}'

/** A changed test file that the config's `exclude` keeps out of the run, and that config. */
export const UNRUN_FILE = 'src/unrun.test.ts'
export const UNRUN_NAME = 'never run'
export const UNRUN_TEXT = [
	"import { expect, it } from 'vitest'",
	`it('${UNRUN_NAME}', () => { expect(1).toBe(2) })`,
	'',
].join('\n')
export const UNRUN_CONFIG = [
	"import { defineConfig } from 'vitest/config'",
	`export default defineConfig({ test: { exclude: ['${UNRUN_FILE}'] } })`,
	'',
].join('\n')
