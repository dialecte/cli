/** The word the cases hold in a value or a forbidden list: no printed line, warning or thrown name may hold it. */
export const SECRET_WORD = 'qzvalueword'

/** The line of a value holding a word of the forbidden list, as the map writes it. */
export const FORBIDDEN_WORD_LINE =
	'config set: the value holds a word of your forbiddenWords list; nothing written'

/** The line of a forbidden list `set` cannot read: the file, the line and the problem are captured. */
export const LIST_UNREADABLE_PATTERN =
	/^config set: your forbiddenWords list cannot be read \((.+?):(\d+): (\S.*)\), so the value cannot be checked; nothing written$/

/** How the reader of the forbidden words words a user file it cannot read, up to the system's reason. */
export const LIST_UNREADABLE_PROBLEM_START = 'the forbidden words list {file} cannot be read: '

/** The text of a field outside the allowed ones, as `set` prints it: the field is never named. */
export const FIELD_OUTSIDE_LINE = 'config set: load: has a field outside the allowed ones (budget)'

/** The text of a value that is not a text, as `set` prints it for `editor`. */
export const NOT_A_TEXT_LINE = 'config set: editor: must be a text'

/** The variables a spawned cli keeps from the test's own: what finds `node` and git. */
export const SPAWN_KEPT_VARIABLES = ['PATH', 'GIT_CONFIG_GLOBAL'] as const
