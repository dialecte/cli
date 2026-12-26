/**
 * `worktree prune --json`: a committed hand-over folder or a pool left-over that stays names the kind of its keep
 * beside its line. Each case leaves one reason to keep the folder.
 */
import { mkdirSync, realpathSync, renameSync, symlinkSync, utimesSync } from 'node:fs'
import { join } from 'node:path'

import {
	git,
	initializeRepository,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { worktreePruneJsonItemsOf } from '../../test/worktree-prune-items.ts'

import { describe, expect, it } from 'vitest'

import type { ProcessFolder } from '../lib/worktree/worktree.types.ts'

/** The pid of the process a case says works in a folder. */
const AGENT_PID = 4242

/** A workspace, the item its plan must hold, without its keep's kind, and the processes a lister answers. */
type Arranged = {
	workspace: string
	expected: { kind: 'hand-over' | 'pool left-over'; name: string; kept: string }
	processes: ProcessFolder[]
}

/** A hand-over folder of the workspace whose one lot is committed on `main`: nothing keeps it. */
function committedHandover(): { workspace: string; folder: string } {
	const workspace = temporaryFolder('dialecte-prune-folder-')
	const core = initializeRepository({ root: join(workspace, 'core') })
	const head = git({ root: core, args: ['rev-parse', 'HEAD'] }).trim()
	const message = 'docs(changelog): done'
	writeFiles({ root: core, files: { 'CHANGELOG.md': '# Changelog\n' } })
	git({ root: core, args: ['add', 'CHANGELOG.md'] })
	git({ root: core, args: ['commit', '-q', '-m', message] })
	const folder = join(workspace, '_commit-plan', 'done-topic')
	writeFiles({
		root: folder,
		files: {
			'lots.json': JSON.stringify({
				repository: core,
				branch: 'main',
				head,
				lots: [{ paths: ['CHANGELOG.md'], message }],
			}),
			'commit.sh': '#!/bin/sh\n',
			'files.txt': 'CHANGELOG.md\n',
			'files.sha256': '',
			'files.deleted': '',
			'lots.sha256': '',
		},
	})
	return { workspace, folder }
}

/** A `_pool-*` folder of the workspace without a `pool.json`, last written at `writtenAt`. */
function poolFolderWrittenAt(writtenAt: Date): { workspace: string; folder: string } {
	const workspace = temporaryFolder('dialecte-prune-folder-')
	const folder = join(workspace, '.worktrees', '_pool-core-1')
	mkdirSync(folder, { recursive: true })
	utimesSync(folder, writtenAt, writtenAt)
	return { workspace, folder }
}

function handoverReachedThroughALink(): Arranged {
	const { workspace, folder } = committedHandover()
	const target = join(temporaryFolder('dialecte-prune-moved-'), 'done-topic')
	renameSync(folder, target)
	symlinkSync(target, folder)
	const kept = 'a link: prune never removes a link nor what it points to'
	return { workspace, expected: { kind: 'hand-over', name: folder, kept }, processes: [] }
}

function handoverALinkPointsTo(): Arranged {
	const { workspace, folder } = committedHandover()
	const link = join(workspace, 'alias')
	symlinkSync(folder, link)
	const kept = `the link ${link} points to it`
	return { workspace, expected: { kind: 'hand-over', name: folder, kept }, processes: [] }
}

function handoverAProcessWorksIn(): Arranged {
	const { workspace, folder } = committedHandover()
	const kept = `a process works in it: pid ${AGENT_PID}`
	return {
		workspace,
		expected: { kind: 'hand-over', name: folder, kept },
		processes: [{ pid: AGENT_PID, folder: realpathSync(folder) }],
	}
}

function poolFolderJustWritten(): Arranged {
	// whole seconds: a file system keeps them as given
	const writtenAt = new Date(Math.floor(Date.now() / 1000) * 1000)
	const { workspace, folder } = poolFolderWrittenAt(writtenAt)
	const kept = `a park in progress: written at ${writtenAt.toISOString()}, under 30 min ago`
	return { workspace, expected: { kind: 'pool left-over', name: folder, kept }, processes: [] }
}

/** A link to nothing: it is listed and holds no `pool.json`, and reading its date fails. */
function poolLinkToNothing(): Arranged {
	const workspace = temporaryFolder('dialecte-prune-folder-')
	const folder = join(workspace, '.worktrees', '_pool-core-1')
	mkdirSync(join(workspace, '.worktrees'), { recursive: true })
	symlinkSync(join(workspace, 'nothing'), folder)
	const kept = 'its pool.json is written now: a pool entry'
	return { workspace, expected: { kind: 'pool left-over', name: folder, kept }, processes: [] }
}

function oldPoolFolderAProcessWorksIn(): Arranged {
	const { workspace, folder } = poolFolderWrittenAt(new Date(Date.now() - 60 * 60 * 1000))
	const kept = `a process works in it: pid ${AGENT_PID}`
	return {
		workspace,
		expected: { kind: 'pool left-over', name: folder, kept },
		processes: [{ pid: AGENT_PID, folder: realpathSync(folder) }],
	}
}

describe(
	'worktree prune --json: the kind of a keep of a hand-over folder or a pool left-over',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each([
			{
				name: 'a committed hand-over folder reached through a link -> link',
				arrange: handoverReachedThroughALink,
				keepKind: 'link',
			},
			{
				name: 'a committed hand-over folder a link points to -> link',
				arrange: handoverALinkPointsTo,
				keepKind: 'link',
			},
			{
				name: 'a committed hand-over folder a process works in -> inUse',
				arrange: handoverAProcessWorksIn,
				keepKind: 'inUse',
			},
			{
				name: 'a pool folder just written -> inUse',
				arrange: poolFolderJustWritten,
				keepKind: 'inUse',
			},
			{ name: 'a pool link to nothing -> gone', arrange: poolLinkToNothing, keepKind: 'gone' },
			{
				name: 'an old pool folder a process works in -> inUse',
				arrange: oldPoolFolderAProcessWorksIn,
				keepKind: 'inUse',
			},
		])('$name', async ({ arrange, keepKind }) => {
			const { workspace, expected, processes } = arrange()

			const items = await worktreePruneJsonItemsOf({
				workspace,
				scratchRoot: temporaryFolder('dialecte-scratch-root-'),
				listProcesses: function listed() {
					return processes
				},
			})

			expect(items).toEqual([{ ...expected, keepKind }])
		})
	},
)
