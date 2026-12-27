/**
 * The tests a lot of a CI-first repository runs on the machine, as `lot status`, `lot prime` and the station prompt say
 * it (CF-2 D1); undefined in a repository that lands through a hand-over.
 */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { isTerminalState } from '../store/lot-state.ts'
import { readLandingFlow } from '../store/station-records.ts'
import { planGreenHookParts } from '../tdd/green-hook-parts.ts'
import {
	LOCAL_TEST_SET_CI_WORDS,
	LOCAL_TEST_SET_STEP_SEPARATOR,
	LOCAL_TEST_SET_TEXTS,
} from './local-test-set.constants.ts'

import type { LotStatusJson } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'

/**
 * The local test set of the lot whose worktree is `root`, naming the steps a whole `tdd green` runs first there.
 *
 * @intent tell a CI-first lot which tests run on the machine
 * @internal
 */
export function localTestSetOf(params: { root: string }): string | undefined {
	const { root } = params
	if (readLandingFlow({ root }) !== 'ci-first') return undefined
	const plan = planGreenHookParts({ root, narrowed: false, inLot: true })
	const steps =
		plan.kind === 'parts'
			? plan.parts.hookSteps.map((step) => step.name).join(LOCAL_TEST_SET_STEP_SEPARATOR)
			: ''
	return fillMessage({
		template: LOCAL_TEST_SET_TEXTS[plan.kind],
		values: { steps, ci: LOCAL_TEST_SET_CI_WORDS },
	})
}

/**
 * The local test set a session driving the lot of `status` is told: none for a lot without a worktree (a simulated
 * one has none) or a lot that takes no more work.
 *
 * @intent say the local test set only where a session still runs tests
 * @internal
 */
export function lotLocalTestsOf(params: { status: LotStatusJson }): string | undefined {
	const { worktree, state } = params.status
	if (worktree === null || isTerminalState(state)) return undefined
	return localTestSetOf({ root: worktree })
}
