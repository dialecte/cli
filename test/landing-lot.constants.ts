/** The lot of the landing-lot cases: its store name, its branch, its file and that file's first text. */
export const LANDING_LOT = '0001-repo-x'
export const LANDING_LOT_BRANCH = 'feat/x'
export const LANDING_LOT_FILE = 'src/x.ts'
export const LANDING_LOT_TEXT = 'export const x = 1\n'

/** What main writes over the lot's line once the lot squash-merged: the same lines edited again. */
export const MAIN_EDIT_TEXT = 'export const x = 2\n'

/** What main commits when it moves on without the lot: a file only main writes. */
export const MAIN_MOVES_ON: Readonly<Record<string, string>> = {
	'src/main.ts': 'export const main = 1\n',
}

/** A file the lot commits after its landing: work of its own the base does not hold. */
export const AFTER_LANDING_FILE = 'src/after.ts'

/** The pull request number the fake host gives the lot's pull request. */
export const LANDING_CHANGE_REQUEST_NUMBER = 9

/** When the landing-lot cases run. */
export const LANDING_NOW = new Date('2026-11-17T22:00:00.000Z')

/** Past the sweep's grace of a lot whose landing fact is written at `LANDING_NOW`. */
export const AGED = new Date(LANDING_NOW.getTime() + 60 * 60_000)

/** The declaration a lot worktree holds (`.dialecte/lot.json`). */
export const OWN_DECLARATION = '{ "tdd": "exempt: a landing case" }\n'

/** A base branch the repository's package.json names that exists nowhere: no base branch resolves. */
export const MISSING_BASE_BRANCH = 'trunk'

/** The uncommitted note that makes a settled lot's worktree dirty. */
export const DIRTY_NOTE = 'notes.md'
export const DIRTY_NOTE_TEXT = 'not committed\n'

/** What a file hidden from git status is edited to. */
export const HIDDEN_EDIT_TEXT = 'edited, never committed\n'
