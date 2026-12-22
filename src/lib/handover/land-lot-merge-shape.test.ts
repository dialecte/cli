/**
 * A lot that holds a merge takes origin's base by merging it, never by a rebase that drops the merge's
 * resolution; the lot's shape read from git, a read that fails refusing; the commit holds run again on the commits a
 * move wrote (land's merge commit alone, or the replayed commits of a rebase), a refusal undoing every move.
 */
import { spawnSync } from 'node:child_process'
import { chmodSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'

import {
	landingRepository,
	landOnOrigin,
	recordingHost,
	storeLandingRepository,
} from '../../../test/land-lot.ts'
import { mergeResolving } from '../../../test/landing-repository.ts'
import { git, temporaryFolder } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { SHORT_SHA_LENGTH } from '../gate-records/gate-records.constants.ts'
import { MERGE_MESSAGE, MERGE_ROLES } from '../landing/merge-into.constants.ts'
import { hostSignatures } from '../rules/commit-messages.ts'
import { landLot } from './land-lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingRepository } from '../../../test/land-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-12-22T09:00:00Z')

/** The lines of a kept merge shape and of an undone move, in their words: their keys do not exist before the change. */
const MERGED_LINE = 'merged {label} {commit} (the lot holds a merge: kept merge-shaped)'
const MOVE_UNDONE_LINE = 'the moves lot land made are undone; nothing pushed'

/** The error the fake git gives for `rev-list --merges`. */
const SHAPE_ERROR = 'fatal: the merges cannot be listed here'

/** The first signature of the host table, as the commit holds read it. */
function firstSignature(): string {
	return hostSignatures()[0] ?? 'no signature in the host table'
}

/** An identity naming `signature`: as the mail when it is an address, else as the name. */
function identityNaming(signature: string): { name: string; mail: string } {
	return signature.includes('@')
		? { name: 'Lot Helper', mail: signature }
		: { name: signature, mail: 'helper@example.test' }
}

/**
 * The committer, alone, set to an identity naming a coding-agent host for every commit made from now (git's committer
 * variables, which the cli never clears); the author stays the repository's own. `vi.unstubAllEnvs` puts them back.
 */
function commitAsHost(): void {
	const identity = identityNaming(firstSignature())
	vi.stubEnv('GIT_COMMITTER_NAME', identity.name)
	vi.stubEnv('GIT_COMMITTER_EMAIL', identity.mail)
}

/** The merged line, its commit origin's tip shortened as the rebased line shortens it. */
function mergedLineOf(tip: string): string {
	return MERGED_LINE.replace('{label}', 'origin/main').replace(
		'{commit}',
		tip.slice(0, SHORT_SHA_LENGTH),
	)
}

/** `landLot` of the lot `feat/x` into main through a recording host. */
function land(repository: LandingRepository) {
	return landLot({
		...repository,
		lot: '0001-repo-x',
		branch: 'feat/x',
		base: 'main',
		host: recordingHost().host,
		now: NOW,
	})
}

function headOf(repository: LandingRepository): string {
	return git({ root: repository.worktree, args: ['rev-parse', 'HEAD'] }).trim()
}

/** The commit origin's `feat/x` is at; empty when nothing was pushed. */
function pushedHead(repository: LandingRepository): string {
	return (
		git({
			root: repository.root,
			args: ['ls-remote', repository.origin, 'refs/heads/feat/x'],
		})
			.split('\t')[0]
			?.trim() ?? ''
	)
}

function isAncestor(params: { repository: LandingRepository; ancestor: string; of: string }) {
	return (
		spawnSync('git', ['merge-base', '--is-ancestor', params.ancestor, params.of], {
			cwd: params.repository.worktree,
		}).status === 0
	)
}

/**
 * The store lot whose merge of `topic` resolved a conflict on `src/x.ts` (`origin/main` when not given, after origin
 * moved `src/x.ts` to `x = 2`), then origin's main moved on `src/other.ts` with `message`; the lot's head and origin's
 * new tip.
 */
function mergeShapedLot(params: { topic?: 'other-branch'; message?: string }) {
	const repository = storeLandingRepository()
	if (params.topic === 'other-branch') {
		git({ root: repository.root, args: ['branch', 'topic', 'main'] })
		const topic = join(temporaryFolder('dialecte-topic-'), 'topic')
		git({ root: repository.root, args: ['worktree', 'add', '-q', topic, 'topic'] })
		writeFileSync(join(topic, 'src/x.ts'), 'export const x = 5\n')
		git({ root: topic, args: ['commit', '-qam', 'feat(x): x answers five'] })
		mergeResolving({
			worktree: repository.worktree,
			topic: 'topic',
			files: { 'src/x.ts': 'export const x = 6\n' },
		})
	} else {
		landOnOrigin({ origin: repository.origin, files: { 'src/x.ts': 'export const x = 2\n' } })
		git({ root: repository.worktree, args: ['fetch', '-q', 'origin'] })
		mergeResolving({
			worktree: repository.worktree,
			topic: 'origin/main',
			files: { 'src/x.ts': 'export const x = 3\n' },
		})
	}
	const tip = landOnOrigin({
		origin: repository.origin,
		files: { 'src/other.ts': 'export const other = 1\n' },
		message: params.message ?? 'feat(other): other answers one',
	})
	return { repository, head: headOf(repository), tip }
}

/** A message whose trailer names a coding-agent host, as a host-written commit carries it. */
function hostTrailerMessage(): string {
	return `feat(other): other answers one\n\nCo-authored-by: ${firstSignature()}\n`
}

/** Puts a `git` first on the PATH that fails `rev-list` with `--merges` and runs the real git for every other call. */
function failMergesList(): void {
	const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim()
	if (real === '') throw new Error('no git on the PATH to stand in front of')
	const folder = temporaryFolder('dialecte-fake-git-')
	const script = join(folder, 'git')
	writeFileSync(
		script,
		[
			'#!/bin/sh',
			'listing=0; merges=0',
			'for argument in "$@"; do',
			'\t[ "$argument" = rev-list ] && listing=1',
			'\t[ "$argument" = --merges ] && merges=1',
			'done',
			'if [ $listing = 1 ] && [ $merges = 1 ]; then',
			`\tprintf '%s\\n' '${SHAPE_ERROR}' >&2`,
			'\texit 128',
			'fi',
			`exec '${real}' "$@"`,
			'',
		].join('\n'),
	)
	chmodSync(script, 0o755)
	vi.stubEnv('PATH', `${folder}${delimiter}${process.env.PATH ?? ''}`)
}

/** Whether a line is the commit hold's refusal of a committer naming a coding-agent host. */
function isCommitterRefusal(line: string): boolean {
	return /^lot land: commit [0-9a-f]+ committer names a coding-agent host/.test(line)
}

describe('lot land: a lot that holds a merge', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it("1.2 a store lot whose base merge resolved a conflict, origin moved on other files by a commit whose trailer names a coding-agent host -> origin's base merged clean, the merged line, pushed, not refused", () => {
		const { repository, tip } = mergeShapedLot({ message: hostTrailerMessage() })

		const landed = land(repository)

		expect({
			exitCode: landed.exitCode,
			// {commit} is origin's tip at 12 characters, as the rebased line gives it
			merged: landed.lines.includes(mergedLineOf(tip)),
			refused: landed.lines.some((line) => line.includes('names a coding-agent host')),
			pushed: pushedHead(repository),
		}).toEqual({ exitCode: 0, merged: true, refused: false, pushed: headOf(repository) })
	})

	it("1.3 the same landing -> the head before landing an ancestor of the pushed head, land's merge message exactly the template", () => {
		const { repository, head, tip } = mergeShapedLot({ message: hostTrailerMessage() })

		land(repository)

		const pushed = pushedHead(repository)
		expect({
			kept: pushed !== '' && isAncestor({ repository, ancestor: head, of: pushed }),
			holdsTip: pushed !== '' && isAncestor({ repository, ancestor: tip, of: pushed }),
			message:
				pushed === ''
					? ''
					: git({ root: repository.worktree, args: ['log', '-1', '--format=%B', pushed] }).trim(),
		}).toEqual({
			kept: true,
			holdsTip: true,
			message: MERGE_MESSAGE.replace('{role}', MERGE_ROLES.ontoOrigin),
		})
	})

	it('1.5 a lot whose merge of another branch resolved a conflict, behind origin -> merged, not rebased: the pushed head has two parents, the old head its ancestor', () => {
		const { repository, head, tip } = mergeShapedLot({ topic: 'other-branch' })

		const landed = land(repository)

		const pushed = pushedHead(repository)
		expect({
			exitCode: landed.exitCode,
			merged: landed.lines.includes(mergedLineOf(tip)),
			parents:
				pushed === ''
					? 0
					: git({ root: repository.worktree, args: ['rev-list', '--parents', '-n', '1', pushed] })
							.trim()
							.split(' ').length - 1,
			kept: pushed !== '' && isAncestor({ repository, ancestor: head, of: pushed }),
		}).toEqual({ exitCode: 0, merged: true, parents: 2, kept: true })
	})

	it('1.6 a git that fails rev-list --merges, the lot behind origin -> the shape-unread line, exit 1, nothing pushed', () => {
		const repository = landingRepository()
		landOnOrigin({ origin: repository.origin, files: { 'src/other.ts': 'export {}\n' } })
		const head = headOf(repository)
		failMergesList()

		const landed = land(repository)

		vi.unstubAllEnvs()
		expect({
			exitCode: landed.exitCode,
			unread: landed.lines.some((line) =>
				new RegExp(
					`^lot land: the lot's shape against \\S+ cannot be read: .*${SHAPE_ERROR}.*: nothing pushed$`,
				).test(line),
			),
			head: headOf(repository),
			pushed: pushedHead(repository),
		}).toEqual({ exitCode: 1, unread: true, head, pushed: '' })
	})
})

