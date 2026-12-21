import { join } from 'node:path'

import { readGit } from '../git.ts'
import { LOT_FILE_PATTERN } from '../worktree/worktree.constants.ts'
import { diffFiles, runDiff } from './review-delta.ts'
import {
	NO_FILE,
	PLAIN_DIFF_OPTIONS,
	REOPEN_DELTA_NEW_FORM as NEW_FORM,
	REOPEN_DELTA_SUPERSEDED_FORM as SUPERSEDED_FORM,
} from './review-rounds.constants.ts'

import type { ReviewDeltaFile } from './review-rounds.types.ts'

/**
 * The files a reopen round's reviewer reads: what changed between the superseded head `head` and the worktree `root`
 * now (RW-1 4.3), sorted by path, the lot declaration left out; git's plain diff, untracked files included.
 */
export function reopenDeltaOf(params: { root: string; head: string }): ReviewDeltaFile[] {
	const { root, head } = params
	const tracked = readGit({
		root,
		args: ['diff', '--name-only', '-z', '--no-renames', head],
	})
		.split('\0')
		.filter(Boolean)
	const untracked = readGit({
		root,
		args: ['ls-files', '--others', '--exclude-standard', '-z'],
	})
		.split('\0')
		.filter(Boolean)
	const files: ReviewDeltaFile[] = []
	for (const path of [...new Set([...tracked, ...untracked])].sort()) {
		if (LOT_FILE_PATTERN.test(path)) continue
		const isNew = untracked.includes(path)
		const text = isNew
			? diffFiles({ cwd: root, left: NO_FILE, right: join(root, path) })
			: runDiff({
					cwd: root,
					args: [
						'--literal-pathspecs',
						'diff',
						...PLAIN_DIFF_OPTIONS,
						'--no-renames',
						head,
						'--',
						path,
					],
				})
		if (text) files.push({ path, form: isNew ? NEW_FORM : SUPERSEDED_FORM, diff: text })
	}
	return files
}
