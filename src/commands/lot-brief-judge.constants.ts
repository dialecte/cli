/**
 * The refusals of a judged brief, bare: without the verb and the tail each writer adds. `{lot}` the lot, `{path}` a
 * lot path, `{entry}`, `{owner}` and `{to}` commit entries.
 */
export const LOT_BRIEF_JUDGE_REFUSALS = {
	outsideScope:
		'{path} lies outside the scope of {lot}: lot scope {lot} --add {path} --by <person or orchestrator> --reason <why>, then lot brief again',
	scopeUnread:
		'{lot}: its scope-changes.jsonl holds {count} line(s) that do not read, so no move is judged; dialecte lot status {lot} says how',
	committedUnread: '{lot}: its committed paths cannot be read, so no move is judged: {reason}',
	inFlightUnplaced:
		'{path} is committed in no entry: place it into entry {entry}, the last existing one, before an entry is appended',
	movedCommitted:
		'{path} is committed under entry {owner}: a committed path keeps its entry, it cannot go to {to}',
	movedOwned:
		'entry {entry} owns committed work: {path}, not committed, cannot move into or out of it; place it into an open entry or append one',
} as const
