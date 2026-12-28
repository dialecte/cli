import { RUN_BUDGET } from '../run-budget.constants.ts'

import type { RunBounds, RunnableStation } from './station-run.types.ts'

/** The stations the runner runs: a walk station that also has an envelope row of the same name. */
export const RUNNABLE_STATIONS = [
	'test-writer',
	'test-reviewer',
	'implementer',
	'reviewer',
	'fixer',
	'independent-reviewer',
] as const

/**
 * The refusals of the runner, each a line template (`{name}` filled), each exit 2. Those of a run are said before
 * anything is recorded, except a relay folder that fails at the listen; the others answer the client verbs.
 */
export const STATION_RUN_REFUSALS = {
	'no-station-to-run': 'the lot {lot} has no station to run now: next: {next}',
	'station-running': 'a station of the lot {lot} runs already: {following}',
	'station-without-envelope':
		'the station {station} has no envelope (tier, access) to run it on an agent',
	'station-without-definition':
		"the running cli's stations page {path} has no section {station}: reinstall the cli",
	'no-worktree': 'the lot {lot} has no worktree to run a station in',
	'hooks-folder-unreadable': 'the hooks folder of the worktree {worktree} could not be read: {why}',
	'fingerprint-unreadable':
		'what git and npm load in the worktree {worktree} could not be read: {why}',
	'tier-unresolved':
		'the profile {profile} cannot resolve the tier {tier} to a model it offers (the personal key models may name it)',
	'settings-refused': '{line}',
	'prime-unreadable': 'lot prime gave no reading of {lot}: {lines}',
	'agent-not-installed':
		'{command} is not on PATH: install the pinned adapter {id} {version} yourself; the cli never installs it',
	'agent-refused': '{line}',
	'agent-sign-in-needed':
		'the agent asks for its own sign-in ({methods}): sign in through the agent itself, then run again',
	'session-not-opened': 'the agent did not open the session: {line}',
	'station-start-refused': 'the station start was refused: {lines}',
	'relay-not-on-this-platform':
		'no relay on {platform} yet: a run needs one to answer its permissions',
	'relay-folder-unsafe': "the relay folder {path} is not a folder of this user's alone: {why}",
	'relay-address-too-long':
		'the relay address {path} is longer than {limit} bytes: set XDG_STATE_HOME to a shorter absolute folder',
	'relay-socket-gone': 'the relay socket of session {session} is gone: {path}',
	'relay-not-listening': 'no relay listens at the socket of session {session}: {path}{code}',
	'relay-no-hello':
		"the relay at {path} sent no hello within {ms} ms: it is not a live run's relay",
	'session-not-live': 'session {session} is not live: dialecte runner list',
	'relay-lost': 'the relay of session {session} closed before {what}',
	'relay-no-ack': 'the relay of session {session} gave no answer within {ms} ms',
	'interrupted-before-start':
		'the run was interrupted before its start was recorded: nothing recorded',
	'judgement-kind-unknown': 'there is no judgement kind {kind}: the kinds are {kinds}',
	'judgement-kind-broken': 'the judgement kind {kind} cannot be read: {faults}',
	'judgement-file-refused': 'the file {file} cannot be judged: {why}',
	'judgement-no-work-tree': '{cwd} is in no git work tree: a judgement reads the code of one',
	'answer-from-agent': 'a runner agent cannot drive a runner session: this command runs inside one',
	'print-not-installed': '{command} is not on PATH: the print form cannot run either',
	'print-version-too-old':
		'{command} is version {version}: the print form needs {minimum} or later, which can keep the file tools inside the worktree: a person has to update it',
	'print-version-unreadable':
		'{command} --version gave no version: the print form cannot tell whether its file tools can be bounded',
	'print-cannot-judge':
		'the station {station} judges, and the print form has no session to attest its verdict: run it on the agent',
	'profile-cannot-carry': '{line}',
} as const

/** The words no station runs, denied at its session. */
export const STATION_DENIED_COMMANDS: readonly string[] = [
	'git add',
	'git commit',
	'git push',
	'git merge',
	'git stash',
	'git reset',
	'git restore',
	'git checkout --',
	'rm',
]

/** The verdict words each station ends its last message with; `required` says whether a missing one fails the run. */
export const VERDICTS_BY_STATION: Readonly<
	Record<RunnableStation, { words: readonly string[]; required: boolean }>
> = {
	'test-writer': { words: [], required: false },
	'test-reviewer': { words: ['approve', 'back'], required: true },
	implementer: { words: ['back'], required: false },
	reviewer: { words: ['approve', 'fix-then-repass'], required: true },
	fixer: { words: ['fixed', 'disagreed'], required: true },
	'independent-reviewer': { words: ['approve', 'fix-then-repass'], required: true },
}

/** The `--exit` code and `--verdict` word of each way a station run ends; `verdict` left out for a good end. */
export const RUN_EXIT_CODES = {
	ended: { exit: 0 },
	'no-verdict': { exit: 3, verdict: 'failed' },
	limit: { exit: 4, verdict: 'limit' },
	'rate-limited': { exit: 5, verdict: 'limit' },
	refusal: { exit: 6, verdict: 'failed' },
	'sign-in-needed': { exit: 7, verdict: 'failed' },
	'agent-error': { exit: 8, verdict: 'failed' },
	'mode-escaped': { exit: 9, verdict: 'failed' },
	cancelled: { exit: 10, verdict: 'failed' },
	stalled: { exit: 11, verdict: 'failed' },
	stopped: { exit: 12, verdict: 'failed' },
	'protocol-error': { exit: 13, verdict: 'failed' },
	exited: { exit: 14, verdict: 'failed' },
	'print-failed': { exit: 15, verdict: 'failed' },
	'relay-failed': { exit: 16, verdict: 'failed' },
	'outside-verdict': { exit: 17, verdict: 'failed' },
	'unasked-call': { exit: 18, verdict: 'failed' },
} as const

/** The silence a turn may keep before it is cancelled (15 minutes), and the budget of a run. */
export const RUN_BOUNDS: RunBounds = { stallMs: 900_000, budget: RUN_BUDGET }

/** What a run says of an end the lot refused when no report carries it: the run thrown out, or interrupted. */
export const END_REFUSED_LINE = 'runner: the end of run {run} was refused: {lines}'
