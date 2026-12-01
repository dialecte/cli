/** The sentinel the tier map holds for a tier with no model name; it names nothing and is left out of the registry names. */
export const NO_NAME_MODEL = 'the current flagship'

/** The key of the skills folders registry that is the shared folder, not a harness: it is left out of the registry names. */
export const SHARED_SKILLS_KEY = 'agents'

/** The characters that, written right before a lowercase name, mark it as a path, a list value or a flag value. */
export const GLUE_CHARACTERS = './<|,='

/** An opening or closing fence line: indentation, then a run of three or more backticks or tildes, then the rest. */
export const FENCE_LINE_PATTERN = /^\s*(`{3,}|~{3,})(.*)$/

/**
 * A blank line (a newline, optional spaces, tabs or carriage returns, a newline): it ends a paragraph, so no code
 * span crosses it; LF and CRLF line ends alike.
 */
export const BLANK_LINE_PATTERN = /\n[ \t\r]*\n/g

/** A run of backticks: the delimiter of a code span. */
export const BACKTICK_RUN_PATTERN = /`+/g

/** A flag: two dashes and a letter, after a leading bracket or parenthesis is stripped. */
export const FLAG_PATTERN = /^--[a-z]/i

/** The characters stripped from the front of the word before a name when it is read as a flag. */
export const FLAG_LEADING_PATTERN = /^[[(]+/
