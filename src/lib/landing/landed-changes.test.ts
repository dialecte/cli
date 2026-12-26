/**
 * `landedChangesOf` over scratch repositories: which commits' changes the landed tip holds, by patch, whitespace kept
 * (PRN-1 design, step 2); and the change id it confirms with, line numbers off.
 */
import { ORIGIN_MAIN } from '../../../test/landing-repository.constants.ts'
import {
	commitIn,
	editOnOrigin,
	headOf,
	landingRepositoryOf,
	mergeOnOrigin,
	rebaseOnto,
} from '../../../test/landing-repository.ts'
import { git } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { landedChangesOf } from './landed-changes.ts'
import { LANDED_SCHEMA } from './landed-record.constants.ts'
import { changeIdsOf } from './lost-work.ts'

import { describe, expect, it } from 'vitest'

import type { LandingRepository } from '../../../test/landing-repository.types.ts'
import type { LandedFact } from './landed-record.types.ts'

/** A file whose last line the lot changes while main adds lines above it. */
const SHIFTED_FILE = 'src/shifted.ts'
const SHIFTED_TEXT = 'l1\nl2\nl3\nl4\nl5\n'

/** A commit changing the last line, then rebased onto a main that added lines above it: both commits. */
function shiftedByRebase(repository: LandingRepository): { old: string; rebased: string } {
	commitIn({
		root: repository.worktree,
		files: { [SHIFTED_FILE]: SHIFTED_TEXT },
		message: 'feat(x): five lines',
	})
	mergeOnOrigin({ repository, how: 'fast-forward' })
	const old = commitIn({
		root: repository.worktree,
		files: { [SHIFTED_FILE]: SHIFTED_TEXT.replace('l5', 'L5') },
		message: 'feat(x): the last line',
	})
	editOnOrigin({ repository, files: { [SHIFTED_FILE]: `n1\nn2\nn3\nn4\nn5\n${SHIFTED_TEXT}` } })
	const rebased = rebaseOnto({ worktree: repository.worktree, onto: ORIGIN_MAIN })
	return { old, rebased }
}

/** A recipe indented by a tab in the lot's commit, by two spaces in main's: the old commit and main's head. */
function indentedOtherwise(repository: LandingRepository): { old: string; landed: string } {
	const old = commitIn({
		root: repository.worktree,
		files: { Makefile: 'all:\n\tbuild\n' },
		message: 'build: all',
	})
	const landed = editOnOrigin({ repository, files: { Makefile: 'all:\n  build\n' } })
	return { old, landed }
}

/** A file git reads as binary (it holds a NUL), by version. */
function binaryOf(version: number): string {
	return `\0\u0001${version}`
}

/**
 * A commit landed by the rebase and then undone, followed by one with the same text change and another binary one that
 * never landed: the unlanded commit and the rebased tip.
 */
function otherBinaryUnlanded(repository: LandingRepository): { old: string; tip: string } {
	const root = repository.worktree
	const plain = { logo: binaryOf(1), text: 'a\nb\nc\n' }
	const changed = 'a\nb\nX\nc\n'
	commitIn({ root, files: plain, message: 'build: a logo' })
	mergeOnOrigin({ repository, how: 'fast-forward' })
	const landed = commitIn({ root, files: { logo: binaryOf(2), text: changed }, message: 'feat: 2' })
	const undone = commitIn({ root, files: plain, message: 'revert: 2' })
	const old = commitIn({ root, files: { logo: binaryOf(9), text: changed }, message: 'feat: 9' })
	editOnOrigin({ repository, files: { other: 'main moves\n' } })
	git({ root, args: ['reset', '-q', '--hard', ORIGIN_MAIN] })
	git({ root, args: ['cherry-pick', landed, undone] })
	return { old, tip: headOf(root) }
}

/** Two identical blocks, the target line of each the one given: one edit in either block reads one change id. */
function twoBlocks(first: string, second: string): string {
	return [first, second].map((target) => `a\nb\nc\nd\n${target}\ne\nf\ng\n`).join('')
}

