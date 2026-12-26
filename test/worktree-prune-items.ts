/** The items of a `worktree prune --json` plan, read whole: every field a kept or offered item is shown with. */
import { runWorktreePrune } from '../src/commands/worktree.ts'

import type { ProcessFolder } from '../src/lib/worktree/worktree.types.ts'

/**
 * `worktree prune --json` over `workspace`: the items of every repository, then the scratch folders and clones, then
 * the pool left-overs, each as printed. The processes are the ones `listProcesses` answers.
 */
export async function worktreePruneJsonItemsOf(params: {
	workspace: string
	/** Where the rehearsal clones and hook folders are looked for: a folder of the case's own. */
	scratchRoot: string
	listProcesses: () => ProcessFolder[] | string
}): Promise<{ kind: string; name: string }[]> {
	const result = await runWorktreePrune({
		argv: ['--root', params.workspace, '--json'],
		cwd: params.workspace,
		scratchRoot: params.scratchRoot,
		isTerminal: false,
		confirm: async function never() {
			return false
		},
		listProcesses: params.listProcesses,
	})
	const plan = JSON.parse(result.output) as {
		repositories: { items: { kind: string; name: string }[] }[]
		scratch: { kind: string; name: string }[]
		poolLeftOver: { kind: string; name: string }[]
	}
	return [
		...plan.repositories.flatMap((repository) => repository.items),
		...plan.scratch,
		...plan.poolLeftOver,
	]
}
