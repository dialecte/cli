/** The test code a frozen-edit lot commits and its ledger freezes: tests, a helper, a test a red left open. */
export const FROZEN_EDIT_COMMITTED_FILES: Readonly<Record<string, string>> = {
	'src/b.test.ts': "import { a } from './a.ts'\nvoid a\nvoid 'b'\n",
	'src/c.test.ts': "import { a } from './a.ts'\nvoid a\nvoid 'c'\n",
	'src/never-named.test.ts': "import { a } from './a.ts'\nvoid a\nvoid 'never'\n",
	'test/helper.ts': "export const helper = 'helper'\n",
}

/** The files the first freeze of the ledger names (`src/a.test.ts` comes from the station-tree lot). */
export const FROZEN_EDIT_FROZEN_FILES: readonly string[] = [
	'src/a.test.ts',
	'src/b.test.ts',
	'test/helper.ts',
]

/** The test file the second ledger entry leaves open, with the row its red refused. */
export const FROZEN_EDIT_OPEN_FILE = 'src/c.test.ts'

/** The message of the commit that holds the files above. */
export const FROZEN_EDIT_COMMIT_MESSAGE = 'frozen edit fixture'

/** A rewrite of a test file that changes its tokens (quotes, a trailing semicolon). */
export const FROZEN_EDIT_REWRITE = 'import { a } from "./a.ts";\nvoid a;\nvoid "rewritten";\n'

/** The clock of the ledger entries the fixture writes. */
export const FROZEN_EDIT_LEDGER_AT = '2026-01-01T00:00:00.000Z'