/**
 * The same edit made in each of two identical blocks, the first one alone landed (rebased): the commit of the first,
 * that of the second (made on top of it, or on a sibling line), and the landed tip.
 */
function twinBlocks(params: { repository: LandingRepository; sibling: boolean }) {
	const root = params.repository.worktree
	function files(first: string, second: string) {
		return { blocks: twoBlocks(first, second) }
	}
	const base = commitIn({ root, files: files('t', 't'), message: 'build: two blocks' })
	mergeOnOrigin({ repository: params.repository, how: 'fast-forward' })
	const first = commitIn({ root, files: files('T', 't'), message: 'feat: the first' })
	if (params.sibling) git({ root, args: ['checkout', '-q', '-b', 'side', base] })
	const secondFiles = files(params.sibling ? 't' : 'T', 'T')
	const second = commitIn({ root, files: secondFiles, message: 'feat: the second' })
	editOnOrigin({ repository: params.repository, files: { other: 'main moves\n' } })
	git({ root, args: ['checkout', '-q', '-B', 'landing', ORIGIN_MAIN] })
	git({ root, args: ['cherry-pick', first] })
	return { first, second, tip: headOf(root) }
}

/** Three commits of one line, each on the last, rebased onto a main that added lines above: all three and the tip. */
function reeditedThenRebased(repository: LandingRepository): { old: string[]; tip: string } {
	const root = repository.worktree
	commitIn({ root, files: { [SHIFTED_FILE]: SHIFTED_TEXT }, message: 'feat(x): five lines' })
	mergeOnOrigin({ repository, how: 'fast-forward' })
	const old = ['L5', 'M5', 'N5'].map((line) =>
		commitIn({
			root,
			files: { [SHIFTED_FILE]: SHIFTED_TEXT.replace('l5', line) },
			message: `feat(x): ${line}`,
		}),
	)
	editOnOrigin({ repository, files: { [SHIFTED_FILE]: `n1\nn2\nn3\nn4\nn5\n${SHIFTED_TEXT}` } })
	return { old, tip: rebaseOnto({ worktree: root, onto: ORIGIN_MAIN }) }
}

/** A landed fact on main at `tip`, proven `how`. */
function factOf(params: { how: LandedFact['how']; tip: string }): LandedFact {
	return {
		schema: LANDED_SCHEMA,
		how: params.how,
		tip: params.tip,
		base: 'main',
		at: '2026-01-01T00:00:00.000Z',
	}
}

type LandedRow = {
	title: string
	arrange: (repository: LandingRepository) => {
		landing: LandedFact | undefined
		commits: string[]
		expected: string[]
	}
}

