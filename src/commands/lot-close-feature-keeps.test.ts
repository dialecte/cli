/** The clones `lot close --feature` keeps, each with its kind (the close feature tests). Real git. */
import { existsSync, realpathSync } from 'node:fs'

import { replaceRecord } from '../../test/damaged-lot-workspace.ts'
import { deadPid } from '../../test/dead-pid.ts'
import { landingLotOf } from '../../test/landing-lot.ts'
import { CLOSED_FEATURE, WORKTREE_PRUNE_COMMAND } from '../../test/lot-prune-workspace.constants.ts'
import {
	addCommittedFeatureLot,
	addHandoverFolderOf,
	addRehearsalFolder,
	closedFeatureOf,
	closeFeatureArgumentsOf,
} from '../../test/lot-prune-workspace.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLotClose } from './lot-close.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'
import type { CloseFeatureParams } from '../../test/lot-prune-workspace.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A scratch root of its own, by real path, as `machineScratchRoots` names one outside the workspace. */
function newScratchRoot(): string {
	return realpathSync(temporaryFolder('dialecte-scratch-root-'))
}

/**
 * A workspace whose store holds the bystander lot of `landingLotOf` (of another feature, working) and one lot of the
 * feature, committed through its own hand-over entry, nothing pushed.
 */
function featureWorkspace(): { bystander: LandingLot; lot: LandingLot } {
	const bystander = landingLotOf()
	const lot = addCommittedFeatureLot({
		lot: bystander,
		name: '0002-repo-alpha',
		branch: 'feat/alpha',
		feature: CLOSED_FEATURE,
	})
	return { bystander, lot }
}

/** `lot close --feature <CLOSED_FEATURE>` over the workspace of `lot`, the clones looked for in `scratchRoot`. */
function closeFeature(params: {
	lot: LandingLot
	scratchRoot: string
	readStartTime?: CloseFeatureParams['readStartTime']
}) {
	return runLotClose(
		closeFeatureArgumentsOf({
			lot: params.lot,
			feature: CLOSED_FEATURE,
			scratchRoots: [params.scratchRoot],
			readStartTime: params.readStartTime,
		}),
	)
}

describe(
	'lot close --feature: the feature’s rehearsal clones',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('a committed hand-over entry of another lot’s worktree, its folder outside the store, a dead clone of it → listed with worktree prune’s command, not moved', () => {
			const { bystander, lot } = featureWorkspace()
			const scratchRoot = newScratchRoot()
			const clone = addRehearsalFolder({
				scratchRoot,
				name: 'dialecte-rehearse-other-entry',
				pid: deadPid(),
				handover: addHandoverFolderOf(bystander),
			})

			const run = closedFeatureOf(closeFeature({ lot, scratchRoot }))

			expect({
				cloneLeft: existsSync(clone),
				clones: run.output?.clones.filter((one) => one.clone === clone),
			}).toEqual({
				cloneLeft: true,
				clones: [
					{ clone, kept: expect.stringContaining(WORKTREE_PRUNE_COMMAND), keepKind: 'notTarget' },
				],
			})
		})
	},
)

/** The plan's decision on the rehearsal clone `clone`: its item's decision, or its keep as a clone of no lot. */
function plannedCloneDecisionOf(params: {
	result: CommandResult
	clone: string
}): Record<string, unknown> | undefined {
	const { output } = closedFeatureOf(params.result)
	const item = output?.lots
		.flatMap((lot) => lot.items)
		.find((one) => one.item === 'clone' && one.name === params.clone)
	if (item !== undefined) return item.decision
	const other = output?.clones.find((one) => one.clone === params.clone)
	return other === undefined ? undefined : { kept: other.kept }
}

describe(
	'lot close --feature: a lot damaged after the refusal check',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('the feature’s lot whose identity stops reading once its worktree is closed, a dead clone of it → the clone kept at the plan with the damaged text, exit 1', () => {
			const { lot } = featureWorkspace()
			const scratchRoot = newScratchRoot()
			const clone = addRehearsalFolder({
				scratchRoot,
				name: 'dialecte-rehearse-damaged',
				pid: deadPid(),
				handover: lot.lotFolder,
			})

			const result = runLotClose({
				...closeFeatureArgumentsOf({ lot, feature: CLOSED_FEATURE, scratchRoots: [scratchRoot] }),
				// by state: the identity breaks once the act has moved the lot's worktree, whoever lists the processes
				listProcesses: function breakIdentityOnceClosed() {
					if (!existsSync(lot.worktree))
						replaceRecord({ folder: lot.lotFolder, name: 'identity.json', text: '{' })
					return []
				},
			})

			expect({
				exitCode: result.exitCode,
				cloneLeft: existsSync(clone),
				decision: plannedCloneDecisionOf({ result, clone }),
			}).toEqual({
				exitCode: 1,
				cloneLeft: true,
				decision: { kept: expect.stringContaining(`lot ${lot.name} damaged`), keepKind: 'lot' },
			})
		})
	},
)
