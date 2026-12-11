/** The vitest words that filter the tests of a file by name or tag: a run with one runs only some cases of the files it loads. */
export const NAME_FILTER_WORDS: readonly string[] = [
	'-t',
	'--testNamePattern',
	'--test-name-pattern',
	'--tagsFilter',
	'--tags-filter',
]

/** The `--x=` forms of the name-filter words. */
export const NAME_FILTER_PREFIXES: readonly string[] = NAME_FILTER_WORDS.map((word) => `${word}=`)

/** The vitest words that skip files: a run with one loads only some of the suite's files. */
export const FILE_SKIP_WORDS: readonly string[] = [
	'related',
	'--related',
	'--changed',
	'--shard',
	'--exclude',
]

/** The `--x=` forms of the file-skip words. */
export const FILE_SKIP_PREFIXES: readonly string[] = [
	'--related=',
	'--changed=',
	'--shard=',
	'--exclude=',
]

/** The words of a vitest command that run only part of the selected tests: a step with one makes no project claim. */
export const STEP_NARROWING_WORDS: readonly string[] = [...FILE_SKIP_WORDS, ...NAME_FILTER_WORDS]

/** The `--x=` forms of the narrowing words. */
export const STEP_NARROWING_PREFIXES: readonly string[] = [
	...FILE_SKIP_PREFIXES,
	...NAME_FILTER_PREFIXES,
]

/** A project name negated (`!name`) selects nothing: it names no project. */
export const NEGATED_PROJECT_PREFIX = '!'

/** A test key's project text: `|<project>| <file>`. */
export const KEY_PROJECT_TEXT_PATTERN = /^\|([^|]*)\|/

/** A browser instance name `<parent> (<browser>)`: its parent is the text before the suffix. */
export const BROWSER_INSTANCE_PATTERN = /^(.*\S)\s+\([^()]*\)$/

/** A quoted segment of a shell text (single or double quotes): removed before the chain operators are looked for. */
export const QUOTED_SEGMENT_PATTERN = /'[^']*'|"(?:[^"\\]|\\.)*"/g

/** A chain operator other than `&&`: `;`, `||`, or a single `&` that is neither part of `&&` nor a redirection (`2>&1`, `&>`). */
export const NON_AND_CHAIN_PATTERN = /;|\|\||(?<![&>])&(?![&>])/
