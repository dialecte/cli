/**
 * Stacked lots for the landing's stack rows: a store stack, a parent squash-merged, a host's rewrite; a merge that
 * resolved a conflict held in the child, the parent moved, a hook naming a model in origin's base merge; and the reads
 * the rows assert on (heads, parents, messages, ancestry, a merge in progress).
 */
import { spawnSync } from 'node:child_process'
import { chmodSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { MERGE_ROLES } from '../src/lib/landing/merge-into.constants.ts'
import { tierModelNames } from '../src/lib/models/model-names.ts'
import { createBriefWorkspace, writeStoreLot } from './brief-workspace.ts'
import { FIXTURE_TEMPLATE_PATH } from './change-request-template.constants.ts'
import { changeRequestUrlOf, landOnOrigin } from './land-lot.ts'
import { commitIn, mergeResolving } from './landing-repository.ts'
import { cliTemplate } from './lot-describe.ts'
import { cloneRepository, git, temporaryFolder, writeFiles } from './scratch-repository.ts'

import type { StackedRepository } from './land-lot.types.ts'

/**
 * A stack of two store lots (each with its `identity.json`, so the commit holds run) in a brief workspace pushed to a
 * bare origin: the parent `0001-repo-x` on `feat/x` (one commit, pushed, pull request #5 in its landing.json) and the
 * child `0002-repo-y` on `feat/y` at the parent's tip with one commit (`src/y.ts`), its scope `src/`, its stack.json
 * naming the parent.
 */
export function storeStackedRepository(): StackedRepository {
	const workspace = createBriefWorkspace()
	const root = workspace.repository
	writeFiles({ root, files: { [FIXTURE_TEMPLATE_PATH]: cliTemplate() } })
	git({ root, args: ['add', '-A'] })
	git({ root, args: ['commit', '-qm', 'chore: the template'] })
	const origin = join(workspace.workspace, 'origin.git')
	git({
		root: workspace.workspace,
		args: ['init', '-q', '--bare', '-b', 'main', origin],
	})
	git({ root, args: ['remote', 'add', 'origin', origin] })
	git({ root, args: ['push', '-q', '-u', 'origin', 'main'] })
	const parentWorktree = join(workspace.workspace, '.worktrees', '0001-repo-x')
	git({
		root,
		args: ['worktree', 'add', '-q', '-b', 'feat/x', parentWorktree, 'main'],
	})
	const tip = commitIn({
		root: parentWorktree,
		files: { 'src/x.ts': 'export const x = 1\n' },
		message: 'feat(x): x answers one',
	})
	git({ root: parentWorktree, args: ['push', '-q', '-u', 'origin', 'feat/x'] })
	const parentFolder = writeStoreLot({
		workspace,
		name: '0001-repo-x',
		scope: ['src/x.ts'],
		branch: 'feat/x',
		repository: root,
		worktree: parentWorktree,
	})
	writeFileSync(
		join(parentFolder, 'landing.json'),
		JSON.stringify({
			schema: 1,
			number: 5,
			url: changeRequestUrlOf(5),
			branch: 'feat/x',
			head: tip,
			at: '',
		}),
	)
	const childWorktree = join(workspace.workspace, '.worktrees', '0002-repo-y')
	git({
		root,
		args: ['worktree', 'add', '-q', '-b', 'feat/y', childWorktree, tip],
	})
	commitIn({
		root: childWorktree,
		files: { 'src/y.ts': 'export const y = 2\n' },
		message: 'feat(y): y answers two',
	})
	const childFolder = writeStoreLot({
		workspace,
		name: '0002-repo-y',
		scope: ['src/'],
		branch: 'feat/y',
		repository: root,
		worktree: childWorktree,
		base: { ref: 'feat/x', commit: tip },
	})
	writeFileSync(
		join(childFolder, 'stack.json'),
		JSON.stringify({ schema: 1, parent: '0001-repo-x' }),
	)
	return {
		root,
		origin,
		store: workspace.store,
		parent: { worktree: parentWorktree, lotFolder: parentFolder, tip },
		child: { worktree: childWorktree, lotFolder: childFolder },
	}
}

/** The stack's parent squash-merged by the queue: its change landed on origin's main as one commit; that commit. */
export function squashParent(params: { stack: StackedRepository }): string {
	return landOnOrigin({
		origin: params.stack.origin,
		files: { 'src/x.ts': 'export const x = 1\n' },
	})
}

/**
 * What the host does to a native stack's top once its bottom merged: origin's `feat/y` rebased onto origin's main off
 * the parent's tip and pushed forced; the rewritten head.
 */
export function hostRewritesChild(params: { stack: StackedRepository }): string {
	const clone = join(temporaryFolder('dialecte-stack-host-'), 'host')
	cloneRepository({ origin: params.stack.origin, into: clone })
	git({ root: clone, args: ['checkout', '-q', 'feat/y'] })
	git({
		root: clone,
		args: ['rebase', '-q', '--onto', 'origin/main', params.stack.parent.tip],
	})
	git({ root: clone, args: ['push', '-q', '--force', 'origin', 'feat/y'] })
	return git({ root: clone, args: ['rev-parse', 'HEAD'] }).trim()
}

/** The commit the child's worktree is at. */
export function childHead(params: { stack: StackedRepository }): string {
	return git({ root: params.stack.child.worktree, args: ['rev-parse', 'HEAD'] }).trim()
}

/** The commit origin's `branch` is at; empty when it holds none. */
export function originHead(params: { stack: StackedRepository; branch: string }): string {
	return (
		git({
			root: params.stack.root,
			args: ['ls-remote', params.stack.origin, `refs/heads/${params.branch}`],
		})
			.split('\t')[0]
			?.trim() ?? ''
	)
}

/** Whether `ancestor` is an ancestor of `of` (or `of` itself), as the child's worktree sees it. */
export function isAncestor(params: {
	stack: StackedRepository
	ancestor: string
	of: string
}): boolean {
	return (
		spawnSync('git', ['merge-base', '--is-ancestor', params.ancestor, params.of], {
			cwd: params.stack.child.worktree,
		}).status === 0
	)
}

/** The parents of `commit`, in order. */
export function parentsOf(params: { stack: StackedRepository; commit: string }): string[] {
	return git({
		root: params.stack.child.worktree,
		args: ['rev-list', '--parents', '-n', '1', params.commit],
	})
		.trim()
		.split(' ')
		.slice(1)
}

/** The message of `commit`, its trailing newline trimmed. */
export function messageOf(params: { stack: StackedRepository; commit: string }): string {
	return git({
		root: params.stack.child.worktree,
		args: ['log', '-1', '--format=%B', params.commit],
	}).trim()
}

/** Whether the child's worktree is mid-merge. */
export function midMerge(params: { stack: StackedRepository }): boolean {
	return (
		spawnSync('git', ['rev-parse', '-q', '--verify', 'MERGE_HEAD'], {
			cwd: params.stack.child.worktree,
		}).status === 0
	)
}

/**
 * The child holds a merge: a branch `topic` cut from main whose commit writes `topic` files, merged into the child,
 * the conflict resolved with `resolved` (a merge that resolved a conflict, which a rebase would drop).
 */
export function holdMerge(params: {
	stack: StackedRepository
	topic: Record<string, string>
	resolved: Record<string, string>
}): void {
	const { stack } = params
	git({ root: stack.root, args: ['branch', 'topic', 'main'] })
	const worktree = join(temporaryFolder('dialecte-topic-'), 'topic')
	git({ root: stack.root, args: ['worktree', 'add', '-q', worktree, 'topic'] })
	commitIn({
		root: worktree,
		files: params.topic,
		message: 'feat(y): topic answers five',
	})
	mergeResolving({
		worktree: stack.child.worktree,
		topic: 'topic',
		files: params.resolved,
	})
}

/** The parent moved on: a commit on `feat/x` writing `files`; its sha. */
export function moveParent(params: {
	stack: StackedRepository
	files: Record<string, string>
}): string {
	return commitIn({
		root: params.stack.parent.worktree,
		files: params.files,
		message: 'feat(x): the parent moves',
	})
}

/**
 * A `prepare-commit-msg` hook in the repository that adds a recorded model name (the tier map's first) to a message
 * holding `origin's base`: it refuses land's merge of origin's base alone, the model-name hold reading the commit.
 */
export function nameOriginBaseMerges(params: { root: string }): void {
	const name = tierModelNames()[0] ?? 'no model name in the tier map'
	const hooks = join(
		params.root,
		git({
			root: params.root,
			args: ['rev-parse', '--git-path', 'hooks'],
		}).trim(),
	)
	const script = join(hooks, 'prepare-commit-msg')
	writeFileSync(
		script,
		[
			'#!/bin/sh',
			`if grep -q "${MERGE_ROLES.ontoOrigin}" "$1"; then printf '\\n%s\\n' '${name}' >> "$1"; fi`,
			'',
		].join('\n'),
	)
	chmodSync(script, 0o755)
}
