/**
 * `lot prune` keeps a review throwaway whose HEAD reflog is damaged or unread, with the route of the verb that asks and
 * the kind of the keep.
 */
import { readFileSync, realpathSync, writeFileSync } from 'node:fs'

import { failGitReadsOf } from '../../test/failing-git.ts'
import { LANDING_NOW } from '../../test/landing-lot.constants.ts'
import { landingLotOf, writeLandedFact } from '../../test/landing-lot.ts'
import { headOf, landingHostOf, mergeOnOrigin } from '../../test/landing-repository.ts'
import { CLOSED_FEATURE } from '../../test/lot-prune-workspace.constants.ts'
import {
	addCommittedFeatureLot,
	lotPruneArgumentsOf,
	prunedItemsOf,
	recordedRoundOf,
} from '../../test/lot-prune-workspace.ts'
import { git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { createRecordingSpawner } from '../../test/worktree-pool.ts'
import { actLotPrune } from '../lib/cleanup/act-lot-prune.ts'
import { readLotPruneFacts } from '../lib/cleanup/lot-prune-facts.ts'
import { planLotPrune } from '../lib/cleanup/plan-lot-prune.ts'
import { proveThrowaway } from '../lib/cleanup/throwaway-proof.ts'
import { readLotItems } from '../lib/store/lot-items.ts'
import { runLotPrune } from './lot-prune.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'
import type { RecordedRound } from '../../test/lot-prune-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The reflog line whose new id is `newId`, cut at 50 characters. */
function cutReflogLine(params: { file: string; newId: string }): void {
	const lines = readFileSync(params.file, 'utf8').split('\n')
	const cut = lines.map((line) => (line.slice(41, 81) === params.newId ? line.slice(0, 50) : line))
	writeFileSync(params.file, cut.join('\n'))
}

/** A throwaway's HEAD reflog to break: how, and the line kept with, the throwaway proved at `at`. */
type ThrowawayBreak = {
	apply: () => void
	lineOf: (params: { at: string; again: string }) => string
}

type BreakParams = { lot: LandingLot; throwaway: string; visited: string }

const THROWAWAY_BREAKS: { title: string; breakOf: (params: BreakParams) => ThrowawayBreak }[] = [
	{
		title: 'a line of its HEAD reflog cut',
		breakOf: ({ lot, throwaway, visited }) => {
			// the file is in the repository's git folder: a move of the throwaway leaves it where it is
			const file = git({
				root: throwaway,
				args: ['rev-parse', '--path-format=absolute', '--git-path', 'logs/HEAD'],
			}).trim()
			const main = realpathSync(lot.workspace.repository)
			return {
				apply: () => cutReflogLine({ file, newId: visited }),
				lineOf: ({ at }) =>
					`could not read the reflog of HEAD: 1 entr(ies) git did not list in ${file}; git reads it as valid, so a run again refuses again; to delete it anyway: cd ${main} && git worktree remove --force ${at}`,
			}
		},
	},
	{
		title: 'the read of its HEAD reflog refused',
		breakOf: () => ({
			apply: () => failGitReadsOf({ pattern: 'rev-parse --git-path logs/HEAD' }),
			lineOf: ({ at, again }) =>
				`could not read the reflog of HEAD: git rev-parse --git-path logs/HEAD in ${at}; once git reads it again: ${again}`,
		}),
	},
]

/**
 * The throwaway's HEAD moved to the commit its lot branch holds and back to its own branch, its files untouched: two
 * reflog lines and nothing only it holds. The commit visited.
 */
function visitedInThrowaway(params: { lot: LandingLot; round: RecordedRound }): string {
	const held = headOf(params.lot.worktree)
	const root = params.round.path
	git({ root, args: ['update-ref', '-m', 'visit', '--no-deref', 'HEAD', held] })
	git({ root, args: ['symbolic-ref', '-m', 'back', 'HEAD', `refs/heads/${params.round.branch}`] })
	return held
}

/** `actLotPrune` by `lot-prune` over the lot's plan, `damage` made once its throwaway moved: outcome and place. */
function actedThrowaway(params: { lot: LandingLot; round: RecordedRound; damage: () => void }) {
	const moved: string[] = []
	const reads = { now: LANDING_NOW, listProcesses: () => [], scratchRoots: [] }
	const main = realpathSync(params.lot.workspace.repository)
	const facts = readLotPruneFacts({
		...reads,
		lotFolders: [params.lot.lotFolder],
		host: landingHostOf({}).host,
		runFrom: main,
		by: 'lot-prune',
	})
	const outcomes = actLotPrune({
		...reads,
		plan: planLotPrune(facts),
		facts,
		by: 'lot-prune',
		runFrom: main,
		spawner: createRecordingSpawner().spawner,
		readLotItems,
		afterThrowawayMove: (trashed) => {
			moved.push(trashed)
			params.damage()
		},
	})
	const key = `${params.lot.name} throwaway ${params.round.path}`
	return { outcome: outcomes.get(key), trashed: moved[0] }
}

function throwawayOf(lot: LandingLot): { round: RecordedRound; visited: string } {
	const changed = { 'src/round.ts': 'export const round = 1\n' }
	const round = recordedRoundOf({ lot, round: 1, changed })
	return { round, visited: visitedInThrowaway({ lot, round }) }
}

function landedThrowaway(): { lot: LandingLot; round: RecordedRound; visited: string } {
	const lot = landingLotOf()
	const throwaway = throwawayOf(lot)
	mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
	writeLandedFact({ lot, tip: headOf(lot.worktree) })
	return { lot, ...throwaway }
}

describe(
	'lot prune --yes: a throwaway with a damaged or unread HEAD reflog',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(THROWAWAY_BREAKS)(
			'$title -> the throwaway kept, routed to lot prune',
			({ breakOf }) => {
				const { lot, round, visited } = landedThrowaway()
				const broken = breakOf({ lot, throwaway: round.path, visited })
				broken.apply()

				const result = runLotPrune(lotPruneArgumentsOf({ lot, argv: [lot.name, '--yes'] }))

				const again = `dialecte lot prune ${lot.name}`
				const kept = broken.lineOf({ at: round.path, again })
				const item = prunedItemsOf({ result, lot: lot.name })[`throwaway ${round.path}`]
				expect(item).toEqual({
					decision: { kept, keepKind: 'unread' },
					outcome: { kept, keepKind: 'unread' },
				})
			},
		)

		it.each(THROWAWAY_BREAKS)(
			'$title once moved -> left in the trash, routed to lot prune',
			({ breakOf }) => {
				const { lot, round, visited } = landedThrowaway()
				const broken = breakOf({ lot, throwaway: round.path, visited })

				const { outcome, trashed } = actedThrowaway({ lot, round, damage: broken.apply })

				const line = broken.lineOf({ at: trashed, again: `dialecte lot prune ${lot.name}` })
				const kept = `${line}: left in the trash, still registered: ${trashed}`
				expect(outcome).toEqual({ kept, keepKind: 'leftInTrash' })
			},
		)
	},
)

describe('proveThrowaway: the verb that asks', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(THROWAWAY_BREAKS)(
		'$title -> the same throwaway kept with the route of the verb given',
		({ breakOf }) => {
			const lot = addCommittedFeatureLot({
				lot: landingLotOf(),
				name: '0002-repo-alpha',
				branch: 'feat/alpha',
				feature: CLOSED_FEATURE,
			})
			const { round, visited } = throwawayOf(lot)
			const broken = breakOf({ lot, throwaway: round.path, visited })
			broken.apply()
			const asked = {
				main: realpathSync(lot.workspace.repository),
				throwaway: round.path,
				branch: round.branch,
				lotFolder: lot.lotFolder,
				round: 1,
				holders: [`refs/heads/${lot.branch}`, 'refs/heads/main'],
				landedTips: [],
			}

			expect([
				proveThrowaway({ ...asked, by: 'lot-prune' }),
				proveThrowaway({ ...asked, by: 'lot-close' }),
			]).toEqual(
				[`dialecte lot prune ${lot.name}`, `dialecte lot close --feature ${CLOSED_FEATURE}`].map(
					(again) => ({
						goes: false,
						keepKind: 'unread',
						kept: broken.lineOf({ at: round.path, again }),
					}),
				),
			)
		},
	)
})
