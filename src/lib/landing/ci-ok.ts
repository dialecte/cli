/** The one reader of the suite's evidence: the flow's required job (`ci-ok`) among a head's checks. */
import { REQUIRED_CHECK_JOB } from './flow.constants.ts'

import type { CheckRead } from '../host/host.types.ts'

/**
 * Whether `checks` (the checks of one head: a host's read, or a line of the lot's `ci.jsonl`) hold the required job
 * and it passed: a green check beside it never stands for it.
 *
 * @intent tell, the same way for approve, the landed next line and the change request, whether the suite is green
 * @internal
 */
export function ciOkGreenOf(params: { checks: readonly CheckRead[] }): boolean {
	return params.checks.some(
		(check) => check.name === REQUIRED_CHECK_JOB && check.outcome === 'passed',
	)
}
