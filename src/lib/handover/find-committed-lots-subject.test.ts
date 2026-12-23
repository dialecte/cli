/**
 * The hand-over and the subject git records. `findCommittedLots` on a merge lot: the lot's subject is the subject
 * git records for the text the hand-over commits (its message, trimmed), the whole first paragraph, so a lot is
 * found as its own commit. `commitLots` on a plain lot: the commit holds that same text and a newline.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createFakeClock } from '../../../test/fake-clock.ts'
import {
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { commitLots } from './commit-lots.ts'
import { findCommittedLots } from './find-committed-lots.ts'

import { describe, expect, it } from 'vitest'

import type { CommittedLots } from './handover.types.ts'

type SubjectRow = {
	title: string
	/** The lot's message as the hand-over recorded it. */
	message: string
	/** The text the hand-over commits for it: the message, trimmed, and a final newline. */
	committed: string
}

/** A repository whose `main` holds a merge commit of a branch, its message `committed`; the lot found, or not. */
function findMergeLot(params: { message: string; committed: string }): {
	found: CommittedLots
	merge: string
} {
	const root = createScratchRepository()
	const head = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
	git({ root, args: ['checkout', '-q', '-b', 'feat/x'] })
	writeFiles({ root, files: { 'x.txt': 'x\n' } })
	git({ root, args: ['add', '-A'] })
	git({ root, args: ['commit', '-q', '-m', 'feat: x'] })
	const tip = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
	git({ root, args: ['checkout', '-q', 'main'] })
	const tree = git({ root, args: ['merge-tree', '--write-tree', head, tip] })
		.split('\n')[0]
		.trim()
	const messageFile = join(temporaryFolder('dialecte-merge-message-'), 'MSG')
	writeFileSync(messageFile, params.committed)
	const merge = git({
		root,
		args: ['commit-tree', tree, '-p', head, '-p', tip, '-F', messageFile],
	}).trim()
	git({ root, args: ['update-ref', 'refs/heads/main', merge] })
	const found = findCommittedLots({
		root,
		head,
		tip: 'HEAD',
		lots: [
			{
				message: params.message,
				files: [],
				deletedFiles: [],
				merge: { branch: 'feat/x', tip, tree, onTree: tree, conflicts: [], resolutions: [] },
			},
		],
	})
	return { found, merge }
}

describe('findCommittedLots - a merge lot and the subject git records', () => {
	it.each<SubjectRow>([
		{
			title: 'a two-line first paragraph (H8) -> found as its own commit',
			message: 'feat: a\nmore\n\nbody',
			committed: 'feat: a\nmore\n\nbody\n',
		},
		{
			title: 'a message starting with spaces (H8) -> found as its own commit',
			message: '  feat: a\n\nbody',
			committed: 'feat: a\n\nbody\n',
		},
	])('$title', ({ message, committed }) => {
		const { found, merge } = findMergeLot({ message, committed })

		expect(found).toEqual({ commits: [merge] })
	})
})

describe('commitLots - a hand-over lot and the message git records', { timeout: 30_000 }, () => {
	it('a message starting with spaces and holding a body -> the commit holds the message trimmed and a newline, found as its own commit', async () => {
		const message = '  feat: a\n\nbody\n'
		const root = createScratchRepository()
		const head = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
		writeFiles({ root, files: { 'a.txt': 'a\n' } })

		const commits = await commitLots({
			root,
			lots: [{ message, files: ['a.txt'], deletedFiles: [] }],
			commits: [],
			write: () => undefined,
			clock: createFakeClock(),
		})

		expect(git({ root, args: ['log', '-1', '--format=%B'] }).replace(/\n$/, '')).toBe(
			'feat: a\n\nbody\n',
		)
		expect(
			findCommittedLots({
				root,
				head,
				tip: 'HEAD',
				lots: [{ message, files: ['a.txt'], deletedFiles: [] }],
			}),
		).toEqual({ commits })
	})
})
