/** Each reason `planLotPrune` keeps a throwaway or a branch with names its kind: hand-written facts. */
import { GENERIC_NOUNS } from '../host/host.constants.ts'
import { planLotPrune } from './plan-lot-prune.ts'

import { describe, expect, it } from 'vitest'

import type {
	BranchFacts,
	BranchHolders,
	LotFacts,
	RepositoryFacts,
	ThrowawayFacts,
} from './lot-prune-facts.types.ts'

const MAIN = '/ws/repo'
const LOT = '0001-repo-x'
const BRANCH = 'feat/x'
const THROWAWAY = '/ws/.worktrees/0001-repo-x-round-1'
const TIP = 'a'.repeat(40)
const DROPPED = 'b'.repeat(40)

/** No branch held by anything else, no worktree checking out a branch. */
function holdersOf(overrides: Partial<BranchHolders>): BranchHolders {
	return {
		openLots: new Map(),
		stackParents: new Map(),
		damagedStacks: [],
		stashes: new Set(),
		pendingHandovers: new Map(),
		checkedOut: new Map(),
		...overrides,
	}
}

/** The lot's own branch, nothing lost, nothing since its landing. */
function branchOf(overrides: Partial<BranchFacts>): BranchFacts {
	return { branch: BRANCH, tip: TIP, own: true, lost: [], sinceLanding: [], ...overrides }
}

/** The decision of the plan of one committed, landed lot with no worktree, at `<item> <name>`. */
function decisionOf(params: {
	item: string
	lot: Partial<LotFacts>
	holders: Partial<BranchHolders>
	repository: Partial<RepositoryFacts>
}) {
	const plan = planLotPrune({
		repositories: [
			{
				main: MAIN,
				baseBranch: 'main',
				mainBranch: 'main',
				nouns: GENERIC_NOUNS,
				processes: 'known',
				holders: holdersOf(params.holders),
				lots: [
					{
						lot: LOT,
						lotFolder: `/ws/repo/.git/dialecte-lots/${LOT}`,
						state: 'committed',
						simulated: false,
						settled: {
							landed: {
								schema: 1,
								how: 'ancestor',
								tip: TIP,
								base: 'main',
								at: '2026-11-18T10:00:00.000Z',
							},
						},
						worktree: undefined,
						worktreeGone: false,
						throwaways: [],
						branches: [branchOf({})],
						...params.lot,
					},
				],
				...params.repository,
			},
		],
	})
	return plan.repositories[0]?.lots[0]?.items.find(
		(item) => `${item.item} ${item.name}` === params.item,
	)?.decision
}

/** A throwaway recorded and not matched to the lot. */
const NOT_MATCHED: ThrowawayFacts = {
	path: THROWAWAY,
	branch: 'feat/x-round-1',
	handMade: false,
	decision: { notMatched: 'not a registered worktree' },
}

describe('planLotPrune: each keep names its kind', () => {
	it('heldBy, the base branch -> branch', () => {
		expect(
			decisionOf({
				item: `branch ${BRANCH}`,
				lot: {},
				holders: {},
				repository: { baseBranch: BRANCH },
			}),
		).toEqual({ kept: 'the base branch', keepKind: 'branch' })
	})

	it('throwawayDecision, a throwaway not matched -> branch', () => {
		expect(
			decisionOf({
				item: `throwaway ${THROWAWAY}`,
				lot: { throwaways: [NOT_MATCHED] },
				holders: {},
				repository: {},
			}),
		).toEqual({ kept: 'not matched: not a registered worktree', keepKind: 'branch' })
	})

	it('branchDecision, a branch whose commits do not read -> unread', () => {
		const why = 'could not read the commits of feat/x: git rev-list: fatal'

		expect(
			decisionOf({
				item: `branch ${BRANCH}`,
				lot: { branches: [branchOf({ unread: why })] },
				holders: {},
				repository: {},
			}),
		).toEqual({ kept: why, keepKind: 'unread' })
	})

	it('heldByOthers, a pending hand-over on the branch -> handover', () => {
		expect(
			decisionOf({
				item: `branch ${BRANCH}`,
				lot: {},
				holders: { pendingHandovers: new Map([[BRANCH, '2026-11-18-feat-x']]) },
				repository: {},
			}),
		).toEqual({
			kept: 'a hand-over is pending on it: 2026-11-18-feat-x',
			keepKind: 'handover',
		})
	})

	it('keptByWork, commits the deletion would lose -> lostWork', () => {
		expect(
			decisionOf({
				item: `branch ${BRANCH}`,
				lot: { branches: [branchOf({ lost: [{ commit: DROPPED, why: 'dropped' }] })] },
				holders: {},
				repository: {},
			}),
		).toEqual({
			kept: `1 commit(s) its removal would lose: ${DROPPED.slice(0, 12)}`,
			keepKind: 'lostWork',
		})
	})

	it('landingKeep, a lot not landed -> unlanded', () => {
		expect(
			decisionOf({
				item: `branch ${BRANCH}`,
				lot: { settled: { notLanded: 'not landed: its work is not in main' } },
				holders: {},
				repository: {},
			}),
		).toEqual({ kept: 'not landed: its work is not in main', keepKind: 'unlanded' })
	})
})
