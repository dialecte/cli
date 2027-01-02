import type { OrchestrateVerb, OrchestrateVerbArguments } from './orchestrate.types.ts'

/** The verbs of `orchestrate`, in the order their usage lines are printed. */
export const ORCHESTRATE_STATUS_VERB = 'status'
export const ORCHESTRATE_PERSON_LINES_VERB = 'person-lines'
export const ORCHESTRATE_GATHER_VERB = 'gather'
export const ORCHESTRATE_TURN_INPUT_VERB = 'turn-input'
export const ORCHESTRATE_INIT_VERB = 'init'
export const ORCHESTRATE_LANE_VERB = 'lane'
export const ORCHESTRATE_TAKEOVER_VERB = 'takeover'
export const ORCHESTRATE_CURRENT_VERB = 'current'
export const ORCHESTRATE_VERBS = [
	ORCHESTRATE_STATUS_VERB,
	ORCHESTRATE_PERSON_LINES_VERB,
	ORCHESTRATE_GATHER_VERB,
	ORCHESTRATE_TURN_INPUT_VERB,
	ORCHESTRATE_INIT_VERB,
	ORCHESTRATE_LANE_VERB,
	ORCHESTRATE_TAKEOVER_VERB,
	ORCHESTRATE_CURRENT_VERB,
] as const

/** The value options and the flags each verb accepts; any other option is a usage error. */
export const ORCHESTRATE_VERB_ARGUMENTS: Record<OrchestrateVerb, OrchestrateVerbArguments> = {
	status: { valueOptions: ['workspace'], flags: ['json'] },
	'person-lines': { valueOptions: ['queue'], flags: ['json'] },
	gather: { valueOptions: ['repository'], flags: ['json'] },
	'turn-input': {
		valueOptions: ['role', 'rules', 'arrived', 'queue', 'repository'],
		flags: [],
		repeatable: ['notes'],
	},
	init: { valueOptions: ['workspace'], flags: ['json'], repeatable: ['repo'] },
	lane: { valueOptions: ['workspace'], flags: ['json'], repeatable: ['repo'], words: 1 },
	takeover: { valueOptions: ['session', 'lane', 'workspace'], flags: ['json'] },
	current: { valueOptions: ['lane', 'workspace'], flags: ['json'] },
}

/** The usage errors of `orchestrate`; `{verb}` is filled. */
export const ORCHESTRATE_USAGE_REASONS = {
	noVerb:
		'a verb is required: status, person-lines, gather, turn-input, init, lane, takeover or current',
	unknownVerb: 'unknown verb {verb}',
	queueRequired: '--queue is required',
	laneNameRequired: 'a lane name is required',
	repoRequired: '--repo is required',
	roleRequired: '--role is required',
	rulesRequired: '--rules is required',
	arrivedRequired: '--arrived is required',
	sessionRequired: '--session is required',
	notADirectory: '{path} is not a directory',
	needsValue: '--{option} needs a value',
	cannotInfer: 'cannot infer the workspace from {cwd}: name it with --workspace <path>',
} as const

/** The length a head commit is printed at. */
export const SHORT_HEAD_LENGTH = 7

/** The words of `gather`'s lines; `{changeRequestNouns}`, `{names}` and `{state}` are filled. */
export const ORCHESTRATE_GATHER_TEXTS = {
	noneOpen: 'no open {changeRequestNouns}',
	draft: 'draft',
	queued: 'queued',
	separator: ' · ',
	failing: 'checks failing: {names}',
	pending: 'checks pending: {names}',
	checks: 'checks {state}',
} as const

/** The words of the lane verbs' refusals and lines. */
export const ORCHESTRATE_LANES_TEXTS = {
	notACheckout: '--repo {value}: {path} is in no repository checkout inside the workspace {root}',
	noRepository: 'no repository checkout in {root}: name them with --repo <path>',
	exists: 'orchestrator state already exists for {key}; init writes only a missing one',
	locked: 'the orchestrator state is being written by process {pid}; run it again',
	writeFailed: 'cannot write the orchestrator state: {message}',
	workspace: 'workspace {root}',
	lane: '{name}: {session}; repos {repos}',
	session: 'session {id} since {since}',
	noSession: 'no session',
	noState:
		'no orchestrator state for {key}: run dialecte orchestrate init, or name the workspace with --workspace <path>',
	unknownLane: 'unknown lane {lane}; lanes: {lanes}',
	noLane:
		'no lane holds {repository}: name one with --lane <name>, or add it with dialecte orchestrate lane <name> --repo <path>',
	nameOneLane: 'name one lane with --lane <name>: {lanes}',
} as const
