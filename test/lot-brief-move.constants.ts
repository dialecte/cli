/** The `lot brief` path-move fixtures (SCE-1): signers, committed files, commit entries, and the move rows. */
import { LOT_FRAGMENT } from './lot-describe.constants.ts'

import type { BriefLot } from '../src/lib/store/brief.types.ts'
import type { AcceptedMoveRow, MoveLotFixture, RefusedMoveRow } from './lot-brief-move.types.ts'

/** A person, the orchestrator and the lot's own session as `--by`. */
export const PERSON = 'person-a'
export const ORCHESTRATOR = 'orchestrator'
export const LOT_SESSION = 'lot-session'

/** The signer and place of the plain move: a person, from the main checkout. */
export const PERSON_FROM_MAIN = { by: PERSON, place: 'main' } as const

export const MOVE_REASON = 'a review file added after the start'

/** The `lot brief` fixed-field refusal after `{field}`: paths and appended lots change after the start. */
export const FIXED_FIELD_TAIL =
	"changed: only the summary, the issue, the reviewer sections, step titles and behaviours, each lot's commit message and paths, and lots appended at the end change after the start, nothing written"

/** A file outside the start scope, which `lot scope --add` adds. */
export const ADDED_PATH = 'docs/review.md'

/** The glob scope entry `lot scope --add` adds in the glob rows. */
export const GLOB_SCOPE = 'src/x/*.constants.ts'

const WIDE_SCOPE = ['src/', 'changes/']
/** A start scope narrower than `src/`, for the glob rows. */
const NARROW_SCOPE = ['src/x.ts', 'changes/']

/** The files the lot's one commit writes besides `src/x.ts` (always committed). */
export const COMMITTED_FRAGMENT: Record<string, string> = { 'changes/x.md': LOT_FRAGMENT }
/** The in-flight lot's commit: `src/y.ts`, which the last entry names, beside the fragment no entry names. */
const IN_FLIGHT_FILES: Record<string, string> = {
	...COMMITTED_FRAGMENT,
	'src/y.ts': 'export const y = 2\n',
}
/** A commit holding a file below a folder entry. */
const FOLDER_FILES: Record<string, string> = {
	...COMMITTED_FRAGMENT,
	'src/a/b.ts': 'export const b = 3\n',
}

const X_ENTRY = { paths: ['src/x.ts', 'changes/x.md'], message: 'feat(x): x answers one' }
export const X_FILE_ENTRY = { paths: ['src/x.ts'], message: X_ENTRY.message }
const Y_ENTRY = { paths: ['src/y.ts'], message: 'feat(y): y answers two' }
const Z_ENTRY = { paths: ['src/z.ts', 'src/w.ts'], message: 'feat(z): z answers three' }
const FOLDER_ENTRY = { paths: ['src/a/'], message: 'feat(a): a answers' }
const C_ENTRY = { paths: ['src/c.ts'], message: 'feat(c): c answers' }
const Y_FRAGMENT_ENTRY = { paths: ['changes/y.md'], message: Y_ENTRY.message }

/** Entry 1 owns both committed files; entries 2 and 3 name uncommitted paths only (entry 3 two of them). */
export const ENTRY_ONE_COMMITTED: BriefLot[] = [X_ENTRY, Y_ENTRY, Z_ENTRY]

/** Entry 1 committed, entries 2 to 4 open: a partial commit of entry 3 leaves entry 4. */
export const FOUR_ENTRIES: BriefLot[] = [
	X_ENTRY,
	Y_ENTRY,
	Z_ENTRY,
	{ paths: ['src/t.ts'], message: 'feat(t): t answers four' },
]

/** The R1 placement: the added path into entry 2. */
export const R1_MOVED: BriefLot[] = [
	X_ENTRY,
	{ ...Y_ENTRY, paths: [...Y_ENTRY.paths, ADDED_PATH] },
	Z_ENTRY,
]

/** A path-only change: the uncommitted `src/z.ts` from entry 3 to entry 2 (neither owns committed work). */
export const PATH_ONLY_MOVED: BriefLot[] = [
	X_ENTRY,
	{ ...Y_ENTRY, paths: ['src/y.ts', 'src/z.ts'] },
	{ ...Z_ENTRY, paths: ['src/w.ts'] },
]

