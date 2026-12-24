/**
 * A lot whose brief holds a commit list (P-H): the scoped lot of `scopeGuardLotOf` with its stored brief written again
 * with `lots`, so a hook run in its worktree judges the commit against the list.
 */
import { rmSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'

import { writeStoreLot } from './brief-workspace.ts'
import { ENTRIES } from './commit-set-lot.constants.ts'
import { scopeGuardLotOf } from './scope-guard-lot.ts'
import { startLiveHandoverRun } from './scoped-hook-package.ts'
import { git, temporaryFolder } from './scratch-repository.ts'

import type { CommandResult } from '../src/lib/command-result.types.ts'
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

/**
 * A hand-over run alive in the lot's worktree: the lock and the run marker are written in the worktree's own git
 * folder (`startLiveHandoverRun` writes below `<root>/.git`, a file in a linked worktree, so it is handed a folder whose
 * `.git` is a link to that git folder). The marker names this process with its start time, or `marker` as written. The
 * hand-over folder.
 */
export function startHandoverRunIn(
	lot: ScopeGuardLot,
	marker?: { pid: number; startTime?: string },
): string {
	const gitFolder = git({
		root: lot.worktree,
		args: ['rev-parse', '--path-format=absolute', '--git-dir'],
	}).trim()
	const frame = temporaryFolder('dialecte-handover-frame-')
	symlinkSync(gitFolder, join(frame, '.git'))
	return startLiveHandoverRun({ root: frame, marker })
}

/** The commit-set line of a hook run, as `<status>: <reason>`; undefined when the run printed none. */
export function commitSetLineOf(result: CommandResult): string | undefined {
	for (const line of result.output.split('\n')) {
		const match = /^(ok|skip|FAIL) +commit-set +(.*)$/.exec(line)
		if (match) return `${match[1]}: ${match[2]}`
	}
	return undefined
}

/** A hook run's exit and its commit-set line. */
export function lineViewOf(result: CommandResult): { exitCode: number; line: string | undefined } {
	return { exitCode: result.exitCode, line: commitSetLineOf(result) }
}
