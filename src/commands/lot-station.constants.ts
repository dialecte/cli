import {
	ORDERED_FIELD,
	RUNNER_FIELD,
	UNCHECKED_FIELD,
} from '../lib/events/station-event.constants.ts'

import type { LotStateName } from '../lib/store/store.types.ts'

/** The lot states a station start is refused on; an end is accepted in every state (a late notice still counts). */
export const STATION_START_REFUSED_STATES: readonly LotStateName[] = [
	'committed',
	'canceled',
	'failed',
]

/**
 * The fields a retry or an `--event` repeat does not compare: the envelope the cli makes, the cli-made `run`,
 * `started` of a legacy end recorded alone, the state hash the cli reads at an end (D29), the change and tests fingerprints, the judged key, the ledger count and tail it reads there (FRZ-W), and the `ordered` mark the cli
 * writes on a start the walk's order accepted (NXT-1 D2), the `runner` attestation the runner's call gives, and the `unchecked` reason of a check that could not be made. Every other field is host-given.
 */
export const NOT_HOST_GIVEN_FIELDS: readonly string[] = [
	'judgedKey',
	'schema',
	'id',
	'at',
	'pid',
	'cli',
	'worktreeCli',
	'simulated',
	'lot',
	'by',
	'run',
	'started',
	'stateHash',
	'stateTree',
	'change',
	'tests',
	'ledgerEntries',
	'ledgerTail',
	ORDERED_FIELD,
	RUNNER_FIELD,
	UNCHECKED_FIELD,
]

/** The verb word of `lot station`, as the verb place table names it. */
export const STATION_VERB_WORD = 'station'

/** The form word of `lot station <id> skip <station>` (NXT-1 D2). */
export const SKIP_FORM = 'skip'

/** The skill file inside a synced skill folder. */
export const SKILL_FILE_NAME = 'SKILL.md'

/** The refusals of `lot station`; `{verb}` the verb of the command, then the names each line gives. */
export const STATION_REFUSALS = {
	faults: '{verb}: refused',
	skills:
		'{verb} start: the skills in {worktree} are not in sync with this cli: {faults}; nothing started; run cd {folder} && {syncs}, then start again',
	overLimit: '{verb}: refused: {message}',
	eventAlready: '{verb}: --event {event} is the event {id} already, with other fields',
	closedLot: '{verb}: the lot {lot} is {state}: no station starts on it',
	runUnknown: '{verb}: --run {run} names no start of the lot {lot}',
	runOtherStation: '{verb}: --run {run} is the start {id} of station {station}',
	endAlready: '{verb}: the run {run} has the end {id} already, with other fields',
} as const

/** One sync of the skills refusal's command; several are joined by `&&`. */
export const STATION_SKILLS_SYNC =
	'node {cli} skills sync --agent {targets} --no-agents-file{options}'

const REPIN_ROUTE = 'a person runs dialecte lot settings {lot} --repin --by <who> --reason <text>'

/** Why the settings pin refuses a station start; `{problem}` the text of the settings reader. */
export const STATION_SETTINGS_REFUSALS = {
	refused: '{verb} start: the settings are refused, nothing started: {problem}',
	unreadable: '{verb} start: nothing started: {problem}',
	noPin: `{verb} start: {problem}, nothing started; ${REPIN_ROUTE}`,
	policyChanged: `{verb} start: the policy changed since the lot {lot} was pinned, nothing started; ${REPIN_ROUTE}`,
} as const

/** The status and write-error lines of `lot station`. */
export const STATION_LINES = {
	writeFailed: '{verb}: the event could not be written in {file}: {message}',
	already: '{verb}: {lot} {station} {phase}: already recorded, run {run}',
	started: '{verb}: {lot} {station} started, run {run}',
	ended: '{verb}: {lot} {station} ended, run {run}',
} as const

/** The lines of what a review read: the refusal of a review whose content moved, and the `!` lines of an end written without its fingerprints. */
export const STATION_CONTENT_LINES = {
	moved:
		'{verb}: the {station} station of {lot} cannot end: the change it reviewed moved since its start (run {run}, tree {tree}):',
	movedFile: '  {file}',
	movedRoute:
		'route: put each file back as it was at the start (`git show {tree}:./<file>`; a new file moves out) and end this station again, or end it with --verdict failed and review again',
	movedUnheld:
		'{verb}: the {station} station of {lot} cannot end: the change it reviewed moved since its start (run {run}, tree {tree}); git no longer holds that tree, so no file is named',
	movedUnheldRoute:
		'route: put the change back as it was at the start and end this station again, or end it with --verdict failed and review again',
	unread:
		'! {verb}: not checked: the content this end hands over: {reason}; this end is written without its change and tests fingerprints',
	noStartContent:
		'! {verb}: not checked: whether the change moved during this review: its start (run {run}) recorded no change; this review covers nothing, review again',
} as const
