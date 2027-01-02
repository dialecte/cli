import { LOT_BRIEF_JUDGE_REFUSALS } from './lot-brief-judge.constants.ts'

/**
 * `dialecte lot brief`: its lines; `{lot}` the lot, `{field}` a brief field, `{path}` a lot path, `{entry}`, `{from}`,
 * `{to}` and `{owner}` commit entries counted from 1, `{message}` a commit entry's message.
 */
export const LOT_BRIEF_LINES = {
	rewritten: 'lot brief: {lot} rewritten ({fields}) by {by}',
	unchanged: 'lot brief: {lot} already holds this brief: nothing written',
	fixedField:
		"lot brief: {field} changed: only the summary, the issue, the reviewer sections, step titles and behaviours, each lot's commit message and paths, and lots appended at the end change after the start, nothing written",
	moved: 'moved {path}: entry {from} → entry {to}',
	placed: 'placed {path}: entry {to}',
	removed:
		'removed {path} from entry {from} (unplaced: every commit is refused while it differs from the lot base)',
	appended: 'appended entry {entry}: {message}',
	moveSigner:
		'lot brief: {lot}: a path move is signed by a person or the orchestrator, not {by} (a lot session or a station): nothing written',
	movePlace:
		'lot brief: {lot}: a path move runs from the main checkout {main} of the lot repository: nothing written',
	noMainCheckout:
		'lot brief: {lot}: no main checkout of the lot repository is found, so no path move is judged; git worktree list in the lot repository names it, then lot brief {lot} again from there: nothing written',
	moveScopeUnread: `lot brief: ${LOT_BRIEF_JUDGE_REFUSALS.scopeUnread}: nothing written`,
	moveOutsideScope: `lot brief: ${LOT_BRIEF_JUDGE_REFUSALS.outsideScope}: nothing written`,
	committedUnread: `lot brief: ${LOT_BRIEF_JUDGE_REFUSALS.committedUnread}: nothing written`,
	noWorktree: 'the lot names no worktree',
	missingWorktree: 'its worktree {path} is missing',
	headBase:
		'its lot base resolves to HEAD (no base branch is found or configured), which land refuses too',
	inFlightUnplaced: `lot brief: ${LOT_BRIEF_JUDGE_REFUSALS.inFlightUnplaced}: nothing written`,
	movedCommitted: `lot brief: ${LOT_BRIEF_JUDGE_REFUSALS.movedCommitted}: nothing written`,
	movedOwned: `lot brief: ${LOT_BRIEF_JUDGE_REFUSALS.movedOwned}: nothing written`,
	entry: 'entry {entry}',
	noEntry: 'no entry',
	refused: 'lot brief: {detail}: nothing written',
	unread: 'lot brief: {path} does not read as JSON: nothing written',
	unreadable: 'lot brief: {path} cannot be read: nothing written',
	transitionUnwritten: 'lot brief: its transition cannot be written: {reason}: nothing written',
	simulated: 'lot brief: {lot} is simulated: it plays its scenario, nothing written',
	damaged: 'lot brief: {lot} is damaged: dialecte lot status {lot} says how',
	notWorking:
		'lot brief: {lot} is {state}: only a working or ready lot takes a new brief, nothing written',
} as const

/** The value options of `lot brief`. */
export const LOT_BRIEF_VALUE_OPTIONS: readonly string[] = ['from', 'by', 'reason']

/** The top-level brief fields `lot brief` may change: public text. */
export const PUBLIC_TEXT_FIELDS: readonly string[] = ['summary', 'issue', 'sections']

/**
 * The brief's lists whose items `lot brief` may change, and those fields of each item: public text, and a lot's paths,
 * which a signed move changes (SCE-1); a list's length (but the appends of `APPENDABLE_LISTS`) and every other field
 * of an item stay as started.
 */
export const PUBLIC_LIST_FIELDS: Readonly<Record<string, readonly string[]>> = {
	steps: ['title', 'behaviours'],
	lots: ['message', 'paths'],
}

/** The public lists a signed move may append items to (SCE-1 D1): never shorter, the old items kept in place. */
export const APPENDABLE_LISTS: readonly string[] = ['lots']