/** Entry 1 committed, the scope widened by a person: the lot most rows move in. */
export const ENTRY_ONE_LOT: MoveLotFixture = {
	files: COMMITTED_FRAGMENT,
	stored: ENTRY_ONE_COMMITTED,
	scope: WIDE_SCOPE,
	added: ADDED_PATH,
}

/** In flight: entry 1 names `src/x.ts`, the last entry committed `src/y.ts`; the committed fragment in no entry. */
export const IN_FLIGHT_LOT: MoveLotFixture = {
	files: IN_FLIGHT_FILES,
	stored: [X_FILE_ENTRY, Y_ENTRY],
	scope: WIDE_SCOPE,
	added: ADDED_PATH,
}

/** In flight, the last entry naming no committed path: `src/y.ts` is not committed. */
export const IN_FLIGHT_OPEN_LOT: MoveLotFixture = { ...IN_FLIGHT_LOT, files: COMMITTED_FRAGMENT }

/** A narrow start scope, the glob added: entry 2 names an uncommitted fragment. */
const GLOB_LOT: MoveLotFixture = {
	files: COMMITTED_FRAGMENT,
	stored: [X_ENTRY, Y_FRAGMENT_ENTRY],
	scope: NARROW_SCOPE,
	added: GLOB_SCOPE,
}

/** Entry 2 is the folder `src/a/`, whose `src/a/b.ts` is committed; entry 3 names an uncommitted file. */
const FOLDER_LOT: MoveLotFixture = {
	files: FOLDER_FILES,
	stored: [X_ENTRY, FOLDER_ENTRY, C_ENTRY],
	scope: WIDE_SCOPE,
	added: ADDED_PATH,
}

export const ACCEPTED_MOVE_ROWS: AcceptedMoveRow[] = [
	{
		title:
			'R1: a path added to the scope, placed into entry 2 by a person, nothing committed there',
		...ENTRY_ONE_LOT,
		moved: R1_MOVED,
		by: PERSON,
		place: 'main',
		lines: [`placed ${ADDED_PATH}: entry 2`],
	},
	{
		title: 'R3: the same placement signed by the orchestrator',
		...ENTRY_ONE_LOT,
		moved: R1_MOVED,
		by: ORCHESTRATOR,
		place: 'main',
		lines: [`placed ${ADDED_PATH}: entry 2`],
	},
	{
		title: 'R4: a file the added glob scope matches, placed into entry 2',
		...GLOB_LOT,
		moved: [X_ENTRY, { ...Y_FRAGMENT_ENTRY, paths: ['changes/y.md', 'src/x/a.constants.ts'] }],
		by: PERSON,
		place: 'main',
		lines: ['placed src/x/a.constants.ts: entry 2'],
	},
	{
		title: 'R7: entry 1 committed, a new path placed into entry 3',
		...ENTRY_ONE_LOT,
		moved: [X_ENTRY, Y_ENTRY, { ...Z_ENTRY, paths: [...Z_ENTRY.paths, 'src/v.ts'] }],
		by: PERSON,
		place: 'main',
		lines: ['placed src/v.ts: entry 3'],
	},
	{
		title:
			'R8: in flight, the committed fragment in no entry placed into the last entry, which owns committed work',
		...IN_FLIGHT_LOT,
		moved: [X_FILE_ENTRY, { ...Y_ENTRY, paths: ['src/y.ts', 'changes/x.md'] }],
		by: PERSON,
		place: 'main',
		lines: ['placed changes/x.md: entry 2'],
	},
	{
		title: 'R10: a path-only change, an uncommitted path moved from entry 3 to entry 2',
		...ENTRY_ONE_LOT,
		moved: PATH_ONLY_MOVED,
		by: PERSON,
		place: 'main',
		lines: ['moved src/z.ts: entry 3 → entry 2'],
	},
]

