/** How emitted files are formatted: `--format-config <path>`, `--no-format`. */
export type FormatOpts = {
	config?: string
	skip?: boolean
	/**
	 * The oxfmt to run by path, instead of the project's or the cli's own: a node script (its first line a node
	 * shebang) runs under the running node, exec bit or not; any other file (a native binary, a shell script) runs
	 * directly.
	 */
	bin?: string
}

/** The files to format, relative to `root` (or absolute), and how to format them. */
export type FormatFilesParams = { root: string; files: string[]; options?: FormatOpts }

/** What a formatter is spawned as: the file to run and the arguments before oxfmt's own. */
export type FormatterCommand = { file: string; lead: string[] }
