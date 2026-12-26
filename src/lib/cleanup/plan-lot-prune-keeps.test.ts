/**
 * `planLotPrune` keeps, each with its kind: hand-written facts, one case at a time, the cases of the plan tests whose
 * expected or fixture keep names a kind.
 */
import { GENERIC_NOUNS } from '../host/host.constants.ts'
import { planLotPrune } from './plan-lot-prune.ts'

import { describe, expect, it } from 'vitest'

import type { LandedFact } from '../landing/landed-record.types.ts'
import type { SettledLot } from '../landing/lot-landing.types.ts'
import type { KeepKind } from './keep.types.ts'
import type {
	BranchFacts,
	BranchHolders,
	LotFacts,
	LotPruneFacts,
	RepositoryFacts,
} from './lot-prune-facts.types.ts'
import type { ItemDecision, LotPlan, LotPrunePlan } from './plan-lot-prune.types.ts'

const MAIN = '/ws/repo'
const LOT = '0001-repo-x'
const WORKTREE = '/ws/.worktrees/0001-repo-x'
const BRANCH = 'feat/x'
/** An open lot holding the branch, as its keep reason reads: `lot <name> <state>`. */
const OPEN_LOT_REASON = ['lot', '0002-repo-y', 'working'].join(' ')
const TIP = 'a'.repeat(40)

const FACT: LandedFact = {
	schema: 1,
	how: 'ancestor',
	tip: TIP,
	base: 'main',
	at: '2026-11-18T10:00:00.000Z',
}

const LANDED: SettledLot = { landed: FACT }

/** No branch held by anything else, no worktree checking out a branch. */
function holdersOf(overrides: Partial<BranchHolders> = {}): BranchHolders {
	return {
		openLots: new Map(),
		stackParents: new Map(),
		damagedStacks: [],
		stashes: new Set(),
		pendingHandovers: new Map(),
		checkedOut: new Map([[BRANCH, WORKTREE]]),
		...overrides,
	}
}

/** The lot's own branch, nothing lost, nothing since its landing. */
function branchOf(overrides: Partial<BranchFacts> = {}): BranchFacts {
	return { branch: BRANCH, tip: TIP, own: true, lost: [], sinceLanding: [], ...overrides }
}

/** A committed, landed lot with a clean worktree its close lets go, and its own branch. */
function lotOf(overrides: Partial<LotFacts> = {}): LotFacts {
	return {
		lot: LOT,
		lotFolder: `/ws/repo/.git/dialecte-lots/${LOT}`,
		state: 'committed',
		simulated: false,
		settled: LANDED,
		worktree: { path: WORKTREE, closes: true },
		worktreeGone: false,
		throwaways: [],
		branches: [branchOf()],
		...overrides,
	}
}

function factsOf(params: {
	lots: LotFacts[]
	holders?: BranchHolders
	repository?: Partial<RepositoryFacts>
}): LotPruneFacts {
	return {
		repositories: [
			{
				main: MAIN,
				baseBranch: 'main',
				mainBranch: 'main',
				nouns: GENERIC_NOUNS,
				processes: 'known',
				holders: params.holders ?? holdersOf(),
				lots: params.lots,
				...params.repository,
			},
		],
	}
}

/** The decisions of the plan's only repository, by lot then `<item> <name>`. */
function decisionsOf(plan: LotPrunePlan): Record<string, Record<string, ItemDecision>> {
	const [repository] = plan.repositories
	return Object.fromEntries(
		repository.lots.map((lot: LotPlan) => [
			lot.lot,
			Object.fromEntries(lot.items.map((item) => [`${item.item} ${item.name}`, item.decision])),
		]),
	)
}

const GO = { go: true } as const

const HELD: {
	title: string
	holders: Partial<BranchHolders>
	repository?: Partial<RepositoryFacts>
	kept: string
	keepKind: KeepKind
}[] = [
	{
		title: 'an open lot stacked on this lot',
		holders: { stackParents: new Map([[BRANCH, '0002-repo-y (working)']]) },
		kept: 'the stack parent of 0002-repo-y (working)',
		keepKind: 'branch',
	},
	{
		title: 'an open lot whose stack.json is damaged',
		holders: { damagedStacks: ['0002-repo-y'] },
		kept: 'a damaged stack.json in 0002-repo-y: its parent is not known',
		keepKind: 'unread',
	},
	{
		title: 'the base branch',
		repository: { baseBranch: BRANCH },
		holders: {},
		kept: 'the base branch',
		keepKind: 'branch',
	},
	{
		title: 'the main checkout’s branch',
		repository: { mainBranch: BRANCH },
		holders: {},
		kept: 'the branch the main checkout is on',
		keepKind: 'branch',
	},
	{
		title: 'an open lot’s own branch',
		holders: { openLots: new Map([[BRANCH, OPEN_LOT_REASON]]) },
		kept: OPEN_LOT_REASON,
		keepKind: 'lot',
	},
	{
		title: 'a stash made on it',
		holders: { stashes: new Set([BRANCH]) },
		kept: 'a stash was made on it',
		keepKind: 'branch',
	},
	{
		title: 'a pending hand-over on it',
		holders: { pendingHandovers: new Map([[BRANCH, '2026-11-18-feat-x']]) },
		kept: 'a hand-over is pending on it: 2026-11-18-feat-x',
		keepKind: 'handover',
	},
]

describe('planLotPrune: a branch something else holds', () => {
	for (const held of HELD)
		it(`${held.title} → the branch kept, the holder named; the worktree still goes`, () => {
			const facts = factsOf({
				lots: [lotOf()],
				holders: holdersOf(held.holders),
				repository: held.repository,
			})

			expect(decisionsOf(planLotPrune(facts))).toEqual({
				[LOT]: {
					[`worktree ${WORKTREE}`]: GO,
					[`branch ${BRANCH}`]: { kept: held.kept, keepKind: held.keepKind },
				},
			})
		})

	it('a branch checked out in a worktree that is not going in this run → kept, the worktree named', () => {
		const facts = factsOf({
			lots: [
				lotOf({ worktree: { path: WORKTREE, kept: 'dirty: 1 path(s)', keepKind: 'ownFiles' } }),
			],
		})

		expect(decisionsOf(planLotPrune(facts))).toEqual({
			[LOT]: {
				[`worktree ${WORKTREE}`]: { kept: 'dirty: 1 path(s)', keepKind: 'ownFiles' },
				[`branch ${BRANCH}`]: { kept: `checked out in ${WORKTREE}`, keepKind: 'branch' },
			},
		})
	})
})
