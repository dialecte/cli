/** `lot land`: the landing record and the lines it prints; `{…}` placeholders filled. */

/** The landing record in the lot's store folder: the change request it lands through. */
export const LANDING_FILE = 'landing.json'
export const LANDING_SCHEMA = 1

/** The line of git's push output that says why a ref was rejected. */
export const PUSH_REJECTED_PATTERN = /!\s*\[(rejected|remote rejected)\].*$/m

export const LANDING_LINES = {
	updated: '{changeRequestNoun} #{number} updated from the lot records',
	unrendered: 'lot land: {reason}',
	// under the scope refusal of a lot on an open parent: a path named may be the parent's own
	parentMeasured:
		"  measured from origin/{parentBranch}: a path of {parent}'s own means {parent} has work not pushed: land {parent} again first, never add it to this lot's scope",
	noBase: 'lot land: origin holds no branch {base} to land on: nothing pushed',
	symbolicRef:
		"lot land: refs/remotes/origin/{branch} is a symbolic ref, not a copy of origin's branch: remove it (git symbolic-ref --delete refs/remotes/origin/{branch}), then land again, nothing pushed",
	notOnBranch:
		'lot land: {worktree} is not on {branch} (HEAD is {head}): switch to it first, nothing pushed',
	fetchFailed:
		"lot land: {reason}: nothing pushed (the lot is rebased only onto the host's base branch)",
	// git refused the rebase before it started (a hook): nothing moved
	rebaseFailed: 'lot land: rebasing onto origin/{base} failed: {reason}: nothing pushed',
	conflict:
		"lot land: rebasing onto origin/{base} conflicts in {files}: the rebase is undone; run git rebase origin/{base} yourself, resolve in the lot's own commits, run dialecte tdd green, then land again; never merge origin into the lot",
	baseConflictLinear:
		"lot land: the lot conflicts with origin/{base} in {conflicts}: run git rebase origin/{base} yourself, resolve in the lot's own commits, run dialecte tdd green, then land again; never merge origin into the lot: nothing pushed",
	baseConflictMerged:
		"lot land: the lot conflicts with origin/{base} in {conflicts}: merge origin/{base} into the lot again and resolve; the review checks the merge's own delta: nothing pushed",
	forecastUnknown:
		'lot land: the forecast against origin/{base} cannot run: {reason}: nothing pushed',
	pairHeld: '! {lot}: {hold}',
	rebased: 'rebased onto origin/{base} {commit}',
	rebaseNotUndone:
		'lot land: rebasing onto origin/{base} conflicts in {files} and git rebase --abort failed ({reason}): the worktree is mid-rebase, run git rebase --abort there by hand; nothing pushed',
	// a lot that holds a merge takes origin's base by merging it, never by a rebase that drops the merge (LMS-1)
	merged: 'merged {label} {commit} (the lot holds a merge: kept merge-shaped)',
	mergeConflict:
		'lot land: merging {label} into the lot conflicts in {files}: the merge is undone; merge {label} into the lot and resolve, then land again',
	mergeNotUndone:
		'lot land: merging {label} into the lot stopped and git merge --abort failed ({reason}): the worktree is mid-merge, run git merge --abort there by hand; nothing pushed',
	mergeFailed: 'lot land: merging {label} into the lot failed: {reason}: nothing pushed',
	shapeUnread:
		"lot land: the lot's shape against {upstream} cannot be read: {reason}: nothing pushed",
	// the commit holds refused a commit a move wrote: every move of this landing undone to the entry head
	moveUndone: 'the moves lot land made are undone; nothing pushed',
	// the reset that undoes the moves failed: never a silent moveUndone (LMS-1)
	moveNotUndone:
		'lot land: the moves lot land made could not be undone (git reset --keep {entry} failed: {reason}): reset the worktree to {entry} by hand; nothing pushed',
	// a commit made on the branch while the landing ran: never reset, never pushed unjudged (LND-1)
	headMoved:
		'lot land: a commit landed on {branch} while the landing ran ({expected} → {head}): nothing moved, nothing pushed; the commit stays, dialecte lot land again judges it',
	headMovedAfter:
		'lot land: a commit landed on {branch} while the landing ran ({expected} → {head}): nothing pushed; the commit stays on the branch, and so does any move this landing already made; dialecte lot land again judges it',
	pushed: 'pushed {branch} {commit}',
	pushRefused: 'lot land: the push of {branch} was refused: {reason}',
	pushedOutside:
		'lot land: {branch} exists on origin, pushed outside lot land: nothing overwritten; delete it there or land the lot on another branch',
	registryRefused: 'lot land: {reason}: nothing pushed',
	// a failing test on record, or a tests record that does not read (FIX-land-refuses-failing-test D5)
	failingTests: 'lot land: {reason}: nothing pushed',
	closeWhenMerged: 'once merged: dialecte lot close {entry} (or lot land {lot} again)',
	// a lot kept on purpose: its close would keep every item, landing again records the merge (KEEP 3.8)
	closeWhenMergedKept: 'once merged: dialecte lot land {lot} again (it records the merge; {kept})',
	opened: '{changeRequestNoun} #{number} opened: {url}',
	existing: '{changeRequestNoun} #{number}: {url}',
	draft:
		'a draft: CI runs on every push; dialecte lot approve {lot} --by <who> queues it once its checks pass',
	drafted:
		'{changeRequestNoun} #{number} back to a draft, out of the queue: an approval is for one head',
	hostRefused: 'lot land: {reason}',
	openRefusedAfterPush:
		'lot land: {reason}; the branch is pushed at {head} and its {changeRequestNoun} may be open: dialecte lot land {lot} again finishes the landing (it reuses an open one)',
	openedUnrecorded:
		'lot land: {changeRequestNoun} #{number} opened, its lines not recorded: {reason}; fix it, then dialecte lot land {lot} again',
	bodyRefused:
		'lot land: pushed {head}; the {changeRequestNoun} body is not updated: {reason}; fix it, then dialecte lot land {lot} again',
	committed: 'the lot is committed, nothing pushed: {landed}',
	workSince: 'the lot holds {work}: they land in a new lot',
	closeLanded: 'close it: dialecte lot close {lot}',
	closeLandedKept: '{kept}; to release it: {next}',
} as const

/** How the landing lines name origin's branch `{branch}` (its base, or the lot's own branch). */
export const ORIGIN_LABEL = 'origin/{branch}'

/** The exit of a landing whose worktree a failed undo leaves mid-move: a person's step before any retry. */
export const NOT_UNDONE_EXIT_CODE = 2

/** What git says when a lease that expected no branch finds one on origin: it was pushed outside `lot land`. */
export const PUSHED_OUTSIDE_PATTERN = /stale info|already exists|fetch first/
