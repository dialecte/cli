import { dirname, relative, sep } from 'node:path'

import { isAtOrInside, isAtOrInsideReal, realPathOf } from '../file-system.ts'
import { gitEntryKindOf } from '../git-entry.ts'
import { mainCheckoutAt } from '../git.ts'
import { findWorkspace } from '../workspace.ts'
import { listMainCheckouts } from '../worktree/prune-worktrees.ts'

import type { SelectOrchestratorWorkspaceParams } from './orchestrator.types.ts'

/** The workspace inferred from `cwd`, as a real path, never `home` or above it; undefined when nothing tells. */
// dialecte-allow duplicate-read: infers a workspace from a folder; orchestratorWorkspaceMismatch compares a state with the selected one
export function selectOrchestratorWorkspace(
	params: SelectOrchestratorWorkspaceParams,
): string | undefined {
	const folder = realPathOf(params.cwd)
	const repository = countingRepositoryOf({ folder, home: params.home })
	const workspace =
		repository === undefined
			? workspaceOfFolder(folder)
			: (findWorkspace(dirname(repository)) ?? dirname(repository))
	if (workspace === undefined) return undefined
	return isAtOrInsideReal({ path: params.home, folder: workspace }) ? undefined : workspace
}

/**
 * The repositories of the workspace at `root`, as sorted paths from it (`.` the root itself): its child checkouts, and
 * itself when it is a main checkout.
 */
export function workspaceRepositories(params: { root: string }): string[] {
	const { root } = params
	const own = gitEntryKindOf({ root }) === 'folder' ? [root] : []
	return [...own, ...listMainCheckouts(root)].map((path) => pathFromRoot({ root, path })).sort()
}

/** The path from `root` of the main checkout `path` is in; none for one that is not at or inside `root`. */
export function repositoryPathOf(params: { path: string; root: string }): string | undefined {
	const main = repositoryOf(params.path)
	if (main === undefined || !isAtOrInside({ path: main, folder: params.root })) return undefined
	return pathFromRoot({ root: params.root, path: main })
}

/**
 * The repository a caller in `cwd` is in, as a path from the workspace at `root` (one outside it starts with `..`);
 * none in no repository, or in one holding the whole workspace from above.
 */
export function callerRepositoryOf(params: { cwd: string; root: string }): string | undefined {
	const { root } = params
	const main = repositoryOf(params.cwd)
	if (main === undefined) return undefined
	if (main !== root && isAtOrInside({ path: root, folder: main })) return undefined
	return pathFromRoot({ root, path: main })
}

function pathFromRoot(params: { root: string; path: string }): string {
	return relative(params.root, params.path).split(sep).join('/') || '.'
}

/** The main checkout `folder` is in; none for a submodule. */
function repositoryOf(folder: string): string | undefined {
	const main = mainCheckoutAt({ folder, topLevelOnly: false })
	return main !== undefined && gitEntryKindOf({ root: main }) === 'folder' ? main : undefined
}

/** The main checkout `folder` is in that tells a workspace: none for a repository at `home` or above it. */
function countingRepositoryOf(params: { folder: string; home: string }): string | undefined {
	const main = repositoryOf(params.folder)
	if (main === undefined) return undefined
	return isAtOrInsideReal({ path: params.home, folder: main }) ? undefined : main
}

/** For a folder in no repository that counts: the marker at or above it, else itself when it holds repositories. */
function workspaceOfFolder(folder: string): string | undefined {
	return findWorkspace(folder) ?? (listMainCheckouts(folder).length > 0 ? folder : undefined)
}
