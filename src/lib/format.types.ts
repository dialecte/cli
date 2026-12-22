/** How emitted files are formatted: `--format-config <path>`, `--no-format`. */
export type FormatOpts = {
	config?: string
	skip?: boolean
	/** The oxfmt binary to run, instead of the project's or the cli's own. */
	bin?: string
}

/** The files to format, relative to `root` (or absolute), and how to format them. */
export type FormatFilesParams = { root: string; files: string[]; options?: FormatOpts }
