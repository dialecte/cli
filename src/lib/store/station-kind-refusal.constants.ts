import { TEST_CODE_KIND } from '../tdd/tdd.constants.ts'

import type { StationFileKind } from './station-kind-refusal.types.ts'

/** The word each kind goes by in the refusal. */
export const STATION_FILE_KIND_WORDS: Readonly<Record<StationFileKind, string>> = {
	test: TEST_CODE_KIND,
	production: 'production',
}

/** Markdown outside test code (docs, README, changelog fragments, notes) is free: never counted as production. */
export const FREE_FILE_PATTERN = /\.md$/

/** The lines of the refusal: the head, one line per file, the route. */
export const STATION_KIND_LINES = {
	head: '{verb}: the {station} station of {lot} cannot start: files it writes changed after the end of run {run} ({at}), outside any station:',
	file: '  {kind}: {file}',
	route:
		'route: undo each change (a changed file reads as it was with git show {tree}:<file>; a new file moves out of the worktree), run this start again, then make the change inside the {station} station',
} as const

/** The tree-book refusal: a start or a snapshot while files changed after the last end outside any station. */
export const TREE_BOOK_LINES = {
	startHead:
		'{verb}: the {station} station of {lot} cannot start: files changed after the end of run {run} ({at}), outside any station:',
	route:
		'route: undo each change (a changed file reads as it was with git show {tree}:<file>; a new file moves out of the worktree), then {again}',
	keep: 'a change to keep is made inside the station that writes it, when the walk next names it: {writers}',
	writer: '{kind} in the {stations} station',
	noWriter: '{kind}: no station writes it',
	startAgain: 'run this start again',
	startUnread: '{verb}: the {station} station of {lot} cannot start: {problem}',
	snapshotUnread: '{verb}: round {round} of {lot} cannot be taken: {problem}',
	startMidMerge:
		'{verb}: the {station} station of {lot} cannot start: a merge or a rebase is in progress in its worktree; finish it and commit it, then run this start again',
	snapshotHead:
		'{verb}: round {round} of {lot} cannot be taken: files changed after the end of run {run} ({at}), outside any station:',
	snapshotAgain: 'take this snapshot again',
	snapshotMidMerge:
		'{verb}: round {round} of {lot} cannot be taken: a merge or a rebase is in progress in its worktree; finish it and commit it, then take this snapshot again',
} as const

/** How the writers of several kinds, and several writers of one kind, are joined. */
export const WRITERS_SEPARATOR = ', '
export const STATIONS_SEPARATOR = ' or '

/** The order the kinds are named in the keep line. */
export const KIND_ORDER: readonly StationFileKind[] = ['test', 'production']