export const REFUSED_MOVE_ROWS: RefusedMoveRow[] = [
	{
		title:
			'R2: the R1 placement signed by lot-session from its worktree -> refused naming the signer',
		...ENTRY_ONE_LOT,
		moved: R1_MOVED,
		by: LOT_SESSION,
		place: 'own-worktree',
		words: [LOT_SESSION],
	},
	{
		title:
			"R17: the R1 placement signed by a person from another lot's worktree -> refused by the main-checkout check",
		...ENTRY_ONE_LOT,
		moved: R1_MOVED,
		by: 'person-x',
		place: 'other-worktree',
		words: ['main checkout'],
	},
	{
		title:
			'R4: a file under the glob scope folder the glob does not match -> refused naming the path',
		...GLOB_LOT,
		moved: [X_ENTRY, { ...Y_FRAGMENT_ENTRY, paths: ['changes/y.md', 'src/x/a.ts'] }],
		by: PERSON,
		place: 'main',
		words: ['src/x/a.ts'],
	},
	{
		title:
			'R5: a committed path moved from entry 1 to entry 2 -> refused by (1) naming it committed',
		...ENTRY_ONE_LOT,
		moved: [X_FILE_ENTRY, { ...Y_ENTRY, paths: ['src/y.ts', 'changes/x.md'] }, Z_ENTRY],
		by: PERSON,
		place: 'main',
		words: ['changes/x.md', 'committed'],
	},
	{
		title:
			'R6: a new uncommitted path placed into entry 1, which owns committed work -> refused by (2) naming entry 1',
		...ENTRY_ONE_LOT,
		moved: [{ ...X_ENTRY, paths: [...X_ENTRY.paths, 'src/v.ts'] }, Y_ENTRY, Z_ENTRY],
		by: PERSON,
		place: 'main',
		words: ['entry 1'],
	},
	{
		title:
			'R6: an uncommitted path moved from entry 3 into entry 1, which owns committed work -> refused by (2) naming entry 1',
		...ENTRY_ONE_LOT,
		moved: [
			{ ...X_ENTRY, paths: [...X_ENTRY.paths, 'src/w.ts'] },
			Y_ENTRY,
			{ ...Z_ENTRY, paths: ['src/z.ts'] },
		],
		by: PERSON,
		place: 'main',
		words: ['entry 1'],
	},
	{
		title:
			'R6: an uncommitted path moved out of entry 1, which owns committed work, into entry 2, which owns none -> refused by (2) naming entry 1',
		...ENTRY_ONE_LOT,
		stored: [{ ...X_ENTRY, paths: [...X_ENTRY.paths, 'src/v.ts'] }, Y_ENTRY, Z_ENTRY],
		moved: [X_ENTRY, { ...Y_ENTRY, paths: ['src/y.ts', 'src/v.ts'] }, Z_ENTRY],
		by: PERSON,
		place: 'main',
		words: ['entry 1'],
	},
	{
		title:
			'R8: in flight, the committed fragment in no entry placed into entry 1, not the last -> refused by (1) naming it',
		...IN_FLIGHT_LOT,
		moved: [{ ...X_FILE_ENTRY, paths: ['src/x.ts', 'changes/x.md'] }, Y_ENTRY],
		by: PERSON,
		place: 'main',
		words: ['changes/x.md', 'committed'],
	},
	{
		title: 'R11: a move that empties entry 3 -> refused by the entry shape check, naming lots[2]',
		...ENTRY_ONE_LOT,
		moved: [
			X_ENTRY,
			{ ...Y_ENTRY, paths: ['src/y.ts', 'src/z.ts', 'src/w.ts'] },
			{ ...Z_ENTRY, paths: [] },
		],
		by: PERSON,
		place: 'main',
		words: ['lots[2]'],
	},
	{
		title:
			'R14: a folder entry swapped with entry 3 after a file below it was committed -> refused by (1) naming that file',
		...FOLDER_LOT,
		moved: [
			X_ENTRY,
			{ ...FOLDER_ENTRY, paths: C_ENTRY.paths },
			{ ...C_ENTRY, paths: FOLDER_ENTRY.paths },
		],
		by: PERSON,
		place: 'main',
		words: ['src/a/b.ts', 'committed'],
	},
	{
		title:
			'R18: in flight, the committed fragment and an uncommitted path both placed into the last entry, naming no committed path -> refused by (2) naming entry 2',
		...IN_FLIGHT_OPEN_LOT,
		moved: [X_FILE_ENTRY, { ...Y_ENTRY, paths: ['src/y.ts', 'changes/x.md', 'src/u.ts'] }],
		by: PERSON,
		place: 'main',
		words: ['entry 2'],
	},
]
