/**
 * `readOwnReached` and `holdsLotWork` over scratch repositories: the lot's own commits its tip reaches are those of its
 * record, newest first; they hold work unless every one is a merge commit whose tree is the clean merge of its parents;
 * a merge that holds a resolution is work; a merge whose parents' merge cannot be read is no work (never a false
 * merged).
 */
import { LOT_FILE } from '../../../test/landing-repository.constants.ts'
import {
	dropLooseObject,
	editOnOrigin,
	headOf,
	landingRepositoryOf,
	mergeCommitIn,
	mergeResolving,
} from '../../../test/landing-repository.ts'
import { git } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { holdsLotWork, readOwnReached } from './lot-commits.ts'

import { describe, expect, it } from 'vitest'

import type { LandingRepository } from '../../../test/landing-repository.types.ts'

/** A file only main writes: main moving on without touching the lot's lines. */
const MAIN_ONLY = { 'src/main.ts': 'export const main = 1\n' }

/** What a row arranges: the record it gives, and what it expects read: the own commits and whether they hold work. */
type Arranged = { record: readonly string[]; own: string[]; work: boolean }

type Row = { title: string; arrange: (repository: LandingRepository) => Arranged }

const ROWS: Row[] = [
	{
		title: "O1: record [G, X], G a clean merge of origin's main -> own [G, X], work held by X",
		arrange: (repository) => {
			editOnOrigin({ repository, files: MAIN_ONLY })
			const merge = mergeCommitIn({ root: repository.worktree, topic: 'origin/main' })
			return {
				record: [merge, repository.tip],
				own: [merge, repository.tip],
				work: true,
			}
		},
	},
	{
		title: "O1b: record [G], G a clean merge of origin's main alone -> own [G], no work",
		arrange: (repository) => {
			editOnOrigin({ repository, files: MAIN_ONLY })
			const merge = mergeCommitIn({ root: repository.worktree, topic: 'origin/main' })
			return { record: [merge], own: [merge], work: false }
		},
	},
	{
		title: 'O2: record [G], G a merge holding a resolved conflict -> own [G], work',
		arrange: (repository) => {
			editOnOrigin({ repository, files: { [LOT_FILE]: 'export const x = 2\n' } })
			const merge = mergeResolving({
				worktree: repository.worktree,
				topic: 'origin/main',
				files: { [LOT_FILE]: 'export const x = 3\n' },
			})
			return { record: [merge], own: [merge], work: true }
		},
	},
	{
		title:
			"a recorded resolving merge whose parent's tree object is gone (merge-tree cannot read it) -> no work: never a false merged",
		arrange: (repository) => {
			const main = editOnOrigin({ repository, files: { [LOT_FILE]: 'export const x = 2\n' } })
			const merge = mergeResolving({
				worktree: repository.worktree,
				topic: 'origin/main',
				files: { [LOT_FILE]: 'export const x = 3\n' },
			})
			dropLooseObject({
				root: repository.root,
				object: git({ root: repository.root, args: ['rev-parse', `${main}^{tree}`] }).trim(),
			})
			return { record: [merge], own: [merge], work: false }
		},
	},
	{
		title: 'a record holding none of the commits past the cut -> no own commit, no work',
		arrange: (repository) => {
			editOnOrigin({ repository, files: MAIN_ONLY })
			mergeCommitIn({ root: repository.worktree, topic: 'origin/main' })
			return { record: [], own: [], work: false }
		},
	},
]

describe('readOwnReached and holdsLotWork', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	for (const row of ROWS)
		it(row.title, () => {
			const repository = landingRepositoryOf()
			const { record, own, work } = row.arrange(repository)

			const commits = readOwnReached({
				root: repository.root,
				cut: repository.cut,
				tip: headOf(repository.worktree),
				ownCommits: new Set(record),
			})

			expect({
				own: commits.map((commit) => commit.id),
				work: holdsLotWork({ root: repository.root, commits }),
			}).toEqual({ own, work })
		})
})
