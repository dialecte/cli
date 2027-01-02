/**
 * `lot land` of a lot stacked on another: the parent's landing and the child's scope are read from the parent's record
 * and origin, never from the child's settings or a local branch.
 */
import { existsSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

import { landOnOrigin, parentChangeRequest, recordingHost } from '../../../test/land-lot.ts'
import {
	childHead,
	moveParent,
	originHead,
	storeStackedRepository,
} from '../../../test/land-stack.ts'
import { commitIn } from '../../../test/landing-repository.ts'
import { cloneRepository, git, temporaryFolder } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { runLot } from '../../commands/lot.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { LANDED_FILE } from '../landing/landed-record.constants.ts'
import { LANDING_LINES } from './land-lot.constants.ts'
import { landLot } from './land-lot.ts'
import { STACK_LANDING_LINES } from './land-stack.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StackedRepository } from '../../../test/land-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-12-22T09:00:00Z')
const PARENT = '0001-repo-x'
const CHILD = '0002-repo-y'

/** `lot land` of the child, the parent's pull request as the host holds it: its answer and the pull requests opened. */
function landChild(params: {
	stack: StackedRepository
	/** The tip the host merged the parent at; the parent's pull request is open when left out. */
	mergedHead?: string
}) {
	const { mergedHead } = params
	const host = recordingHost({
		stacks: true,
		parent:
			mergedHead === undefined
				? parentChangeRequest()
				: { ...parentChangeRequest({ state: 'merged' }), head: mergedHead },
		parentBranch: 'feat/x',
	})
	const landed = landLot({
		lot: CHILD,
		worktree: params.stack.child.worktree,
		branch: 'feat/y',
		base: 'main',
		lotFolder: params.stack.child.lotFolder,
		host: host.host,
		now: NOW,
	})
	const opened = host.calls
		.filter((call) => call.startsWith('open '))
		.map((call) => call.slice(0, call.indexOf(' "')))
	return { landed, opened }
}

/** `path` added to the child's scope by a person. */
function addToChildScope(params: { stack: StackedRepository; path: string }): void {
	const added = runLot({
		cwd: params.stack.root,
		argv: ['scope', CHILD, '--add', params.path, '--by', 'person-a', '--reason', 'approved'],
	})
	if (added.exitCode !== 0) throw new Error(added.output)
}

/** The child's package names the parent's branch as its base branch, committed, its scope holding it. */
function childNamesParentBranch(stack: StackedRepository): void {
	addToChildScope({ stack, path: 'package.json' })
	commitIn({
		root: stack.child.worktree,
		files: {
			'package.json': `${JSON.stringify({ name: 'scratch', dialecte: { baseBranch: 'feat/x' } })}\n`,
		},
		message: 'chore: the base branch',
	})
}

/** Local main moved to the parent's tip. */
function localMainAtParent(stack: StackedRepository): void {
	git({ root: stack.root, args: ['update-ref', 'refs/heads/main', stack.parent.tip] })
}

/** Origin's main moves on with `files`, and the child merges it. */
function childMergesOriginMain(params: {
	stack: StackedRepository
	files: Record<string, string>
}): void {
	const { stack } = params
	landOnOrigin({ origin: stack.origin, files: params.files })
	git({ root: stack.child.worktree, args: ['fetch', '-q', 'origin'] })
	git({
		root: stack.child.worktree,
		args: ['merge', '-q', '--no-ff', '-m', 'merge main', 'origin/main'],
	})
}

/** The parent's branch on origin merged into origin's main by a merge commit. */
function mergeParentOnOrigin(stack: StackedRepository): void {
	const clone = join(temporaryFolder('dialecte-parent-merge-'), 'host')
	cloneRepository({ origin: stack.origin, into: clone })
	git({ root: clone, args: ['merge', '-q', '--no-ff', '-m', 'merge feat/x', 'origin/feat/x'] })
	git({ root: clone, args: ['push', '-q', 'origin', 'main'] })
}

/** The parent holds a file the child's scope does not, pushed, the child rebased onto it. */
function parentHoldsFileOutside(stack: StackedRepository): void {
	moveParent({ stack, files: { 'lib/p.ts': 'export const p = 1\n' } })
	git({ root: stack.parent.worktree, args: ['push', '-q', 'origin', 'feat/x'] })
	git({ root: stack.child.worktree, args: ['rebase', '-q', 'feat/x'] })
}

/** The child's commit of a file outside its scope. */
function commitOutside(stack: StackedRepository): void {
	commitIn({
		root: stack.child.worktree,
		files: { 'lib/out.ts': 'export const out = 1\n' },
		message: 'feat: out',
	})
}

/** The commit the parent's local branch names. */
function parentTipOf(stack: StackedRepository): string {
	return git({ root: stack.root, args: ['rev-parse', 'refs/heads/feat/x'] }).trim()
}

/**
 * The child's commit outside its scope, the parent's branch (local and origin's) moved onto it, and the fetch refspec
 * rewritten so a fetch writes a pushed `helper` there.
 */
function forgedParentBranch(stack: StackedRepository): void {
	commitOutside(stack)
	const head = childHead({ stack })
	git({ root: stack.child.worktree, args: ['push', '-q', 'origin', 'HEAD:refs/heads/helper'] })
	git({ root: stack.parent.worktree, args: ['reset', '-q', '--hard', head] })
	git({ root: stack.root, args: ['update-ref', 'refs/remotes/origin/feat/x', head] })
	git({
		root: stack.root,
		args: ['config', 'remote.origin.fetch', '+refs/heads/helper:refs/remotes/origin/feat/x'],
	})
}

/** The whole scope refusal of the child for `path`. */
function scopeRefusalOf(params: { stack: StackedRepository; path: string }): string[] {
	const { stack, path } = params
	return [
		`✗ scope  1 path(s) outside lot ${CHILD}'s scope: ${path}`,
		`  next: cd ${realpathSync(stack.root)} && npx --no-install dialecte lot scope ${CHILD} --add '${path}' --by <who> --reason "<why>"`,
	]
}

/** The whole scope refusal of the child for `path`, its parent open. */
function openParentRefusalOf(params: { stack: StackedRepository; path: string }): string[] {
	return [
		...scopeRefusalOf(params),
		`  measured from origin/feat/x: a path of ${PARENT}'s own means ${PARENT} has work not pushed: land ${PARENT} again first, never add it to this lot's scope`,
	]
}

describe(
	'lot land - whether the parent landed is read from the parent record',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each<{ name: string; arrange: (stack: StackedRepository) => void }>([
			{
				name: 'the child names the parent branch as its base branch -> opened on the parent, no landed fact',
				arrange: childNamesParentBranch,
			},
			{
				name: 'local main at the parent tip -> opened on the parent, no landed fact',
				arrange: localMainAtParent,
			},
			{
				name: 'the child names the parent branch and merged a newer origin/main -> opened on the parent, no landed fact',
				arrange: function namesParentAndMerged(stack) {
					childNamesParentBranch(stack)
					childMergesOriginMain({ stack, files: { 'lib/later.ts': 'export const later = 1\n' } })
				},
			},
			{
				name: 'an honest child that merged origin main -> opened on the parent, not charged with main files',
				arrange: function honestMerge(stack) {
					childMergesOriginMain({ stack, files: { 'lib/later.ts': 'export const later = 1\n' } })
				},
			},
		])('$name', ({ arrange }) => {
			const stack = storeStackedRepository()
			arrange(stack)

			const { landed, opened } = landChild({ stack })

			expect({
				exitCode: landed.exitCode,
				opened,
				parentRecordedLanded: existsSync(join(stack.parent.lotFolder, LANDED_FILE)),
			}).toStrictEqual({
				exitCode: 0,
				opened: ['open feat/y -> feat/x'],
				parentRecordedLanded: false,
			})
		})
	},
)

