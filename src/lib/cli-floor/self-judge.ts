/**
 * A worktree never judges its own repository: a cli started from a linked worktree of the cli repository refuses to act
 * in any work tree of that same repository, and names the main checkout's build.
 */
import { gitEntryKindOf } from '../git-entry.ts'
import { mainCheckoutAt } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { SELF_JUDGE_REFUSAL_LINE, SELF_JUDGE_UNREADABLE_LINE } from './cli-floor.constants.ts'
import { cliCheckoutOf, startedAsOf } from './running-cli.ts'

import type { GuardedCommand, RunningCli } from './cli-floor.types.ts'

/**
 * The refusal lines of a running cli started from a linked worktree of the cli repository when one of `folders` is in a
 * work tree of that same repository; undefined when allowed (an installed cli, the main checkout's sources or build,
 * another repository, a folder outside any repository). The main checkout is told by its `.git` folder, with no git
 * process; a linked worktree whose main checkout git cannot read is refused whatever the folders.
 */
export function selfJudgeRefusalOf(params: {
	/** The folders the invocation acts in: the cwd, and the repositories and worktrees its words name. */
	folders: readonly string[]
	/** The command guarded, named by the refusal. */
	command: GuardedCommand
	running: RunningCli
}): string[] | undefined {
	const { running, command } = params
	const judge = cliCheckoutOf({ running })
	if (judge === undefined || gitEntryKindOf({ root: judge }) !== 'file') return undefined
	const values = { command, worktree: judge, started: startedAsOf({ running }) }
	const judgeMain = mainCheckoutAt({ folder: judge, topLevelOnly: false })
	if (judgeMain === undefined)
		return [fillMessage({ template: SELF_JUDGE_UNREADABLE_LINE, values })]
	const judged = params.folders.some(function isOfJudgeRepository(folder) {
		return mainCheckoutAt({ folder, topLevelOnly: false }) === judgeMain
	})
	if (!judged) return undefined
	return [
		fillMessage({ template: SELF_JUDGE_REFUSAL_LINE, values: { ...values, main: judgeMain } }),
	]
}
