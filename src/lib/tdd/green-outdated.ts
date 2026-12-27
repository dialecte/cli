/**
 * The refusal of a green over an outdated red (design RDB-1a D4): a case whose last counted proof is a red that a
 * sibling's red run outdated (it froze the case's file or a dependency at a new hash after it, no counted green
 * following) never goes green; it names the freeze and the route to a judgement on the lot base.
 */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { shellWord } from '../shell-quote.ts'
import { caseLabel } from './case-id.ts'
import { RED_OUTDATED, UNNAMED_LOT } from './tdd.constants.ts'

import type { OutdatingFreeze, RunCase } from './tdd.types.ts'

/** Why a green is refused over an outdated red; undefined when no freeze outdated the case's proof. */
export function redOutdatedRefusalOf(params: {
	testCase: RunCase
	/** The freeze that outdated the case's red (`CaseProof.outdatedBy`). */
	outdating: OutdatingFreeze | undefined
	lot: string | undefined
}): string | undefined {
	const { testCase, outdating } = params
	if (outdating === undefined) return undefined
	return fillMessage({
		template: RED_OUTDATED,
		values: {
			at: outdating.at,
			files: outdating.files.join(', '),
			lot: params.lot ?? UNNAMED_LOT,
			case: shellWord(caseLabel(testCase)),
		},
	})
}
