/** Where the record lock of a lot's records lives (D1): one folder per lot, so every writer of its files contends on one lock. */
import { dirname } from 'node:path'

import { ownLotFolderOf } from '../design/design-gate.ts'
import { gitFolderOf, isInWorkTree } from '../git.ts'

/**
 * The folder that holds the record lock of `record`, a record of `worktree`: the lot folder when the verb has found it,
 * else the folder of the lot whose own worktree holds `worktree`, else (a worktree of no lot) the worktree's git
 * folder, where its ledger lives; outside git, the record's own folder, so a record that needs no git is written
 * without it.
 *
 * @intent find the folder of the record lock for a record write
 * @internal
 */
export function lockFolderOf(params: {
	lotFolder?: string
	worktree: string
	record: string
}): string {
	const lotFolder = params.lotFolder ?? ownLotFolderOf({ cwd: params.worktree })
	if (lotFolder !== undefined) return lotFolder
	return isInWorkTree(params.worktree) ? gitFolderOf(params.worktree) : dirname(params.record)
}
