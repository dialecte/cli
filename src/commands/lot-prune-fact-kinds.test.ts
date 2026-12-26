/** Each throwaway `readLotPruneFacts` keeps from its facts names the kind of its keep. */
import { existsSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { failGitReadsOf, unreadOf } from '../../test/failing-git.ts'
import { LANDING_NOW } from '../../test/landing-lot.constants.ts'
import { landingLotOf, writeLandedFact } from '../../test/landing-lot.ts'
import { headOf, mergeOnOrigin } from '../../test/landing-repository.ts'
import { lotPruneArgumentsOf, recordedRoundOf } from '../../test/lot-prune-workspace.ts'
import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readLotPruneFacts } from '../lib/cleanup/lot-prune-facts.ts'
import { registerHandover } from '../lib/handover/handover-store.ts'
import { runLotPrune } from './lot-prune.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'
import type { RecordedRound } from '../../test/lot-prune-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The branch of the worktree cut by hand. */
const RED_CHECK = 'red-check'

/** A store lot landed by a fast-forward on origin, with a recorded round throwaway, its landed fact written. */
function landedRound(): { lot: LandingLot; round: RecordedRound } {
	const lot = landingLotOf()
	const round = recordedRoundOf({ lot, round: 1, changed: { 'src/x.ts': 'export const x = 11\n' } })
	mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
	writeLandedFact({ lot, tip: headOf(lot.worktree) })
	return { lot, round }
}

/** What the facts decide for the lot's throwaway at `path`. */
function decisionOf(params: { lot: LandingLot; path: string }) {
	const facts = readLotPruneFacts({
		lotFolders: [params.lot.lotFolder],
		host: undefined,
		now: LANDING_NOW,
		runFrom: params.lot.workspace.repository,
		by: 'lot-prune',
		listProcesses: () => [],
		scratchRoots: [],
	})
	const [repository] = facts.repositories
	if (repository === undefined || 'missing' in repository) throw new Error('no repository')
	return repository.lots[0]?.throwaways.find((throwaway) => throwaway.path === params.path)
		?.decision
}

describe(
	'readLotPruneFacts: each kept throwaway names its kind',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('commonKeepOf, a link reaching a throwaway -> link', () => {
			const { lot, round } = landedRound()
			const link = join(realpathSync(lot.workspace.workspace), 'link-to-round')
			symlinkSync(round.path, link)

			expect(decisionOf({ lot, path: round.path })).toEqual({
				kept: `the link ${link} points to it`,
				keepKind: 'link',
			})
		})

		it('commonKeepOf, an open hand-over naming its branch -> handover', () => {
			const { lot, round } = landedRound()
			const elsewhere = realpathSync(temporaryFolder('dialecte-handover-'))
			const name = registerHandover({
				root: lot.workspace.repository,
				folder: elsewhere,
				branch: round.branch,
				now: LANDING_NOW,
			})

			expect(decisionOf({ lot, path: round.path })).toEqual({
				kept: `hand-over ${name} pending names it`,
				keepKind: 'handover',
			})
		})

		it('recordedFactsOf, a throwaway left in the trash -> leftInTrash', () => {
			const { lot } = landedRound()
			let trashed = ''
			runLotPrune(
				lotPruneArgumentsOf({
					lot,
					argv: [lot.name, '--yes'],
					afterThrowawayMove: function change(folder) {
						trashed = realpathSync(folder)
						writeFileSync(join(folder, 'src/x.ts'), 'export const x = 99\n')
					},
				}),
			)
			expect(existsSync(trashed)).toBe(true)

			expect(decisionOf({ lot, path: trashed })).toEqual({
				kept: `round-1 differs: 1 path(s), first: src/x.ts: left in the trash, still registered: ${trashed}`,
				keepKind: 'leftInTrash',
			})
		})

		it('handMadeOf, a hand-made match that does not read -> unread', () => {
			const lot = landingLotOf()
			mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
			writeLandedFact({ lot, tip: lot.tip })
			const path = join(lot.workspace.workspace, '.worktrees', '0009-repo-red-check')
			git({
				root: lot.workspace.repository,
				args: ['worktree', 'add', '-q', '-b', RED_CHECK, path, lot.tip],
			})
			failGitReadsOf({ pattern: `reflog show --format=%H %gs refs/heads/${RED_CHECK}` })

			expect(decisionOf({ lot, path: realpathSync(path) })).toEqual({
				kept: unreadOf({
					what: `the reflog of ${RED_CHECK}`,
					args: `reflog show --format=%H %gs refs/heads/${RED_CHECK} --`,
				}),
				keepKind: 'unread',
			})
		})

		it('proofOf, a proof that throws -> unread', () => {
			const { lot, round } = landedRound()
			failGitReadsOf({ pattern: 'status' })

			expect(decisionOf({ lot, path: round.path })).toEqual({
				kept: 'git --no-optional-locks status -z --porcelain --untracked-files=all: fatal: this read is refused',
				keepKind: 'unread',
			})
		})
	},
)