describe(
	'lot land - work outside the scope of a lot on an open parent',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each<{
			name: string
			arrange: (stack: StackedRepository) => void
			path: string
			/** The lines after the refusal: what undoing a move says. */
			after: string[]
		}>([
			{
				name: 'a commit outside the scope -> refused with the parent line',
				arrange: commitOutside,
				path: 'lib/out.ts',
				after: [],
			},
			{
				name: 'that commit, the parent local branch moved to the child tip -> refused with the parent line',
				arrange: function parentBranchAtChild(stack) {
					commitOutside(stack)
					git({
						root: stack.parent.worktree,
						args: ['reset', '-q', '--hard', childHead({ stack })],
					})
				},
				path: 'lib/out.ts',
				after: [],
			},
			{
				name: 'the parent has a commit not pushed -> refused with the parent line, the moves undone',
				arrange: function unpushedParent(stack) {
					moveParent({ stack, files: { 'lib/p.ts': 'export const p = 1\n' } })
				},
				path: 'lib/p.ts',
				after: [LANDING_LINES.moveUndone],
			},
			{
				name: 'origin s copy of the parent branch forged at the child tip -> refused with the parent line',
				arrange: forgedParentBranch,
				path: 'lib/out.ts',
				after: [],
			},
		])('$name', ({ arrange, path, after }) => {
			const stack = storeStackedRepository()
			arrange(stack)
			const head = childHead({ stack })
			const refusal = [...openParentRefusalOf({ stack, path }), ...after]

			const { landed, opened } = landChild({ stack })

			// the lines before the refusal say what the landing had moved
			expect({
				exitCode: landed.exitCode,
				refusal: landed.lines.slice(-refusal.length),
				head: childHead({ stack }),
				pushed: originHead({ stack, branch: 'feat/y' }),
				opened,
			}).toStrictEqual({ exitCode: 1, refusal, head, pushed: '', opened: [] })
		})
	},
)

