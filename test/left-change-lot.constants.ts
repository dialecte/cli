import { A4_CASE } from './orphaned-reds-lot.constants.ts'
import { RETIRE_FILE } from './retire-lot.constants.ts'

/** A test file the lot adds (the base holds none of it): its one case is red on the buggy production. */
export const NEW_FILE = 'src/dataflow/extra.test.ts'
export const NEW_CASE_NAME = A4_CASE.name
export const NEW_LABEL = `${NEW_FILE}::${NEW_CASE_NAME}`

/** The second case of the new file: passes on the base, so a person accepts it. */
export const NEW_ACCEPTED_NAME = 'add > minus one plus two → positive'
export const NEW_ACCEPTED_LABEL = `${NEW_FILE}::${NEW_ACCEPTED_NAME}`
export const NEW_ACCEPT_REASON = 'the base summed negatives right already'

/** An unrelated production file a row stages, so that a commit holds something besides the deleted test file. */
export const UNRELATED_FILE = 'src/dataflow/note.ts'
export const UNRELATED_TEXT = 'export const note = 1\n'

/** The stable start of the `left-change` refusal text (the design's text, up to its first colon). */
export const LEFT_CHANGE_PREFIX =
	"its file is no longer part of the change (deleted, or restored to the base's text), so its red has no green:"

/** The two routes the text names. */
export const LEFT_CHANGE_ROUTES = ['lot moved', 'lot gone'] as const

/** The reason `tdd status --json` gives. */
export const LEFT_CHANGE_REASON = 'left-change'

/** When each run of a left-change lot happens (after the lot's start, in order). */
export const GREEN_AT = new Date('2026-11-24T09:45:00.000Z')
export const ACCEPT_AT = new Date('2026-11-24T09:35:00.000Z')
export const ACCEPTED_RED_AT = new Date('2026-11-24T09:40:00.000Z')
export const GONE_AT = new Date('2026-11-24T10:00:00.000Z')

/** Where a row renames `NEW_FILE` to, with no `lot moved` entry. */
export const RENAMED_NEW_FILE = 'src/dataflow/extra-moved.test.ts'

/** A vitest config whose globs match every test file but `NEW_FILE`. */
export const EXCLUDING_NEW_FILE_CONFIG = `export default { test: { include: ['src/**/*.test.ts'], exclude: ['${NEW_FILE}'] } }\n`

/** A vitest config whose globs match every test file but the base file `RETIRE_FILE`. */
export const EXCLUDING_BASE_FILE_CONFIG = `export default { test: { include: ['src/**/*.test.ts'], exclude: ['${RETIRE_FILE}'] } }\n`

/** A test file of the base that a lot never touches (the base branch may move or delete it). */
export const UNTOUCHED_TEST_FILE = 'src/dataflow/other.test.ts'

/** An unrelated production file the base branch gains while a lot is open. */
export const BASE_GAINED_FILE = 'src/dataflow/gained.ts'
export const BASE_GAINED_TEXT = 'export const gained = 1\n'

/** The text a corrupted ledger file holds. */
export const CORRUPT_LEDGER_TEXT = '{ not json'
