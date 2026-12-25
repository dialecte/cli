import { ROLLBACK_NO_GREEN_ROUTE, ROLLBACK_UNCOUNTED_ROUTES } from '../src/lib/tdd/tdd.constants.ts'
import { TDO_ADD_TEST, TDO_ADD_TEST_GROWN } from './tdo-guard-production.constants.ts'
import { HELPER_SCENARIO_TIMEOUT } from './test-timing.constants.ts'

/** Up to five `tdd` runs of a scratch package: twice the helper bound. */
export const TDO_ROUTES_SCENARIO_TIMEOUT = 2 * HELPER_SCENARIO_TIMEOUT

/** The routes followed end to end (up to seven runs, a green and a guard call among them): three times the helper bound. */
export const TDO_ROUTES_FOLLOWED_TIMEOUT = 3 * HELPER_SCENARIO_TIMEOUT

/** A real lot worktree (its start, a station run, a store line) and up to five runs. */
export const TDO_ROUTES_LOT_TIMEOUT = 3 * HELPER_SCENARIO_TIMEOUT

/**
 * The route a guard refusal prints (design TDO-1 D2): what takes a guard out, and that no accept counts for it.
 * `{lot}` the lot's name.
 */
export const TDO_GUARD_ROUTE =
	'if the revert is honest: a case named above stays a guard until its own call changes (a change outside its call keeps it one), and holds a red receipt, so no accept counts for it; in the test station (lot station {lot} start test-writer --step <n>), either edit its call to what production does now (lot revised <case> "<reason>", then tdd red), or put its test file back as its last red froze it, run tdd green <file> at this production, make the change again and run tdd red; a case deleted instead keeps its red until a person retires it (lot gone <case> <reason> --by <person> --lot {lot}, from the main checkout)'

/** The route a whole-state refusal prints: the uncounted red route, then the no-green clause. */
export const TDO_WHOLE_STATE_ROUTE = `if the revert is honest: ${ROLLBACK_UNCOUNTED_ROUTES.red}; ${ROLLBACK_NO_GREEN_ROUTE}`

/** The words of the person accept the old route named. */
export const TDO_ACCEPT_VERB = 'lot accept'

/** A second case of the TDO test file, failing on `add` as implemented: the sibling the proven case is kept beside. */
export const TDO_SIBLING_CASE_LINE =
	"\tit('adds two and two', () => { expect(add(2, 2)).toBe(5) })\n"

export const TDO_KEPT_FLAG = 'test code changed around it'

/** The TDO test file with a sibling case after the proven one. */
export const TDO_ADD_TEST_WITH_SIBLING = TDO_ADD_TEST.replace(
	'\t})\n})\n',
	`\t})\n${TDO_SIBLING_CASE_LINE}})\n`,
)

/** The same file with its table grown (the one `const` line). */
export const TDO_ADD_TEST_WITH_SIBLING_GROWN = TDO_ADD_TEST_GROWN.replace(
	'\t})\n})\n',
	`\t})\n${TDO_SIBLING_CASE_LINE}})\n`,
)
