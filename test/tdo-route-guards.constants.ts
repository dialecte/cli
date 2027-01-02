import { TDO_ADD_TEST_GROWN } from './tdo-guard-production.constants.ts'
import { HELPER_SCENARIO_TIMEOUT } from './test-timing.constants.ts'

/** A real station lot worktree, a proof (two runs), a guard refusal and one more run or an accept: three helper bounds. */
export const TDO_GUARDS_LOT_TIMEOUT = 3 * HELPER_SCENARIO_TIMEOUT

/** The signer of the person accept of row 3.1. */
export const TDO_GUARD_PERSON = 'person-a'

export const TDO_GUARD_ACCEPT_REASON = 'the revert is honest'

/** The TDO case's own call edited (a stricter matcher): a new case version, the table grown as in the refusal shape. */
export const TDO_ADD_TEST_CALL_EDITED = TDO_ADD_TEST_GROWN.replace('.toEqual(', '.toStrictEqual(')

/** The folders whose `*.constants.ts` modules the person-route scan lists (relative to the package root). */
export const PERSON_ROUTE_FOLDERS = ['src/lib/tdd', 'src/commands']

/** What a text names to be a route a person signs: a person-signed verb and a literal `--by <` signer. */
export const PERSON_ROUTE_VERBS = ['lot accept', 'lot gone', 'lot voided']
export const PERSON_ROUTE_SIGNER = '--by <'

/**
 * The reviewed set of constants whose text is a person-signed route, sorted (design TDO-1 D3). A new text of this
 * shape fails the case until its reader is read; each path's reader precondition sits beside it.
 */
export const PERSON_ROUTE_PATHS = [
	// the standing notes' person accept: read by the accept reader, which names the green or test-station route for a case holding a red receipt (follow-up Q-2 of the design)
	'ACCEPT_PERSON_ROUTE',
	// "a case with no engine evidence": the person accept the accept reader takes only for a case holding no red receipt
	'ACCEPT_SIGNER_ROUTES.orchestrator',
	// a red left without a green because its change left: a person's `lot gone`, which the retire verb refuses while the case is still listed
	'GREEN_BALANCE_DETAILS.left-change',
	// a red left without a green because its file lost the case: the same `lot gone` precondition
	'GREEN_BALANCE_DETAILS.left-file',
	// the reason text the detail above reads from (change left)
	'GREEN_BALANCE_REASONS.leftChange',
	// the reason text the detail above reads from (file lost the case)
	'GREEN_BALANCE_REASONS.leftFile',
	// the route of a revised case passing on the lot base: its `lot voided` is a person's, which the retire verb takes for a listed case holding a red
	'PERSON_ACCEPT_RED_REFUSALS.passesOnBaseAfterRed',
	// receipts of another package: a person's `lot accept`, which the accept reader takes for a case holding no red in this package
	'PROVEN_ELSEWHERE_ROUTE',
	// the clause of the two texts around it: the same accept, for a case holding no red receipt
	'PROVE_ANEW_STEPS',
	// `lot gone` with no signature: the retire verb refuses it, and a person signs it from the main checkout
	'RETIRE_LINES.noSignature',
	// `lot voided` with no signature: the retire verb refuses it, and a person signs it from the main checkout
	'RETIRE_LINES.voided.noSignature',
	// no case green yet: a person's `lot voided`, which the retire verb takes for a listed case holding a red
	'ROLLBACK_NO_GREEN_ROUTE',
	// the guard refusal route's last clause: a case deleted keeps its red until a person retires it with `lot gone`
	'ROLLBACK_ROUTE.guard',
	// the whole-state refusal ends with the no-green clause: the same `lot voided` precondition
	'ROLLBACK_ROUTE.wholeState',
	// receipts that name no package: a person's `lot voided` for a case holding a red, then the `lot accept` of one holding none
	'UNNAMED_RECEIPTS_LINE',
]
