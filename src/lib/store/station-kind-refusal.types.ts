/** The kinds of file a station start guards: test code, and production (everything else but free markdown). */
export type StationFileKind = 'test' | 'production'

/** A file changed after the last end, outside any station, with the kind it is of. */
export type ListedFile = { kind: StationFileKind; file: string }

/** What the drift reader answers: a merge or rebase in progress, or the files listed against the tree of the last end. */
export type StationDrift =
	| { midMerge: true }
	| {
			midMerge: false
			run: unknown
			at: unknown
			tree: string
			listed: ListedFile[]
	  }

/** What the drift reader answers when nothing is listed and the comparison could not be made: why. */
export type UncheckedDrift = { unchecked: string }

/** A drift that lists files: not a merge or a rebase in progress. */
export type FilesDrift = Extract<StationDrift, { midMerge: false }>
