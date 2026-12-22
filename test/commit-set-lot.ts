/**
 * A lot whose brief holds a commit list (P-H): the scoped lot of `scopeGuardLotOf` with its stored brief written again
 * with `lots`, so a hook run in its worktree judges the commit against the list.
 */
import { rmSync } from 'node:fs'

import { writeStoreLot } from './brief-workspace.ts'
import { ENTRIES } from './commit-set-lot.constants.ts'
import { scopeGuardLotOf } from './scope-guard-lot.ts'

import type { ScopeGuardLot } from './scope-guard-lot.types.ts'

/**
 * A lot whose brief holds `entries` (the three above by default; its first commit holds `src/in.ts`, entry a's).
 */
export function commitSetLotOf(
	params: {
		entries?: { paths: string[]; message: string }[]
		dialecte?: Record<string, unknown>
		baseFiles?: Record<string, string>
	} = {},
): ScopeGuardLot {
	const entries = params.entries ?? ENTRIES
	const scope = entries.flatMap((entry) => entry.paths)
	const lot = scopeGuardLotOf({ scope, dialecte: params.dialecte, baseFiles: params.baseFiles })
	rmSync(lot.lotFolder, { recursive: true })
	writeStoreLot({
		workspace: { ...lot.workspace, commit: lot.repository.cut },
		name: lot.name,
		scope,
		branch: lot.branch,
		worktree: lot.worktree,
		repository: lot.root,
		base: { ref: 'main', commit: lot.repository.cut },
		brief: { lots: entries },
	})
	return lot
}
