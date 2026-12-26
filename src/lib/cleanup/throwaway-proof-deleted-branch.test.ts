import { squashLandedLotOf } from '../../../test/branch-deletion.ts'
/**
 * A recorded throwaway of a squash-landed lot whose branch was deleted, read as `lot prune` reads it: the tip the
 * deletion's `removing` line recorded holds the lot's own versions, once it is on main. The landed fact names the tip
 * before the lot's last fix, and main has since edited another line of the fixed file, so only the deleted tip holds
 * the throwaway's version of it.
 */
import { LANDING_NOW } from '../../../test/landing-lot.constants.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readLotPruneFacts } from './lot-prune-facts.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../../test/landing-lot.types.ts'
import type { LotFacts, ThrowawayFacts } from './lot-prune-facts.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The one lot's facts, read with no host and no process. */
function factsOf(lot: LandingLot): LotFacts {
	const facts = readLotPruneFacts({
		lotFolders: [lot.lotFolder],
		host: undefined,
		now: LANDING_NOW,
		runFrom: lot.workspace.repository,
		by: 'lot-prune',
		listProcesses: function none() {
			return []
		},
		scratchRoots: [],
	})
	const [repository] = facts.repositories
	if ('missing' in repository) throw new Error(`no repository at ${repository.missing}`)
	return repository.lots[0]
}

function proofDecisionOf(facts: LotFacts): ThrowawayFacts['decision'][] {
	return facts.throwaways.map(function decisionOf(throwaway) {
		return throwaway.decision
	})
}

describe(
	'the facts of a squash-landed lot and its throwaway',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('`proofOf`, the branch deleted, its recorded tip on main → the tip is a holder, the throwaway goes', () => {
			const { lot } = squashLandedLotOf({
				landsFix: true,
				deletesBranch: true,
				recordedTip: 'deleted',
			})

			expect(proofDecisionOf(factsOf(lot))).toEqual([{ goes: true }])
		})

		it('`proofOf`, the branch deleted, its recorded tip not on main → no holder, the throwaway kept', () => {
			const { lot, sharedFile } = squashLandedLotOf({
				landsFix: false,
				deletesBranch: true,
				recordedTip: 'deleted',
			})

			expect(proofDecisionOf(factsOf(lot))).toEqual([
				{
					goes: false,
					keepKind: 'files',
					kept: `round-1 differs: 1 path(s), first: ${sharedFile}`,
				},
			])
		})

		it('`proofOf`, the branch deleted, its recorded tip a gone object → recorded, no holder, the throwaway kept', () => {
			const { lot, recorded, sharedFile } = squashLandedLotOf({
				landsFix: true,
				deletesBranch: true,
				recordedTip: 'gone',
			})

			const facts = factsOf(lot)

			expect({ tip: facts.deletedBranchTip, proofs: proofDecisionOf(facts) }).toEqual({
				tip: recorded,
				proofs: [
					{
						goes: false,
						keepKind: 'files',
						kept: `round-1 differs: 1 path(s), first: ${sharedFile}`,
					},
				],
			})
		})

		it('`lotFactsOf`, a lot whose branch a prune deleted → its facts carry the recorded tip', () => {
			const { lot, fixTip } = squashLandedLotOf({
				landsFix: true,
				deletesBranch: true,
				recordedTip: 'deleted',
			})

			expect(factsOf(lot).deletedBranchTip).toBe(fixTip)
		})

		it('`LotFacts` of a lot whose branch was never deleted → no recorded tip, its throwaway goes by the branch', () => {
			const { lot } = squashLandedLotOf({
				landsFix: true,
				deletesBranch: false,
				recordedTip: 'deleted',
			})

			const facts = factsOf(lot)

			expect({ tip: facts.deletedBranchTip, proofs: proofDecisionOf(facts) }).toEqual({
				tip: undefined,
				proofs: [{ goes: true }],
			})
		})
	},
)
