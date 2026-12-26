/** The line of a run whose tree moved while it ran: `{verb}` what ran, `{start}` the state it judged, `{now}` the state now. */
export const TREE_MOVED_LINES = {
	moved:
		'the tree moved during the run: {verb} judged {start}, the tree is {now}; nothing was recorded; run it again',
	unreadable:
		'{verb}: the tree could not be read before the write ({reason}); nothing was recorded; run it again',
	unparsable:
		'{verb}: the tree could not be read before the write ({reason}); nothing was recorded; repair the setting it was read from, then run it again',
} as const

/** The outcome a step end carries when the run recorded nothing for a tree that moved (no exit: the command exits 1). */
export const TREE_MOVED_OUTCOME = 'tree moved'

/** Why the tdd part of `tests.json` is not written: the tree moved while the cases were read for it. */
export const TREE_MOVED_NOT_WRITTEN_REASON = 'the tree moved while the cases were read'
