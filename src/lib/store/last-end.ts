/**
 * The one reader of a lot's last station end: the end and whether git still holds the tree it recorded. A tree that is
 * not recorded, or that git says it does not hold, whole or in part, is lost; a read git cannot make throws.
 */
import { join } from 'node:path'

import { readEvents } from '../events/read-events.ts'
import { FULL_OBJECT_ID_PATTERN } from '../gate/gate-base.constants.ts'
import { probeGit } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { LAST_END_LINES } from './station-check.constants.ts'
import { STORE_FILES } from './store.constants.ts'

import type { LotEvent } from '../events/event.types.ts'
import type { HeldTree, LastEnd } from './last-end.types.ts'

/** The last station end of the lot, and whether git still holds the tree it recorded. */
export function readLastEnd(params: { lotFolder: string; worktree: string }): LastEnd {
	const { events, damaged } = readEvents({ file: join(params.lotFolder, STORE_FILES.events) })
	const index = events.map((event) => event.kind).lastIndexOf('station.end')
	const end = events[index]
	if (end === undefined) return { kind: 'none', damaged }
	return {
		kind: 'end',
		end,
		tree: endTreeOf({ worktree: params.worktree, end }),
		later: events.slice(index + 1),
		earlierCount: events.some(recordsLedgerEntry),
		damaged,
	}
}

/** Why the damaged lines of the events leave a check unsettled; undefined when there is none. */
export function damagedReasonOf(params: { damaged: number }): string | undefined {
	if (params.damaged === 0) return undefined
	return fillMessage({
		template: LAST_END_LINES.damagedEvents,
		values: { count: String(params.damaged) },
	})
}

/**
 * Whether git holds the tree `tree` of the repository at `root`, its subtrees included (blobs are not asked for); a
 * value that is no object id is held by no repository. Throws, naming the read and git's words, when git cannot tell.
 */
export function heldTreeOf(params: { root: string; tree: string }): HeldTree {
	const { root, tree } = params
	if (!FULL_OBJECT_ID_PATTERN.test(tree)) return { lost: true }
	// the root first: before git 2.45 the walk below dies on a missing starting object
	const found = readObjects({ root, args: ['cat-file', '--batch-check'], input: `${tree}\n` })
	if (found.trim().split(' ')[1] !== 'tree') return { lost: true }
	const walked = readObjects({
		root,
		args: ['rev-list', '--objects', '--missing=print', '--filter=blob:none', tree],
	})
	// a `?<id>` line names an object the tree needs and git does not hold
	const missing = walked.split('\n').some((line) => line.startsWith('?'))
	return missing ? { lost: true } : { held: tree }
}

/** The output of a read of objects git made cleanly; throws with the read and git's words. */
function readObjects(params: { root: string; args: string[]; input?: string }): string {
	// no `noExit`: every status but 0 is a failed read
	const answer = probeGit({ ...params, clean: true })
	if ('yes' in answer) return answer.yes
	throw new Error('failed' in answer ? answer.read : params.args.join(' '))
}

/** The tree the end recorded, held by git, else why it is lost. */
function endTreeOf(params: {
	worktree: string
	end: LotEvent
}): { held: string } | { lost: string } {
	const { end } = params
	const values = { run: String(end.run), at: end.at }
	if (typeof end.stateTree !== 'string')
		return { lost: fillMessage({ template: LAST_END_LINES.noTree, values }) }
	const tree = heldTreeOf({ root: params.worktree, tree: end.stateTree })
	return 'held' in tree
		? tree
		: { lost: fillMessage({ template: LAST_END_LINES.treeGone, values }) }
}

/** True for a station end that recorded one ledger entry or more. */
function recordsLedgerEntry(event: LotEvent): boolean {
	return (
		event.kind === 'station.end' &&
		typeof event.ledgerEntries === 'number' &&
		event.ledgerEntries > 0
	)
}
