/** The ignore file of a package and the lines the cli keeps in it. */
import { LOCAL_FILE_IGNORE_LINE } from '../config/config.constants.ts'

/** The ignore file, at the package root. */
export const IGNORE_FILE = '.gitignore'

/** The lines every package ignores for the cli. */
export const IGNORE_LINES: readonly string[] = [LOCAL_FILE_IGNORE_LINE]

/** The comment the added lines sit under, written once in the file. */
export const IGNORE_LINES_COMMENT =
	'# Files of the dialecte cli, never committed (added by dialecte ci sync)'
