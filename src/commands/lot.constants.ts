import type { LotCaseList } from '../lib/tdd/tdd.types.ts'

/** `lot accept|revised|gone --remove <entry>`: the option that drops an entry of the list instead of writing one. */
export const LOT_REMOVE_OPTION = '--remove'

/** The keys naming an entry in each list `--remove` drops from, in the order it takes them: a case, a file, a move's from and to. */
export const LOT_REMOVE_KEYS = {
	accept: ['case'],
	revised: ['case'],
	gone: ['file'],
	moved: ['from', 'to'],
} as const

/** `lot moved` given a case and a file: both name cases or both name files; `{from}`, `{to}` quoted. */
export const LOT_MOVED_MIXED =
	'lot: moved takes two cases (<file>::<name>) or a file and a file or glob, not {from} and {to}'

/** `lot moved` given a glob as the file the cases moved from; `{from}` quoted. */
export const LOT_MOVED_GLOB_FROM =
	'lot: moved takes the file the cases moved from, not a glob: {from}'

/** How many closest entries a `--remove` of an entry its list does not hold names. */
export const LOT_REMOVE_CLOSEST_LIMIT = 3

/** What `--remove` answers; `{path}` the lot file, `{list}` its list, `{entry}` the entry as given. */
export const LOT_REMOVE_LINES = {
	removed: 'lot: {path} written: removed {list} {entry}{reason}',
	reason: ' ({reason})',
	absent: 'lot: {list} holds no {entry}{closest}; nothing written',
	closest: ' (closest: {entries})',
} as const

/** `lot accept <case> <reason> --by <who> --lot <lot>`: the options of a person's accept (design LEH-SKW A1 row 4). */
export const LOT_ACCEPT_SIGNATURE_OPTIONS = { by: '--by', lot: '--lot' } as const

/** The lot verb a person-signature refusal of an accept names (`lot accept --by ...`). */
export const LOT_ACCEPT_VERB = 'accept'

/**
 * Where `lot accept --by` sends a signer that is no person: `{who}` the signer as written, `{case}` and `{reason}`
 * shell-quoted, `{worktree}` the lot's worktree (its repository for a lot with none), `{main}` the main checkout,
 * `{lot}` the lot's name. A lot session accepts without `--by`, `here` when it already is in the lot's own worktree.
 */
export const ACCEPT_SIGNER_ROUTES = {
	sessionHere:
		'lot accept --by {who}: a lot session accepts without --by, here: npx --no-install dialecte lot accept {case} {reason}',
	session:
		"lot accept --by {who}: a lot session accepts without --by, in the lot's worktree: cd {worktree} && npx --no-install dialecte lot accept {case} {reason}",
	sessionRepository:
		"lot accept --by {who}: a lot session accepts without --by, in the lot's repository: cd {worktree} && npx --no-install dialecte lot accept {case} {reason}",
	orchestrator:
		'lot accept --by {who}: a case with no engine evidence is accepted by a person, from the main checkout: cd {main} && npx --no-install dialecte lot accept {case} {reason} --by <person> --lot {lot}',
} as const

/**
 * `lot accept --by` on a case with a red receipt (RA): a person accept never counts for it, so it is refused before
 * anything is written, naming the case's route. `{who}` the signer as written; `{case}`, `{file}`, `{root}` (the lot
 * worktree's package root) and `{lot}` shell-quoted; `{at}` the last red's time, `{provenAt}` the last proof's after it.
 * `proven` names no route; every other route names the test file, and none puts production back.
 */
export const PERSON_ACCEPT_RED_REFUSALS = {
	proven:
		'lot accept --by {who}: {case} is proven at this version (red {at}, proven {provenAt}): a person accept adds nothing and never counts for a case with a red receipt',
	redHere:
		"lot accept --by {who}: {case} has a red receipt of {at} at this version, and a person accept never counts for a case with a red receipt: its green proves it, in the lot's worktree after the production change: cd {root} && npx --no-install dialecte tdd green {file}",
	passesOnBaseAfterRed:
		"lot accept --by {who}: {case} has a red receipt of {at} at another version and passes on the lot base as it is now, and a person accept never counts for a case with a red receipt: in the lot's worktree, put the test file back as its red froze it, then after the production change cd {root} && npx --no-install dialecte tdd green {file}; or, in a test-writer station, edit the test so it fails on the unchanged production (lot revised), then cd {root} && npx --no-install dialecte tdd red {file}; or, when the case is a guard by nature, a person voids its red from the main checkout: lot voided {case} <reason> --by <person> --lot {lot}",
	editedSince:
		"lot accept --by {who}: {case} has a red receipt of {at} at another version, and a person accept never counts for a case with a red receipt: in the lot's worktree, put the test file back as its red froze it, then after the production change cd {root} && npx --no-install dialecte tdd green {file}; or, in a test-writer station (cd {root} && npx --no-install dialecte lot station {lot} start test-writer --step <n>, ended as it prints), npx --no-install dialecte lot revised {case} <reason>, then npx --no-install dialecte tdd red {file}",
} as const

