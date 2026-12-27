/** How many entries of the previous session `previous` keeps (the last ones). */
export const PREVIOUS_LIMIT = 40

/** The words of `lot prime`'s text form; `{...}` are filled by `fillMessage`. */
export const PRIME_TEXTS = {
	head: '{lot}: {state} since {since} · effort {effort} · {design}',
	designNone: 'design none',
	worktree: 'worktree {worktree} · branch {branch} · base {ref} {commit}',
	none: 'none',
	station: 'station {what}',
	attempt: ' · attempt {attempt}',
	handoff: 'hand-off from {station} ({at}): {summary}',
	handoffLeft: '  left: {text}',
	handoffLeftAt: ' (at {at})',
	handoffOlder: '  older: {stations} ended since without a hand-off',
	handoffStationSeparator: ', ',
	handoffNewer: '  {line}',
	handoffUnreadable: '! hand-off not read: {why}',
	next: 'next: {next}',
	also: 'also: {also}',
	alsoSeparator: ' | ',
	questions: 'questions: {count} open',
	question: '  {id} ({audience}): {text}',
	findings: 'findings: {count} open',
	finding: '  {id} round {round} {severity} {at}: {text}',
	findingState: ' ({state})',
	stateOpen: 'open',
	scope: 'scope: {count} entries',
	scopeEntry: '  {entry}',
	previous: 'since {from}:',
	previousStart: "the lot's start",
	previousEntry: '  {at} {text}',
	earlier: '… {count} earlier',
	partial:
		'! previous attempt left a partial worktree: changed since {by} handed it over at {at} (handed over {recorded}, now {current}; {uncommitted} uncommitted path(s))',
	unreadable: '! worktree {why}: its state is not known',
	read: 'read: {parts}',
	readSeparator: ' · ',
	thenLine: 'then: {command}',
	hashLength: 12,
	dash: '-',
	partialByCheck: 'check',
	partialUnrecorded: '! worktree: {uncommitted} uncommitted path(s) and no station handed it over',
	readBrief: 'brief {path}',
	readPlan: 'plan {path}',
	readDesign: 'design {path}',
	entryStep: ' step {step}',
	entryRound: ' round {round}',
	entryVerdict: ' {verdict}',
	entryExit: ' exit {exit}',
	entryScope: 'scope {op} {paths}',
	entryPathSeparator: ', ',
	entryKeep: 'keep {op}: {reason}',
	entryRenew: 'renew due ({reason})',
	entryAnswer: 'answer {question}: {answer}',
	entryQuestion: 'question {id} ({audience}): {text}',
} as const

/** The stations whose ends the independent fixer's attempt is counted against. */
export const ATTEMPT_STATIONS = {
	independentReviewer: 'independent-reviewer',
	fixer: 'fixer',
} as const

/** The event kind that opens a driving session; the previous session is what lies between two of them. */
export const SESSION_STARTED_KIND = 'lot.session-started'