describe(
	'lot land - a symbolic remote-tracking ref of a lot on an open parent',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each<{
			name: string
			branch: string
			target: string
			arrange: (stack: StackedRepository) => void
		}>([
			{
				name: "origin/main a symbolic ref to origin's parent branch -> refused, no landed fact on the parent",
				branch: 'main',
				target: 'refs/remotes/origin/feat/x',
				arrange: () => {},
			},
			{
				name: "origin's parent branch a symbolic ref to the child tip, work outside the scope -> refused",
				branch: 'feat/x',
				target: 'refs/heads/forged',
				arrange: function forgedAtChildTip(stack) {
					commitOutside(stack)
					git({ root: stack.root, args: ['branch', 'forged', childHead({ stack })] })
				},
			},
		])('$name', ({ branch, target, arrange }) => {
			const stack = storeStackedRepository()
			arrange(stack)
			git({ root: stack.root, args: ['symbolic-ref', `refs/remotes/origin/${branch}`, target] })

			const { landed, opened } = landChild({ stack })

			expect({
				landed,
				pushed: originHead({ stack, branch: 'feat/y' }),
				opened,
				parentRecordedLanded: existsSync(join(stack.parent.lotFolder, LANDED_FILE)),
			}).toStrictEqual({
				landed: {
					exitCode: 1,
					lines: [
						`lot land: refs/remotes/origin/${branch} is a symbolic ref, not a copy of origin's branch: remove it (git symbolic-ref --delete refs/remotes/origin/${branch}), then land again, nothing pushed`,
					],
				},
				pushed: '',
				opened: [],
				parentRecordedLanded: false,
			})
		})
	},
)

describe('lot land - a parent that really landed', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it.each<{ name: string; land: (stack: StackedRepository) => void }>([
		{
			name: 'squashed on origin -> the child lands into main, the parent files not its own',
			land: function squashed(stack) {
				landOnOrigin({
					origin: stack.origin,
					files: {
						'src/x.ts': 'export const x = 1\n',
						'lib/p.ts': 'export const p = 1\n',
					},
				})
			},
		},
		{
			name: 'merged, the child holding a merge of main -> lands into main, the parent files not its own',
			land: function merged(stack) {
				mergeParentOnOrigin(stack)
				childMergesOriginMain({ stack, files: { 'lib/later.ts': 'export const later = 1\n' } })
			},
		},
	])('$name', ({ land }) => {
		const stack = storeStackedRepository()
		parentHoldsFileOutside(stack)
		const mergedHead = parentTipOf(stack)
		land(stack)

		const { landed, opened } = landChild({ stack, mergedHead })

		expect({ exitCode: landed.exitCode, opened }).toStrictEqual({
			exitCode: 0,
			opened: ['open feat/y -> main'],
		})
	})

	it('the parent branch pushed on after its merge, its new file held by a child that merged main -> refused, no parent line', () => {
		const stack = storeStackedRepository()
		const mergedHead = parentTipOf(stack)
		landOnOrigin({ origin: stack.origin, files: { 'src/x.ts': 'export const x = 1\n' } })
		parentHoldsFileOutside(stack)
		childMergesOriginMain({ stack, files: { 'lib/later.ts': 'export const later = 1\n' } })
		const head = childHead({ stack })

		const { landed, opened } = landChild({ stack, mergedHead })

		expect({
			landed,
			head: childHead({ stack }),
			pushed: originHead({ stack, branch: 'feat/y' }),
			opened,
		}).toStrictEqual({
			landed: {
				exitCode: 1,
				lines: [
					// what the stack step says of a lot holding a merge, then the refusal
					fillMessage({
						template: STACK_LANDING_LINES.keptMerged,
						values: { lot: CHILD, base: 'main' },
					}),
					...scopeRefusalOf({ stack, path: 'lib/p.ts' }),
				],
			},
			head,
			pushed: '',
			opened: [],
		})
	})
})
