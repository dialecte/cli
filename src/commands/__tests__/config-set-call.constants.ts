/** The header and `schema` line the writer gives a new `.dialecterc.local`. */
export const LOCAL_FILE_HEADER =
	'# Dialecte personal settings for this repository - never committed\nschema: 1\n'

/** The name of the local file at the top of a checkout. */
export const LOCAL_FILE_NAME = '.dialecterc.local'

/** A refusal naming a file and a line, `set` stopping before it writes: its file, line and problem are captured. */
export const FIX_FIRST_PATTERN =
	/^config set: (.+):(\d+): (\S.*); fix the file first, nothing written$/

/** The line of a write the filesystem refused: the file, then the error code. */
export const CANNOT_WRITE_PATTERN = /^config set: cannot write (.+): (E[A-Z]+); nothing written$/

/** The line of git failing to read the repository, with its reason. */
export const GIT_UNREADABLE_PATTERN =
	/^config set: git cannot read this repository: \S.*; nothing written$/
