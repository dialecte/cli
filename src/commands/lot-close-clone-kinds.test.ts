/** A rehearsal clone `lot close --feature` keeps names its kind, from the clone decision to the move. */
import { appendFileSync, chmodSync, existsSync, realpathSync, rmSync } from 'node:fs'

import { deadPid } from '../../test/dead-pid.ts'
import { addLandingLot, cardsLogOf, landingLotOf, writeLandedFact } from '../../test/landing-lot.ts'
import { CLOSED_FEATURE, WORKTREE_PRUNE_COMMAND } from '../../test/lot-prune-workspace.constants.ts'
import {
	addRehearsalFolder,
	closedFeatureOf,
	closeFeatureArgumentsOf,
} from '../../test/lot-prune-workspace.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { whyKeepClone } from '../lib/cleanup/clone-decision.ts'
import { runLotClose } from './lot-close.ts'

import { describe, expect, it } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'

/** The read-only log case cannot run as root, which writes any file. */
const RUNS_AS_ROOT = process.getuid?.() === 0

/** A landed lot of the feature beside a bystander lot of another one, and a scratch root of its own. */
function featureLot(): { bystander: LandingLot; lot: LandingLot; scratchRoot: string } {
	const bystander = landingLotOf()
	const lot = addLandingLot({
		lot: bystander,
		name: '0002-repo-alpha',
		branch: 'feat/alpha',
		feature: CLOSED_FEATURE,
	})
	writeLandedFact({ lot, tip: lot.tip })
	return { bystander, lot, scratchRoot: realpathSync(temporaryFolder('dialecte-scratch-root-')) }
}

/**
 * `lot close --feature`, `beforeClones` told at each process listing once the lot's worktree is closed: the first is the
 * clones' plan read, the second their read at the move.
 */
function closeFeature(params: {
	lot: LandingLot
	scratchRoot: string
	beforeClones: (listing: number) => void
}) {
	let listing = 0
	const result = runLotClose({
		...closeFeatureArgumentsOf({
			lot: params.lot,
			feature: CLOSED_FEATURE,
			scratchRoots: [params.scratchRoot],
		}),
		listProcesses: function list() {
			if (!existsSync(params.lot.worktree)) {
				listing += 1
				params.beforeClones(listing)
			}
			return []
		},
	})
	return closedFeatureOf(result).output
}

/** The clone's item among the lots of the output. */
function cloneItemOf(params: { output: ReturnType<typeof closeFeature>; clone: string }) {
	return params.output?.lots
		.flatMap((lot) => lot.items)
		.find((item) => item.item === 'clone' && item.name === params.clone)
}

describe(
	'lot close --feature: a clone kept names its kind',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('whyKeepClone, processes not listed -> tag processesUnknown', () => {
			const { lot, scratchRoot } = featureLot()
			const clone = addRehearsalFolder({
				scratchRoot,
				name: 'dialecte-rehearse-unlisted',
				pid: deadPid(),
				handover: lot.lotFolder,
			})
			const why = 'the processes cannot be listed: lsof failed'

			const keep = whyKeepClone({
				clone,
				owner: undefined,
				kept: undefined,
				processes: why,
				links: [],
			})

			expect(keep).toEqual({ tag: 'processesUnknown', why })
		})

		it('decideClone, a clone of no lot of the feature -> notTarget', () => {
			const { bystander, lot, scratchRoot } = featureLot()
			const clone = addRehearsalFolder({
				scratchRoot,
				name: 'dialecte-rehearse-other',
				pid: deadPid(),
				handover: bystander.lotFolder,
			})

			const output = closeFeature({ lot, scratchRoot, beforeClones: () => undefined })

			expect(output?.clones).toEqual([
				{ clone, kept: expect.stringContaining(WORKTREE_PRUNE_COMMAND), keepKind: 'notTarget' },
			])
		})

		it('decideClone, a running owner whose start time is not held -> inUse', () => {
			const { lot, scratchRoot } = featureLot()
			const clone = addRehearsalFolder({
				scratchRoot,
				name: 'dialecte-rehearse-running',
				pid: process.pid,
				handover: lot.lotFolder,
				startTime: null,
			})

			const output = closeFeature({ lot, scratchRoot, beforeClones: () => undefined })

			expect(cloneItemOf({ output, clone })?.decision).toEqual({
				kept: expect.stringContaining(WORKTREE_PRUNE_COMMAND),
				keepKind: 'inUse',
			})
		})

		it('moveClone, a clone gone since the plan -> gone', () => {
			const { lot, scratchRoot } = featureLot()
			const clone = addRehearsalFolder({
				scratchRoot,
				name: 'dialecte-rehearse-gone',
				pid: deadPid(),
				handover: lot.lotFolder,
			})

			const output = closeFeature({
				lot,
				scratchRoot,
				beforeClones: function removeAtTheMove(listing) {
					if (listing === 2) rmSync(clone, { recursive: true, force: true })
				},
			})

			expect(cloneItemOf({ output, clone })?.outcome).toEqual({
				kept: 'gone since the plan',
				keepKind: 'gone',
			})
		})

		it.skipIf(RUNS_AS_ROOT)('recordRemoving, a removing line it cannot write -> failed', () => {
			const { lot, scratchRoot } = featureLot()
			const clone = addRehearsalFolder({
				scratchRoot,
				name: 'dialecte-rehearse-unwritten',
				pid: deadPid(),
				handover: lot.lotFolder,
			})

			const output = closeFeature({
				lot,
				scratchRoot,
				beforeClones: function lockCardsLog(listing) {
					if (listing !== 1) return
					const log = cardsLogOf(lot)
					appendFileSync(log, '')
					chmodSync(log, 0o444)
				},
			})

			expect(cloneItemOf({ output, clone })?.outcome).toEqual({
				kept: expect.stringContaining('EACCES: permission denied, open '),
				keepKind: 'failed',
			})
		})
	},
)
