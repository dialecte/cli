import { NODE_TEST_SPECIFIER, VITEST_PACKAGE } from './tdd.constants.ts'

/** The test runner modules a production file never imports: the runner tdd runs JS/TS files with, and node's own. */
export const TEST_RUNNER_MODULES: readonly string[] = [VITEST_PACKAGE, NODE_TEST_SPECIFIER]

/** The first line of a red refused for test code outside a test folder: `{count}` the named files. */
export const MISPLACED_HELPER_SUMMARY =
	'tdd red: refused before any run: {count} test code file(s) outside a test folder; nothing recorded'

/** One line per named file: `{file}`, `{through}` the module it imports as written. */
export const MISPLACED_HELPER_LINE =
	'refused  {file}  imports {through}: test code outside a test folder, which tdd counts as production; a red would hold it there and a later move would read as a rollback'

/** The route, said once after the files. */
export const MISPLACED_HELPER_ROUTE =
	'move each into a test folder (test/, tests/ or __tests__/) and update its imports, then run tdd red again; code the package ships with its tests sits in a narrow folder it declares production: "dialecte": { "tdd": { "production": ["<folder>"] } }'

/** A declaration file: it runs nothing, so it is never a misplaced helper. */
export const DECLARATION_FILE_PATTERN = /\.d\.[cm]?ts$/
