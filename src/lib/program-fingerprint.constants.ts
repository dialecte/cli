/** `GIT_CONFIG` left out of one git command: set, `git config` reads that file alone, unlike the rest of git. */
export const UNSET_GIT_CONFIG_ENVIRONMENT = { GIT_CONFIG: undefined } as const

/** The `branch.<name>.*` settings other worktrees and editors write as they work: never compared. */
export const UNCOMPARED_BRANCH_SETTINGS: ReadonlySet<string> = new Set([
	'remote',
	'merge',
	'rebase',
	'vscode-merge-base',
	'gh-merge-base',
])

/** A subsection printed as it is; any other may be a URL holding a token. */
export const PRINTABLE_SUBSECTION_PATTERN = /^[A-Za-z0-9._-]+$/

/** What is printed for a subsection that is not safe to print. */
export const HIDDEN_SUBSECTION = '*'

/** The most entries read under the hooks folder. */
export const HOOKS_ENTRY_LIMIT = 2000

/** The error codes of a path with nothing at it. */
export const NOT_THERE_CODES: ReadonlySet<string> = new Set(['ENOENT', 'ENOTDIR'])

/** npm's settings file at the top of a worktree. */
export const NPM_SETTINGS_FILE = '.npmrc'
