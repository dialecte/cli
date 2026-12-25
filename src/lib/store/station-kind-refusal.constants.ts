import { TEST_CODE_KIND } from '../tdd/tdd.constants.ts'

import type { StationFileKind } from './station-kind-refusal.types.ts'

/** The kinds of file each edit station writes: a start is refused while files of these kinds changed after the last end. */
export const STATION_START_KINDS: Readonly<Record<string, readonly StationFileKind[]>> = {
	'test-writer': ['test'],
	implementer: ['production'],
	fixer: ['test', 'production'],
}

/** The word each kind goes by in the refusal. */
export const STATION_FILE_KIND_WORDS: Readonly<Record<StationFileKind, string>> = {
	test: TEST_CODE_KIND,
	production: 'production',
}

/** Markdown outside test code (docs, README, changelog fragments, notes) is free: never counted as production. */
export const FREE_FILE_PATTERN = /\.md$/

/** The lines of the refusal: the head, one line per file, the route; `unread` when a git read of the worktree fails. */
export const STATION_KIND_LINES = {
	head: '{verb}: the {station} station of {lot} cannot start: files it writes changed after the end of run {run} ({at}), outside any station:',
	file: '  {kind}: {file}',
	route:
		'route: undo each change (a changed file reads as it was with git show {tree}:<file>; a new file moves out of the worktree), run this start again, then make the change inside the {station} station',
	unread: '{verb}: the files changed after the last end of {lot} cannot be read: {read}',
} as const