describe('lot land: the commit holds after a move', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it("1.7 land's merge commit refused by the identity hold (the local committer names a coding-agent host) -> reset to the head before, the hold's lines then the moves-undone line, exit 1, nothing pushed", () => {
		const { repository, head } = mergeShapedLot({})
		commitAsHost()

		const landed = land(repository)

		expect({
			exitCode: landed.exitCode,
			held: isCommitterRefusal(landed.lines.at(-2) ?? ''),
			last: landed.lines.at(-1),
			head: headOf(repository),
			pushed: pushedHead(repository),
		}).toEqual({ exitCode: 1, held: true, last: MOVE_UNDONE_LINE, head, pushed: '' })
	})

	it('1.9 a linear store lot behind origin whose local committer names a coding-agent host -> rebased, then the identity hold refuses: reset to the entry head, the moves-undone line, nothing pushed', () => {
		const repository = storeLandingRepository()
		landOnOrigin({ origin: repository.origin, files: { 'src/other.ts': 'export {}\n' } })
		const head = headOf(repository)
		commitAsHost()

		const landed = land(repository)

		expect({
			exitCode: landed.exitCode,
			held: isCommitterRefusal(landed.lines.at(-2) ?? ''),
			last: landed.lines.at(-1),
			head: headOf(repository),
			pushed: pushedHead(repository),
		}).toEqual({ exitCode: 1, held: true, last: MOVE_UNDONE_LINE, head, pushed: '' })
	})
})
