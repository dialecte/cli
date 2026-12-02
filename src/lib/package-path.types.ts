/** A written word as the package path it names, or the refusal line (`<why> - <fix>`) saying why it names none. */
export type WrittenPathAnswer = { path: string } | { refusal: string }

/** What reading a written word needs: the package root, its path from the repository top and the word. */
export type ReadWrittenParams = {
	/** The package root: the command's folder for `tdd` and `gate`, the package root of the folder for the lot verbs. */
	root: string
	/** The package's path from the repository top (`readPackagePrefix`): `''` at the top or outside git. */
	prefix: string
	/** The word as written. */
	written: string
}

/** The two readings of a word written from the repository top, for the `ambiguous` refusal. */
export type TopReading = {
	/** The package path the package-root reading gives. */
	fromPackage: string
	/** The package path the repository-top reading gives, or `PACKAGE_ITSELF`. */
	fromTop: string
}

/** What `readFilePart` needs: the params of the reading, plus the word the refusals name. */
export type ReadFilePartParams = ReadWrittenParams & {
	/** The word a refusal names: the file part itself, or the whole case word it belongs to. */
	shown: string
}

/** A package root and a path read as a pair: the path is looked at from that root. */
export type RootedPath = { root: string; path: string }