const ROWS: LandedRow[] = [
	{
		title: 'a change a rebase moved, landed by ancestry -> landed',
		arrange: (repository) => {
			const { old, rebased } = shiftedByRebase(repository)
			return {
				landing: factOf({ how: 'ancestor', tip: rebased }),
				commits: [old],
				expected: [old],
			}
		},
	},
	{
		title: 'a change a rebase moved, landed through the host -> landed',
		arrange: (repository) => {
			const { old, rebased } = shiftedByRebase(repository)
			return { landing: factOf({ how: 'host', tip: rebased }), commits: [old], expected: [old] }
		},
	},
	{
		title: 'a landing proven by the tree -> none',
		arrange: (repository) => {
			const { old, rebased } = shiftedByRebase(repository)
			return { landing: factOf({ how: 'tree', tip: rebased }), commits: [old], expected: [] }
		},
	},
	{
		title: 'no held landed tip -> none',
		arrange: (repository) => ({
			landing: undefined,
			commits: [shiftedByRebase(repository).old],
			expected: [],
		}),
	},
	{
		title: 'a change differing only in whitespace, a tab for two spaces -> not landed',
		arrange: (repository) => {
			const { old, landed } = indentedOtherwise(repository)
			return { landing: factOf({ how: 'ancestor', tip: landed }), commits: [old], expected: [] }
		},
	},
	{
		title:
			'a change whose binary part never landed, its text that of an undone commit -> not landed',
		arrange: (repository) => {
			const { old, tip } = otherBinaryUnlanded(repository)
			return { landing: factOf({ how: 'ancestor', tip }), commits: [old], expected: [] }
		},
	},
	...[false, true].map((sibling): LandedRow => ({
		title: `one edit in two identical blocks, the first alone landed, the second ${sibling ? 'on a sibling line' : 'on top of it'} -> only the first landed`,
		arrange: (repository) => {
			const { first, second, tip } = twinBlocks({ repository, sibling })
			return {
				landing: factOf({ how: 'ancestor', tip }),
				commits: [first, second],
				expected: [first],
			}
		},
	})),
	{
		title: 'commits of one line re-edited by the next, all rebased -> all landed',
		arrange: (repository) => {
			const { old, tip } = reeditedThenRebased(repository)
			return { landing: factOf({ how: 'ancestor', tip }), commits: old, expected: old }
		},
	},
	{
		title: 'a commit made after the land, beside a moved one -> only the moved one landed',
		arrange: (repository) => {
			const { old, rebased } = shiftedByRebase(repository)
			const after = commitIn({
				root: repository.worktree,
				files: { 'src/after.ts': 'export const after = 1\n' },
				message: 'feat(x): after',
			})
			return {
				landing: factOf({ how: 'ancestor', tip: rebased }),
				commits: [after, old],
				expected: [old],
			}
		},
	},
]

describe('landedChangesOf', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$title', ({ arrange }) => {
		const repository = landingRepositoryOf()
		const { landing, commits, expected } = arrange(repository)

		expect(landedChangesOf({ root: repository.root, landing, commits })).toEqual({
			landed: expected,
		})
	})

	it('a landed tip git does not hold -> unread, naming the read', () => {
		const repository = landingRepositoryOf()
		const commit = headOf(repository.worktree)
		const tip = 'deadbeef'.repeat(5)

		expect(
			landedChangesOf({
				root: repository.root,
				landing: factOf({ how: 'ancestor', tip }),
				commits: [commit],
			}),
		).toEqual({
			unread: {
				why: `could not read the landed change of ${commit}: git rev-list --cherry-mark --left-only --no-merges ${tip}...${commit} in ${repository.root}`,
				kind: 'failed',
			},
		})
	})
})

describe('changeIdsOf: line numbers off', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('a change a rebase moved reads one id, one differing in whitespace another', () => {
		const repository = landingRepositoryOf()
		const { old, rebased } = shiftedByRebase(repository)
		const other = landingRepositoryOf()
		const indented = indentedOtherwise(other)

		const moved = changeIdsOf({
			root: repository.root,
			commits: [old, rebased],
			lineNumbers: false,
		})
		const spaced = changeIdsOf({
			root: other.root,
			commits: [indented.old, indented.landed],
			lineNumbers: false,
		})

		expect(moved.size).toBe(2)
		expect(moved.get(old)).toBe(moved.get(rebased))
		expect(spaced.size).toBe(2)
		expect(spaced.get(indented.old)).not.toBe(spaced.get(indented.landed))
	})

	it.each([true, false])(
		'two changes of one binary file read two ids, with line numbers %s',
		(lineNumbers) => {
			const repository = landingRepositoryOf()
			const root = repository.worktree
			const [, second, third] = [1, 2, 3].map((version) =>
				commitIn({ root, files: { logo: binaryOf(version) }, message: `build: ${version}` }),
			)

			const ids = changeIdsOf({ root, commits: [second, third], lineNumbers })

			expect(ids.size).toBe(2)
			expect(ids.get(second)).not.toBe(ids.get(third))
		},
	)
})
