/** The throwaways `lot close --feature` keeps on a damaged or unread HEAD reflog, each with its kind (the unread loss tests). Real git. */
import { readFileSync, realpathSync, writeFileSync } from 'node:fs'

import { failGitReadsOf } from '../../test/failing-git.ts'
import { LANDING_NOW } from '../../test/landing-lot.constants.ts'
import { landingLotOf } from '../../test/landing-lot.ts'
import { headOf, landingHostOf } from '../../test/landing-repository.ts'
import { CLOSED_FEATURE } from '../../test/lot-prune-workspace.constants.ts'
import {
	addCommittedFeatureLot,
	closedFeatureOf,
	closeFeatureArgumentsOf,
	recordedRoundOf,
} from '../../test/lot-prune-workspace.ts'
import { git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { createRecordingSpawner } from '../../test/worktree-pool.ts'
import { actLotPrune } from '../lib/cleanup/act-lot-prune.ts'
import { readLotPruneFacts } from '../lib/cleanup/lot-prune-facts.ts'
import { planLotPrune } from '../lib/cleanup/plan-lot-prune.ts'
import { readLotItems } from '../lib/store/lot-items.ts'
import { runLotClose } from './lot-close.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'
import type { RecordedRound } from '../../test/lot-prune-workspace.types.ts'
import type { RemovalBy } from '../lib/events/cards-log.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A throwaway's HEAD reflog to break: how, and the line kept with, the throwaway proved at `at`. */
type ThrowawayBreak = {
	apply: () => void
	lineOf: (params: { at: string; again: string }) => string
}

type ThrowawayBreakRow = {
	title: string
	breakOf: (params: { lot: LandingLot; throwaway: string; visited: string }) => ThrowawayBreak
}

const THROWAWAY_BREAKS: ThrowawayBreakRow[] = [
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
				apply: () => {
					const lines = readFileSync(file, 'utf8').split('\n')
					const cut = lines.map((line) =>
						line.slice(41, 81) === visited ? line.slice(0, 50) : line,
					)
					writeFileSync(file, cut.join('\n'))
				},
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

/** `actLotPrune` by `by` over the lot's plan, `damage` made once its throwaway moved: its outcome and its place. */
function actedThrowaway(params: {
	lot: LandingLot
	round: RecordedRound
	by: RemovalBy
	damage: () => void
}) {
	const moved: string[] = []
	const reads = { now: LANDING_NOW, listProcesses: () => [], scratchRoots: [] }
	const main = realpathSync(params.lot.workspace.repository)
	const facts = readLotPruneFacts({
		...reads,
		lotFolders: [params.lot.lotFolder],
		host: landingHostOf({}).host,
		runFrom: main,
		by: params.by,
	})
	const outcomes = actLotPrune({
		...reads,
		plan: planLotPrune(facts),
		facts,
		by: params.by,
		runFrom: main,
		spawner: createRecordingSpawner().spawner,
		readLotItems,
		afterThrowawayMove: (trashed) => {
			moved.push(trashed)
			params.damage()
		},
	})
	return {
		outcome: outcomes.get(`${params.lot.name} throwaway ${params.round.path}`),
		trashed: moved[0],
	}
}

/** A committed lot of the closed feature with a recorded round throwaway that visited its lot's commit. */
function featureThrowaway(): { lot: LandingLot; round: RecordedRound; visited: string } {
	const lot = addCommittedFeatureLot({
		lot: landingLotOf(),
		name: '0002-repo-alpha',
		branch: 'feat/alpha',
		feature: CLOSED_FEATURE,
	})
	const round = recordedRoundOf({
		lot,
		round: 1,
		changed: { 'src/round.ts': 'export const round = 1\n' },
	})
	return { lot, round, visited: visitedInThrowaway({ lot, round }) }
}

describe(
	'lot close --feature: a throwaway with a damaged or unread HEAD reflog',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(THROWAWAY_BREAKS)(
			'$title -> the throwaway kept, routed to lot close --feature',
			({ breakOf }) => {
				const { lot, round, visited } = featureThrowaway()
				const broken = breakOf({ lot, throwaway: round.path, visited })
				broken.apply()

				const run = closedFeatureOf(
					runLotClose(closeFeatureArgumentsOf({ lot, feature: CLOSED_FEATURE, scratchRoots: [] })),
				)

				expect(
					run.output?.lots
						.flatMap((one) => one.items)
						.filter((item) => item.item === 'throwaway')
						.map((item) => item.decision),
				).toEqual([
					{
						kept: broken.lineOf({
							at: round.path,
							again: `dialecte lot close --feature ${CLOSED_FEATURE}`,
						}),
						keepKind: 'unread',
					},
				])
			},
		)

		it.each(THROWAWAY_BREAKS)(
			'$title once moved -> left in the trash, routed to lot close --feature',
			({ breakOf }) => {
				const { lot, round, visited } = featureThrowaway()
				const broken = breakOf({ lot, throwaway: round.path, visited })

				const { outcome, trashed } = actedThrowaway({
					lot,
					round,
					by: 'lot-close',
					damage: broken.apply,
				})

				const line = broken.lineOf({
					at: trashed,
					again: `dialecte lot close --feature ${CLOSED_FEATURE}`,
				})
				expect(outcome).toEqual({
					kept: `${line}: left in the trash, still registered: ${trashed}`,
					keepKind: 'leftInTrash',
				})
			},
		)
	},
)
