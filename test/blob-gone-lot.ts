/** A store lot whose base commit lists a `package.json` that declares a shared area and whose blob git cannot read. */
import { realpathSync } from 'node:fs'
import { join } from 'node:path'

import { BLOB_GONE_MANIFEST } from './blob-gone-lot.constants.ts'
import { deleteBlobObject } from './blob-gone.ts'
import { createBriefWorkspace, writeStoreLot } from './brief-workspace.ts'
import { DESIGN_PATH, DESIGN_TEXT } from './design-workspace.constants.ts'
import { design, isolateTemporaryFolders, saveReadyVerdict } from './design-workspace.ts'
import { STATION_LOT } from './lot-station-workspace.constants.ts'
import { addWorktreeFolder } from './lot-stores.ts'
import { commitFiles } from './rules-lot-worktree.ts'
import { git, temporaryFolder, writeFiles } from './scratch-repository.ts'

import type { BlobGoneLot } from './blob-gone-lot.types.ts'
import type { DesignLot } from './design-workspace.types.ts'

/**
 * A store lot (scope `src/`) in a repository whose main holds `package.json` declaring `BLOB_GONE_GLOB`; its identity's
 * base is that commit, whose `package.json` blob is deleted last. With `worktree: 'real'` the lot's worktree is a real
 * git worktree at that commit (made before the blob went), with `'gone'` the identity names a worktree that does not exist.
 */
export function blobGoneLot(params: { worktree: 'real' | 'gone' }): BlobGoneLot {
	const workspace = createBriefWorkspace()
	const { repository } = workspace
	commitFiles({
		root: repository,
		files: { 'package.json': BLOB_GONE_MANIFEST },
		message: 'chore: declare the shared area',
	})
	const base = git({ root: repository, args: ['rev-parse', 'HEAD'] }).trim()
	const worktree =
		params.worktree === 'real'
			? addWorktreeFolder({ workspace, folderName: STATION_LOT })
			: join(workspace.workspace, '.worktrees', STATION_LOT)
	const lotFolder = writeStoreLot({
		workspace,
		name: STATION_LOT,
		scope: ['src/'],
		worktree,
		repository,
		base: { ref: 'main', commit: base },
	})
	deleteBlobObject({ root: repository, commit: base, path: 'package.json' })
	return { repository, worktree, lotFolder, name: STATION_LOT, base }
}

/**
 * The lot for the `lot design` verbs: the design recorded and a READY review beside it (both made while the base was
 * still readable), then the base's `package.json` blob deleted. The lot's worktree is gone, so the verbs read its
 * recorded base in the repository; `base` is that commit.
 */
export function blobGoneDesignLot(): DesignLot & { base: string } {
	const workspace = createBriefWorkspace()
	const { repository } = workspace
	commitFiles({
		root: repository,
		files: { 'package.json': BLOB_GONE_MANIFEST },
		message: 'chore: declare the shared area',
	})
	const base = git({ root: repository, args: ['rev-parse', 'HEAD'] }).trim()
	const worktree = join(workspace.workspace, '.worktrees', STATION_LOT)
	const lotFolder = writeStoreLot({
		workspace,
		name: STATION_LOT,
		scope: ['src/'],
		branch: 'feat/subscribe',
		worktree,
		repository,
		base: { ref: 'main', commit: base },
	})
	// a folder outside the design's, made before the temporary folders are isolated: no scratch file
	const reviewFolder = realpathSync(temporaryFolder('design-review-'))
	writeFiles({ root: repository, files: { [DESIGN_PATH]: DESIGN_TEXT } })
	const lot: DesignLot & { base: string } = {
		base,
		workspace,
		name: STATION_LOT,
		lotFolder,
		cwd: repository,
		eventsFile: join(lotFolder, 'events.jsonl'),
		worktree,
		inWorktree: false,
		designFile: realpathSync(join(repository, DESIGN_PATH)),
		reviewFolder,
		isolated: isolateTemporaryFolders(),
	}
	design({ lot, words: ['--from', lot.designFile] })
	saveReadyVerdict({ designFile: lot.designFile })
	deleteBlobObject({ root: repository, commit: base, path: 'package.json' })
	return lot
}
