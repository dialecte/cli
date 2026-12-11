/** The commit-first lines as their constants fill them, for the tests of every verb that holds the precondition. */
import { fillMessage } from '../src/lib/knowledge/standard/fill-message.ts'
import {
	COMMIT_FIRST_LINES,
	COMMIT_FIRST_PRINT_SUFFIX,
	COMMIT_FIRST_VERBS,
} from '../src/lib/worktree/uncommitted.constants.ts'

import type { CommitFirstVerb } from '../src/lib/worktree/uncommitted.types.ts'

/** The verb's re-run command for `lot`, with the print suffix when the invocation held `--print`. */
function rerunOf(params: { verb: CommitFirstVerb; lot: string; print?: boolean }): string {
	const rerun = fillMessage({
		template: COMMIT_FIRST_VERBS[params.verb].rerun,
		values: { lot: params.lot },
	})
	return params.print === true ? `${rerun}${COMMIT_FIRST_PRINT_SUFFIX}` : rerun
}

/** The refusal line of `verb` for the sorted `paths` of `lot`. */
export function commitFirstLineFor(params: {
	verb: CommitFirstVerb
	lot: string
	paths: string[]
	print?: boolean
}): string {
	return fillMessage({
		template: COMMIT_FIRST_LINES.uncommitted,
		values: {
			verb: params.verb,
			lot: params.lot,
			paths: params.paths.join(', '),
			rerun: rerunOf(params),
			outcome: COMMIT_FIRST_VERBS[params.verb].outcome,
		},
	})
}

/** The line of `verb` when git cannot read the worktree of `lot`. */
export function unreadableLineFor(params: {
	verb: CommitFirstVerb
	lot: string
	print?: boolean
}): string {
	return fillMessage({
		template: COMMIT_FIRST_LINES.unreadable,
		values: {
			verb: params.verb,
			lot: params.lot,
			rerun: rerunOf(params),
			outcome: COMMIT_FIRST_VERBS[params.verb].outcome,
		},
	})
}

/** The reason fragment for the sorted `paths` of `lot`. */
export function commitFirstReasonFor(params: { lot: string; paths: string[] }): string {
	return fillMessage({
		template: COMMIT_FIRST_LINES.uncommittedReason,
		values: { lot: params.lot, paths: params.paths.join(', ') },
	})
}

/** The reason fragment when git cannot read the worktree of `lot`. */
export function unreadableReasonFor(params: { lot: string }): string {
	return fillMessage({
		template: COMMIT_FIRST_LINES.unreadableReason,
		values: { lot: params.lot },
	})
}
