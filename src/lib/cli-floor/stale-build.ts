/**
 * A stale build judges nothing: a built cli in a git checkout of the cli, whose stamped commit no longer holds the
 * checkout's build sources, is refused whatever repository it acts on. An installed cli and a run from the sources
 * are never stale. Trees are compared, not commits: a merge of documents only leaves the build current.
 */
import { SHORT_SHA_LENGTH } from '../gate-records/gate-records.constants.ts'
import { readHeadOrNone, tryReadGit } from '../git.ts'
import { HOOK_JUDGE_VARIABLE } from '../hook-judge.constants.ts'
import { BUILD_SOURCES } from '../judge/judge.constants.ts'
import { runningJudge } from '../judge/running-judge.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { STALE_BUILD_REFUSAL_LINE, UNKNOWN_BUILD_COMMIT } from './cli-floor.constants.ts'
import { cliCheckoutOf } from './running-cli.ts'

import type { GuardedCommand, RunningCli } from './cli-floor.types.ts'

/**
 * The refusal lines of a stale build; undefined when allowed. The judge is asked first: this is the door where a
 * source run reads its own facts.
 *
 * @intent refuse a build whose checkout has moved on, naming the routes out
 * @internal
 */
export function staleBuildRefusalOf(params: {
	/** The command guarded, named by the refusal. */
	command: GuardedCommand
	running: RunningCli
}): string[] | undefined {
	const judge = runningJudge()
	if (judge.from !== 'build') return undefined
	const checkout = cliCheckoutOf({ running: params.running })
	if (checkout === undefined || holdsBuildSources({ checkout, commit: judge.commit }))
		return undefined
	const values = {
		command: params.command,
		checkout,
		built: namedCommitOf(judge.commit),
		head: namedCommitOf(readHeadOrNone(checkout) ?? null),
		judgeVariable: HOOK_JUDGE_VARIABLE,
	}
	return [fillMessage({ template: STALE_BUILD_REFUSAL_LINE, values })]
}

/** Whether HEAD holds the build sources as `commit` does; false when git does not hold the commit. */
function holdsBuildSources(params: { checkout: string; commit: string | null }): boolean {
	const { checkout, commit } = params
	if (commit === null) return false
	const objects = ['HEAD', commit].flatMap((revision) =>
		BUILD_SOURCES.map((path) => `${revision}:${path}`),
	)
	const names = tryReadGit({ root: checkout, args: ['rev-parse', ...objects] })
		?.trim()
		.split('\n')
	if (names === undefined) return false
	const built = names.slice(BUILD_SOURCES.length)
	return built.every((name, index) => name === names[index])
}

/** A commit as the refusal names it. */
function namedCommitOf(commit: string | null): string {
	return commit?.slice(0, SHORT_SHA_LENGTH) ?? UNKNOWN_BUILD_COMMIT
}
