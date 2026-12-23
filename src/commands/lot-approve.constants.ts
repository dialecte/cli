/** `dialecte lot approve`: its options and its lines; `{lot}` the lot's name. */

/** The options `lot approve` takes followed by a value, without the dashes. */
export const APPROVE_OPTIONS = ['by', 'reason'] as const

/** The schema of an `approvals.jsonl` line. */
export const APPROVAL_LINE_SCHEMA = 1

/** The states a lot is approved in: still at work. */
export const APPROVABLE_STATES: readonly string[] = ['working', 'ready']

export const LOT_APPROVE_LINES = {
	// a failing test on the lot's tests record (testEvidenceRefusalOf), as land refuses it
	failingTests: '{reason}',
	prefix: 'lot approve: ',
	notApprovable: 'lot approve: {lot} is {state}: only a lot at work is approved',
	noLanding: 'lot approve: {lot} has no {changeRequestNoun} yet: dialecte lot land {lot} opens it',
	landingUnfinished:
		'lot approve: the landing of {lot} stopped before its {changeRequestNoun} was recorded (head {head}): dialecte lot land {lot} again finishes it (it reuses an open one), then approve',
	noQueue:
		'the host queues no {changeRequestNoun} here: it allows no auto-merge and its base branch has no queue; turn one on, then approve again',
	noChangeRequest: 'lot approve: {changeRequestNoun} #{number} of {lot} cannot be found',
	notOpen: '{changeRequestNoun} #{number} is {state}',
	lotNotApprovable: 'the lot is {state}',
	worktreeElsewhere:
		'the worktree is at {head}, the lot landed {landed} (lot land {lot} pushes it)',
	checksElsewhere: 'checks ran on {checked}, not the landed {landed}',
	refused: 'lot approve: {lot} not approved: {reasons}; nothing recorded, nothing queued',
	headElsewhere:
		'{changeRequestNoun} #{number} is at {pushed}, the lot landed {landed} (lot land {lot} pushes it)',
	checksFailing: 'checks failing on the head: {names}',
	checksPending: 'checks pending on the head: {names}',
	checksNone: 'no check on the head yet',
	checksNoCiOk:
		'the {job} check is not among the checks green on the head ({names}): approve needs {job} green on the head',
	blocking: 'findings open: {rows}',
	approved:
		'lot approve: {lot} approved by {by} on {head}, {changeRequestNoun} #{number} queued{via}',
	alreadyApproved:
		'lot approve: {lot} already approved by {by} on {head}, {changeRequestNoun} #{number} queued{via}',
	notQueued:
		'lot approve: {lot} approved by {by} on {head}, {changeRequestNoun} #{number} not queued: {refusal}',
} as const

/** How the queue the host answered follows the queued line: ` (<noun>)`; nothing for a refused read or a stacked lot. */
export const QUEUE_VIA = ' ({noun})'
