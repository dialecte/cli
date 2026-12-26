import type { StationFileKind } from '../src/lib/store/station-kind-refusal.types.ts'

/** The files a station-tree lot's repository commits before any station runs. */
export const STATION_TREE_COMMITTED_FILES: Readonly<Record<string, string>> = {
	'package.json': '{ "name": "scratch", "type": "module" }\n',
	'.gitignore': 'dist/\n',
	'src/a.ts': 'export const a = 1\n',
	'src/a.test.ts': "import { a } from './a.ts'\nvoid a\n",
}

/** The message of the commit that holds them. */
export const STATION_TREE_COMMIT_MESSAGE = 'station tree fixture'

/** The station the anchor end of a station-tree lot names. */
export const STATION_TREE_ANCHOR_STATION = 'test-reviewer'

/** The verb words the station-kind refusal lines name. */
export const STATION_TREE_VERB = 'lot station'

/** The verb words the snapshot refusal lines name. */
export const STATION_TREE_SNAPSHOT_VERB = 'lot snapshot'

/** The local time a tree lot's snapshot is taken at: later than the test-day moves. */
export const STATION_TREE_SNAPSHOT_AT = new Date(2026, 10, 12, 10, 30, 0)

/**
 * The expected refusal lines, written out as literals: the tests state what the verb prints and read none of the
 * engine's own templates. `{name}` placeholders are filled by the helpers.
 */
export const STATION_TREE_KIND_WORDS: Readonly<Record<StationFileKind, string>> = {
	test: 'test code',
	production: 'production',
}

/** The order the kinds are named in the keep line. */
export const STATION_TREE_KIND_ORDER: readonly StationFileKind[] = ['test', 'production']

/** One line per listed file, in both refusals. */
export const STATION_TREE_FILE_LINE = '  {kind}: {file}'

/** The refusal of a station that writes every listed kind (ST-1): the head and the route. */
export const STATION_TREE_OWN_LINES = {
	head: '{verb}: the {station} station of {lot} cannot start: files it writes changed after the end of run {run} ({at}), outside any station:',
	route:
		'route: undo each change (a changed file reads as it was with git show {tree}:<file>; a new file moves out of the worktree), run this start again, then make the change inside the {station} station',
} as const

/** The tree-book refusal: the head, the route, the keep line with its writers, and the merge or rebase line. */
export const STATION_TREE_BOOK_LINES = {
	startHead:
		'{verb}: the {station} station of {lot} cannot start: files changed after the end of run {run} ({at}), outside any station:',
	route:
		'route: undo each change (a changed file reads as it was with git show {tree}:<file>; a new file moves out of the worktree), then run this start again',
	keep: 'a change to keep is made inside the station that writes it, when the walk next names it: {writers}',
	writer: '{kind} in the {stations} station',
	noWriter: '{kind}: no station writes it',
	startMidMerge:
		'{verb}: the {station} station of {lot} cannot start: a merge or a rebase is in progress in its worktree; finish it and commit it, then run this start again',
	snapshotHead:
		'{verb}: round {round} of {lot} cannot be taken: files changed after the end of run {run} ({at}), outside any station:',
	snapshotRoute:
		'route: undo each change (a changed file reads as it was with git show {tree}:<file>; a new file moves out of the worktree), then take this snapshot again',
	snapshotMidMerge:
		'{verb}: round {round} of {lot} cannot be taken: a merge or a rebase is in progress in its worktree; finish it and commit it, then take this snapshot again',
} as const

/** How the writers of several kinds, and several writers of one kind, are joined. */
export const STATION_TREE_WRITERS_SEPARATOR = ', '
export const STATION_TREE_STATIONS_SEPARATOR = ' or '
