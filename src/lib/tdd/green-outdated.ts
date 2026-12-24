/**
 * The refusal of a green over an outdated red (design RDB-1a D4): a case whose last counted proof is a red that a
 * sibling's red run outdated (it froze the case's file or a dependency at a new hash after it, no counted green
 * following) never goes green; it names the freeze and the route to a judgement on the lot base.
 */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { shellWord } from '../shell-quote.ts'
import { caseLabel } from './case-id.ts'
import { outdatingFreezeOf } from './case-status.ts'
import { RED_OUTDATED, UNNAMED_LOT } from './tdd.constants.ts'

import type { RunCase, TddContext, TddReceipt } from './tdd.types.ts'

/** Why a green is refused over an outdated red; undefined when the proof is no red or no freeze outdated it. */
export function redOutdatedRefusalOf(params: {
	root: string
	testCase: RunCase
	ledger: TddContext['ledger']
	/** The case's counted receipts, oldest first. */
	counted: readonly TddReceipt[]
	/** The last counted proof of the case. */
	proof: TddReceipt
	/** The test code its file depends on. */
	dependencies: readonly string[]
	lot: string | undefined
}): string | undefined {
	const { testCase, proof } = params
	if (proof.kind !== 'red') return undefined
	const outdating = outdatingFreezeOf({
		root: params.root,
		entries: params.ledger.entries,
		counted: params.counted,
		proof,
		file: testCase.file,
		dependencies: params.dependencies,
	})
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
