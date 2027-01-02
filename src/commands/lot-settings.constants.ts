/** The verb the signer and forbidden-word refusals name, after `lot`. */
export const SETTINGS_VERB = 'settings'

/** The verb as the station lock's busy line names it. */
export const SETTINGS_LOCK_VERB = 'lot settings'

/** The options `lot settings` reads followed by a value, and its flags, without the dashes. */
export const SETTINGS_VALUE_OPTIONS: readonly string[] = ['by', 'reason']
export const SETTINGS_FLAGS: readonly string[] = ['json', 'repin']

/** What a lot closed to it no longer takes. */
export const SETTINGS_TAKES = 're-pin'

/** The version of the answer of `lot settings --json`. */
export const SETTINGS_ANSWER_SCHEMA = 1

/** The policy of a record written with no policy file, as the text form prints it. */
export const SETTINGS_NO_POLICY = 'none'

/** The lines of `lot settings`: its refusals, then what it prints. */
export const SETTINGS_LINES = {
	usage:
		'lot settings: expected <id> [--json], or <id> --repin --by <who> --reason <text>, each of one line',
	read: 'lot settings: {problem}',
	simulated: 'lot settings: {lot} is simulated: it has no pin: nothing written',
	noWorktree: 'lot settings: {lot} has no worktree to read its settings from: nothing written',
	refused: 'lot settings: the settings are refused, nothing written: {problem}',
	unreadable: 'lot settings: nothing written: {problem}',
	tooLong: 'lot settings: --reason makes a record line over {limit} bytes: nothing written',
	writeFailed: 'lot settings: {lot}: the re-pin could not be written: {message}',
	repinned:
		'lot settings: {lot} re-pinned by {by}: the next station start judges the policy as it is now',
	title: 'lot settings: {lot}',
	repository: 'repository {at} {op}{run} code={code} profiles={profiles} policy={policy}{signed}',
	run: ' run={run}',
	signed: ' by={by} reason={reason}',
	personal: 'personal {at} {op}{run} {change}',
	changed: 'changed',
	same: 'same',
	unreadablePersonal: 'personal: {count} line(s) that do not read',
} as const
