/** What is declared when no declaration is given. */
export const NO_DECLARATION = {
	productionFolders: [],
	generatedDocs: [],
} as const

/** The texts of a package's declaration read at its lot base. */
export const DECLARATION_TEXTS = {
	baseUnread:
		"the declaration at the lot base {commit} does not read ({why}): this worktree's counts",
	baseUnresolved: '{failure}; --base <ref> names the commit the declaration is read at',
	unreadCard: 'declaration unread: {text}',
} as const
