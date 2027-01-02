/** The words of the document of one turn; each `{name}` of a template is filled. */
export const TURN_PART_TITLES = {
	turn: '1. turn',
	changeRequests: '2. open change requests',
	commits: '3. newest commits of the base branch as last fetched',
	lots: '4. open lots',
	waiting: '5. waiting for the person',
	machine: '6. this machine',
	texts: '7. texts handed over word for word, each ended only by the mark with its own hash',
} as const

/** What a part says when it has nothing to list. */
export const TURN_NONE_LINES = {
	changeRequests: 'no open change request',
	commits: 'no commit',
	lots: 'no open lot',
	queueNotGiven: 'no queue given',
	queueEmpty: 'nothing waits in the queue',
} as const

export const TURN_QUEUE_NOTE = 'What waits now is in "arrived". These are the entries of the queue.'

export const TURN_LINE_TEMPLATES = {
	role: 'role: {role}',
	time: 'time: {time}',
	repository: 'repository: {repository}',
	head: 'head: {head}',
	changeRequest: '- #{number} {title} · branch {branch} into {base} · head {head}',
	checks: 'checks {state}',
	failing: 'failing {names}',
	pending: 'pending {names}',
	commit: '- {subject}',
	lot: '- {name} · {state} · {worktree} · {next}',
	damagedLot: '- {name} · damaged: its records cannot be read',
	workTree: 'work tree {path}',
	next: 'next {command}',
	entry: '- {kind} for {lot} since {since}: {text}',
	readiness: '{word}: {reasons}',
	unread: 'entries of the queue that cannot be read: {count}',
	load: 'load: {load}',
	diskFree: 'free disk: {size}',
	gigabytes: '{amount} GB',
	openingMark: '<<< {part} {name} sha256 {hash}',
	closingMark: '>>> end of {part} sha256 {hash}',
} as const satisfies Record<string, string>

export const TURN_WORDS = {
	draft: 'draft',
	queued: 'queued',
	noWorkTree: 'no work tree',
	noNextCommand: 'no next command',
	theLane: 'the lane',
	unknown: 'unknown',
} as const

/** Between the parts of one fact line, the names of a list and the reasons of a reader. */
export const TURN_SEPARATORS = { facts: ' · ', names: ', ', reasons: '; ' } as const

export const TURN_BYTES_PER_GIGABYTE = 1024 ** 3
