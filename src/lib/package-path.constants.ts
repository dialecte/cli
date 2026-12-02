/**
 * The refusal of a written path, one line `<why> - <fix>`; the caller puts `<verb>: ` before it. `{written}` is the
 * word as written, `{root}` the package root; `ambiguous` also names the two readings, `{fromPackage}` (the package
 * path the package-root reading gives) and `{fromTop}` (the one the repository-top reading gives).
 */
export const PACKAGE_PATH_REFUSALS = {
	empty: 'an empty path - name a file of the package',
	outside: '{written} is outside the package {root} - name a file inside the package',
	ambiguous:
		'{written} names {fromPackage} from the package root and {fromTop} from the repository top - write ./{written} for the first, or the path absolute',
	notAPath: '{written} names no file of the package - name a file, a folder or a glob inside it',
} as const

/** The `{fromTop}` of an `ambiguous` refusal when the word names the package itself from the repository top. */
export const PACKAGE_ITSELF = 'the package itself'

/** The `{fromTop}` of an `ambiguous` refusal when the word read from the repository top leaves the package. */
export const OUTSIDE_THE_PACKAGE = 'outside the package'

/** The path segment that leaves the folder it is in: a package path holds none. */
export const PARENT_SEGMENT = '..'

/** The path segment that names the folder it is in: a package path holds none. */
export const CURRENT_SEGMENT = '.'

/** Two or more `/` in a row in a written path: one `/`. */
export const REPEATED_SLASHES_PATTERN = /\/{2,}/g

/** A leading `./` of a written path (after the slashes collapsed): it always means "from the package root". */
export const LEADING_CURRENT_FOLDER_PATTERN = /^\.\//

/** The separator of the segments of a package path. */
export const PATH_SEPARATOR = '/'

/** The character a package path never holds (a glob escape included). */
export const BACKSLASH = '\\'
