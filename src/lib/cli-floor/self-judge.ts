/**
 * A worktree never judges its own repository: a cli started from a linked worktree of the cli repository refuses to act
 * in any work tree of that same repository, and names the main checkout's build.
 */
import { realPathOf } from '../file-system.ts'
import { mainCheckoutOf } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { workTreeTopOf } from '../review-rounds/worktree-state.ts'
import { SELF_JUDGE_REFUSAL_LINE } from './cli-floor.constants.ts'
import { cliCheckoutOf, startedAsOf } from './cli-floor.ts'

import type { FloorCommand, RunningCli } from './cli-floor.types.ts'

/**
 * The refusal lines of a running cli started from a linked worktree of the cli repository when one of `folders` is in a
 * work tree of that same repository; undefined when allowed (an installed cli, the main checkout's sources or build,
 * another repository, a folder outside any repository).
 */
export function selfJudgeRefusalOf(params: {
	/** The folders the invocation acts in: the cwd, and the repositories and worktrees its words name. */
	folders: readonly string[]
	/** The command guarded, named by the refusal. */
	command: FloorCommand | 'gate'
	running: RunningCli
}): string[] | undefined {
	const { running } = params
	// no started path (`node -e`): nothing to judge, allowed before any file or git read
	if (!running.realPath) return undefined
	const judge = cliCheckoutOf({ running })
	if (judge === undefined) return undefined
	const worktree = realPathOf(judge)
	const judgeMain = mainCheckoutOrNone({ root: worktree })
	if (judgeMain === undefined || judgeMain === worktree) return undefined
	const judged = params.folders.some(function isOfJudgeRepository(folder) {
		return mainCheckoutOfFolder({ folder }) === judgeMain
	})
	if (!judged) return undefined
	return [
		fillMessage({
			template: SELF_JUDGE_REFUSAL_LINE,
			values: {
				command: params.command,
				worktree,
				started: startedAsOf({ running }),
				main: judgeMain,
			},
		}),
	]
}

/** The real path of the main checkout of the work tree `folder` is in; undefined outside every work tree or when git cannot read it. */
function mainCheckoutOfFolder(params: { folder: string }): string | undefined {
	const top = workTreeTopOf(params.folder)
	return top === undefined ? undefined : mainCheckoutOrNone({ root: top })
}

/** The real path of the main checkout of the work tree `root`; undefined when git cannot read it. */
function mainCheckoutOrNone(params: { root: string }): string | undefined {
	try {
		return realPathOf(mainCheckoutOf(params.root))
	} catch {
		return undefined
	}
}
