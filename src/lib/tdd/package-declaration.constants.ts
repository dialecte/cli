/** What is declared when no declaration is given. */
export const NO_DECLARATION = {
	productionFolders: [],
	generatedDocs: [],
} as const

/** The texts of a package's declaration read at its lot base. */
export const DECLARATION_TEXTS = {
	baseUnread:
		"the declaration at the lot base {commit} does not read ({why}): this worktree's counts",
	baseUnresolved:
		'{failure}; dialecte tdd red --base <ref> names the commit the declaration is read at',
	unreadCard: 'declaration unread: {text}',
	configUnread: '{file} does not read ({why}): repair it',
	configWhy: '{file}: {why}',
	gitUnread: 'git cannot read {what} ({why}): repair the repository, then run the command again',
	headCommit: 'the commit HEAD names',
	atLotBase: '{file} at the lot base {commit}',
	packageFolder: "the package's folder",
} as const

/** git's words for a folder no repository holds. */
export const NO_REPOSITORY_PATTERN = /not a git repository \(or any /

/** The build config whose `exclude` names the kinds of file that are test code. */
export const BUILD_CONFIG_FILE = 'tsconfig.build.json'

/** TypeScript's codes for an `extends` it cannot read: `Cannot read file`, `File not found`. */
export const UNREAD_EXTENDS_CODES: readonly number[] = [5083, 6053]

/** A declaration file's extension, else the last one. */
export const FILE_EXTENSION_PATTERN = /(\.d\.[mc]?ts|\.[^.]*)$/

/** A wildcard, then a dotted literal: what makes a file name without its extension name a kind of file. */
export const NAMED_KIND_PATTERN = /[*?].*\.[^.*?]/
