/** The package file listing the modules whose sentences live in a registry (package-relative paths, a JSON array). */
export const COVERED_MODULES_FILE = 'src/lib/engine-exits/covered-modules.json'

/** Two spaced words: a word, at most one punctuation mark, spaces, the start of a second word. */
export const SENTENCE_PATTERN = /[A-Za-z][A-Za-z'-]*[,;:.)]? +[A-Za-z<(`'-]/

export const UNREGISTERED_REFUSAL_MESSAGE =
	'a sentence in a covered module: move the text into a keyed registry or a `*_LINES` object of a `*.constants.ts` file'

export const UNREADABLE_COVERED_LIST_MESSAGE =
	'the list of covered modules is not a JSON array of strings: write it as ["src/path/module.ts", ...]'

/** A list entry naming no file of the package: `{entry}` as written. */
export const STALE_COVERED_ENTRY_MESSAGE =
	'the covered entry `{entry}` names no file of the package: write the package path of an existing file, or remove the entry'
