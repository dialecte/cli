/** The reasons a person line is refused by its form, and the words that read it (`lineReadinessOf`). */

export const LINE_FORM_REASONS = {
	hidden:
		'a character that does not show, or a space that is not a plain one: a line break, a tab, a control or an invisible character',
	noCd: 'the line does not start with cd <absolute path> &&',
	expanded:
		'the shell would change the line before it runs it ($, a backtick or !): write the value itself, or put the word in single quotes',
	manyCommands: 'more than one command',
	note: 'a note in the command',
	placeholder: 'a placeholder {word}',
	notPlain:
		'the line is not plain: one space between words, and quotes around a word that holds anything but letters, digits and . _ / @ % + = : , -',
	dotFolder: 'the folder after cd holds a . or .. part: write its path in full',
	noFolder: 'the folder {path} does not exist',
	notThisCli:
		"the command is not this cli: after && comes dialecte, npx --no-install dialecte in a folder that installs @dialecte/cli, or node with this cli's own file",
	onlyHelp: 'the line only prints the help: -h or --help stands in it',
	notApprove: 'not an approve line',
	notThisVerb: "the arguments are not lot {verb}'s",
} as const

/** The operator between the `cd` and the command. */
export const LINE_JOIN_OPERATOR = '&&'

/** A command operator left outside quotes once the join is taken out: a second command, or one with nothing after it. */
export const LINE_OPERATOR_PATTERN = /[&|;]/

/** The characters that open a note: a group or a comment. */
export const LINE_NOTE_CHARACTERS: readonly string[] = ['(', '#']

/** A word holding a placeholder such as `<who>`. */
export const LINE_PLACEHOLDER_PATTERN = /<[^<>]*>/

/** One word of the shape, as it is cut: bare (still to be held against `SHELL_PLAIN_WORD`), single or double quoted. */
const LINE_WORD = `(?:[^ '"]+|'[^']*(?:'\\\\''[^']*)*'|"[^"\\\\$\`!]*")`

/** The whole line of the shape: `cd <word> && <word> ...`, one space between words; the folder word, then the rest. */
export const LINE_SHAPE_PATTERN = new RegExp(
	`^cd (${LINE_WORD}) && (${LINE_WORD}(?: ${LINE_WORD})*)$`,
)

/** Each word of a text that has the shape. */
export const LINE_WORDS_PATTERN = new RegExp(LINE_WORD, 'g')

/** The start of a line that names its folder, whatever follows; the folder word. */
export const LINE_START_PATTERN = new RegExp(`^cd +(${LINE_WORD}) +&&`)

/** A `'` inside a single-quoted word, as it is written. */
export const LINE_QUOTE_INSIDE = "'\\''"

/** A character that does not show, or a space other than U+0020. */
export const LINE_HIDDEN_PATTERN =
	/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]|(?! )\p{Zs}/u

/** What the shell changes a line by, outside single quotes. */
export const LINE_EXPANSION_PATTERN = /[$`!]/

/** The folder parts the shell and the file system may read differently. */
export const LINE_DOT_PARTS: readonly string[] = ['.', '..']

/** The word that runs the cli's file. */
export const LINE_NODE_WORD = 'node'

/** The word after `node` that is its debugger command, not a file. */
export const LINE_NODE_DEBUGGER_WORD = 'inspect'

/** What keeps `npx` from fetching a package. */
export const LINE_NPX_OPTION = '--no-install'

/** The project file of npm's settings, which can change what `npx` runs. */
export const NPM_SETTINGS_FILE = '.npmrc'

/** What npm reads as `/` in a `bin` key before it takes the key's base name as the bin's name. */
export const BIN_KEY_SEPARATOR_PATTERN = /[\\:]/g
