/** Note: an open entry the cli cannot name owes no file and stays open. */
export const OWED_UNKNOWN_ENTRY_NOTE = 'an open entry names no key: no file owed, it stays open'

/** Note prefix: owed files HEAD no longer holds, dropped (followed by `: <files>`). */
export const OWED_DROPPED_FILES_NOTE = 'owed files HEAD no longer holds are dropped'

/** Note prefix: owed keys of a project the step cannot run, left open (followed by `: <keys>`). */
export const OWED_LEFT_OPEN_NOTE = 'owed keys of a project the step does not run stay open'

/** Note: the step's command cannot take the owed files in place of `--changed`: no owed run. */
export const OWED_NOT_REWRITABLE_NOTE =
	'the step is not rewritten for owed files: no owed run (needs one plain command with a bare --changed)'

/** The flags the owed run ends with: the default reporter prints the module lines, no test file is no failure. */
export const OWED_RUN_FLAGS: readonly string[] = ['--reporter=default', '--passWithNoTests']

/** The bare changed-only word. */
export const CHANGED_WORD = '--changed'

/** A `--changed` word with a ref: `--changed=<ref>`. */
export const CHANGED_WITH_REF_PREFIX = `${CHANGED_WORD}=`

/** A word the shell would expand (a variable, a substitution, a glob): such a command is not rewritten. */
export const SHELL_EXPANSION_PATTERN = /[$`*?[]/

/** The `-z` sibling of `HEAD_FILES_ARGUMENTS` (test-evidence): NUL-separated names, so a name with a newline reads whole. */
export const HEAD_FILES_NUL_ARGUMENTS: readonly string[] = [
	'ls-tree',
	'-r',
	'-z',
	'--name-only',
	'HEAD',
]
