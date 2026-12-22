/** The refusal texts of a local file git does not judge safe, as a reader prints them (after `<file>:<line>: `). */
export const TRACKED_TEXT =
	'tracked by git, so personal settings would be committed: untrack it (git rm --cached .dialecterc.local, at the top of the main checkout) and ignore it; its settings are not read'

export const EXPOSED_TEXT =
	'not ignored by git, so personal settings could be committed: add the line /.dialecterc.local* to .gitignore or .git/info/exclude; its settings are not read'