/**
 * The refusals of `lot revised` (design LEH-SKW A2, CF-1 D3): `{lot}` the lot's name, `{running}` its running station
 * (or `none`), `{path}` the lot's worktree; `{waits}` the station to end first (or empty), `{answers}` the answer lines
 * of the open questions, `{start}` the start before `lot revised` (or empty), `{from}` the `--from` of a fresh start
 * (or empty), `{state}` the state of a lot no station starts on.
 */
export const LOT_REVISED_REFUSALS = {
	station:
		'lot revised: the running station of {lot} is {running}; tests are revised by the test station: lot station {lot} start test-writer --step <n>, then lot revised',
	reopen:
		'lot revised: {lot} is ready; tests are revised by the test station, whose start reopens it: {waits}lot station {lot} start test-writer --step <n> --reopen "<why>", then lot revised',
	answer:
		'lot revised: {lot} holds an open question: once {answers} (run from the main checkout) is recorded, {start}lot revised',
	fresh:
		'lot revised: {lot} is ready and holds no landed change request, so no station reopens it: lot stop {lot} --reason "<why>", then lot start <brief.json>{from} with another branch in the brief',
	closed: 'lot revised: {lot} is {state}: no station starts on it, so its tests are not revised',
	worktree: "lot revised changes a lot's tests: run it in the lot's worktree {path}",
	noLot: "lot revised changes a lot's tests: run it in a lot worktree",
} as const

/** `{start}` of the `answer` refusal, by how the lot takes its test-writer station once answered: `{waits}`, `{lot}`. */
export const LOT_REVISED_ANSWERED_STARTS = {
	start: '{waits}lot station {lot} start test-writer --step <n>, then ',
	reopen: '{waits}lot station {lot} start test-writer --step <n> --reopen "<why>", then ',
} as const

/** `{from}` of the `fresh` refusal of a lot whose worktree holds a tdd ledger: `{lot}`. */
export const LOT_REVISED_FROM = ' --from {lot}'

/** The running station a `lot revised` refusal names when none runs. */
export const NO_RUNNING_STATION = 'none'

/** `lot accept` could not list the cases of the lot's worktree: `{failure}` why. */
export const LOT_ACCEPT_LISTING_FAILURE = 'lot accept: {failure}'

/** `lot accept` run outside a lot's own worktree, where no case of the lot can be read: `{case}` the case as written, one shell word. */
export const ACCEPT_OUTSIDE_LOT_WORKTREE =
	"{case}: lot accept reads the lot's cases in its own worktree; run it there"

/** A case-form `lot moved` could not list the cases of the lot's worktree: `{failure}` why. */
export const LOT_MOVED_LISTING_FAILURE = 'lot moved: {failure}'

/** A case-form `lot moved` that closes a loop through the declared moves: `{from}`, `{to}` quoted as written; `{hopFrom}`, `{hopTo}` the declared hop to drop, quoted. */
export const LOT_MOVED_LOOP =
	'lot: moved {from} to {to} closes a loop through the moves already declared; drop one hop first: lot moved --remove {hopFrom} {hopTo}'

/** A case-form `lot revised` could not list the cases of the lot's worktree: `{failure}` why. */
export const LOT_REVISED_LISTING_FAILURE = 'lot revised: {failure}'

/** The verbs that read the cases in process (design LEH-SKW A1): only the async `runLotCommand` runs them. */
export const LOT_CASE_LIST_VERBS: readonly LotCaseList[] = ['accept', 'revised']

/** The sync `runLot`'s answer to a verb only `runLotCommand` runs: `{verb}` the verb. */
export const LOT_NOT_RUN_BY_RUN_LOT =
	'lot {verb}: it reads the cases in process; run it through runLotCommand, the async entry of dialecte lot'

/** What a verb answers once it wrote the lot file; `{path}` the lot file. */
export const LOT_WRITTEN_LINE = 'lot: {path} written'

/** Why a lot file holds no declaration; `{path}` the file, `{reason}` the parser's, `{found}` what it holds. */
export const LOT_DECLARATION_LINES = {
	notJson: 'lot: {path} is not JSON ({reason}); fix or remove it first',
	noObject: 'lot: {path} holds no object ({found}); fix or remove it first',
} as const
