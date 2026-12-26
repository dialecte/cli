/** Which commits a lot's landing carries by their change: a commit the rebase at land replaced is no loss. */
import { probeGit } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import {
	LOST_WORK_SUBJECTS,
	LOST_WORK_TEXTS,
	PATCH_EQUIVALENT_MARK,
} from './lost-work.constants.ts'
import { changeIdsOf } from './lost-work.ts'

import type { LandedChangesRead } from './deletion-decision.types.ts'
import type { LandedFact } from './landed-record.types.ts'

/**
 * The commits whose change the landed tip holds, line numbers ignored and whitespace kept: a landed commit carries the
 * same change and replaying the commit on that one's parent gives exactly its tree. None for a landing proven by the
 * tree, or without a held landed tip.
 *
 * @intent tell a commit the landing replaced from work that never landed
 * @internal
 */
export function landedChangesOf(params: {
	/** The repository (any of its worktrees: refs are shared). */
	root: string
	/** The lot's settled landed fact, its tip held; undefined when it has none. */
	landing: LandedFact | undefined
	/** The commits asked about (full ids). */
	commits: readonly string[]
}): LandedChangesRead {
	const { root, landing } = params
	if (landing === undefined || (landing.how !== 'host' && landing.how !== 'ancestor'))
		return { landed: [] }
	const landed: string[] = []
	for (const commit of params.commits) {
		// git's patch id names the landed commits with the same change, line numbers and whitespace ignored
		const probe = probeGit({
			root,
			args: [
				'rev-list',
				'--cherry-mark',
				'--left-only',
				'--no-merges',
				`${landing.tip}...${commit}`,
			],
		})
		if ('failed' in probe) return unreadLandingOf({ commit, read: probe.read })
		const equivalents = ('yes' in probe ? probe.yes.split('\n') : [])
			.filter((line) => line.startsWith(PATCH_EQUIVALENT_MARK))
			.map((line) => line.slice(PATCH_EQUIVALENT_MARK.length))
		const held = holdsChangeOf({ root, commit, equivalents })
		if (typeof held !== 'boolean') return unreadLandingOf({ commit, read: held.read })
		if (held) landed.push(commit)
	}
	return { landed }
}

/** The landed change of `commit` unread: `read` failed. */
function unreadLandingOf(params: { commit: string; read: string }): LandedChangesRead {
	const { commit, read } = params
	const what = fillMessage({ template: LOST_WORK_SUBJECTS.landed, values: { commit } })
	const why = fillMessage({ template: LOST_WORK_TEXTS.unread, values: { what, read } })
	return { unread: { why, kind: 'failed' } }
}

/** Whether one of `equivalents` carries the change of `commit`, whitespace kept, at the same place; or the read failed. */
function holdsChangeOf(params: {
	root: string
	commit: string
	equivalents: readonly string[]
}): boolean | { read: string } {
	const { root, commit, equivalents } = params
	if (equivalents.length === 0) return false
	const ids = changeIdsOf({ root, commits: [commit, ...equivalents], lineNumbers: false })
	const own = ids.get(commit)
	if (own === undefined) return false
	for (const equivalent of equivalents) {
		if (ids.get(equivalent) !== own) continue
		// one edit made in two identical blocks reads one id: only the replay tells which of them landed
		const replayed = replaysAsOf({ root, commit, landed: equivalent })
		if (replayed !== false) return replayed
	}
	return false
}

/**
 * Whether replaying `commit` on the parent of `landed` gives exactly the tree of `landed` (a conflict does not); the
 * read that failed, a git without `merge-tree --merge-base` among them.
 */
function replaysAsOf(params: {
	root: string
	commit: string
	landed: string
}): boolean | { read: string } {
	const { root, commit, landed } = params
	const replay = probeGit({
		root,
		args: ['merge-tree', '--write-tree', `--merge-base=${commit}^`, `${landed}^`, commit],
		noExit: [1],
	})
	if ('failed' in replay) return { read: replay.read }
	if ('no' in replay) return false
	const tree = probeGit({ root, args: ['rev-parse', '--verify', '--quiet', `${landed}^{tree}`] })
	if (!('yes' in tree)) return { read: 'failed' in tree ? tree.read : `${landed}^{tree}` }
	return replay.yes.split('\n')[0] === tree.yes.trim()
}
