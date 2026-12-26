/**
 * The way out a refusal over a failed object read offers: restore the permissions, move a damaged object nothing holds,
 * or leave it; never removal. Reads only.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { errorTextOf } from '../error-reason.ts'
import { readEvents } from '../events/read-events.ts'
import { FULL_OBJECT_ID_PATTERN } from '../gate/gate-base.constants.ts'
import { commonGitFolderOf, probeGit, readGit } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import {
	BROKEN_OBJECT_PATTERN,
	DAMAGED_OBJECTS_FOLDER,
	OBJECT_ID_PATTERNS,
	PERMISSION_DENIED_PATTERN,
	STATION_CHECK_LINES,
	UNOPENED_OBJECT_PATTERN,
} from './station-check.constants.ts'
import { STORE_FILES } from './store.constants.ts'

import type { LotEvent } from '../events/event.types.ts'
import type { ObjectRouteParams } from './object-route.types.ts'

/** The line the failed read gets, if any. Never throws: it speaks inside the `catch` of a refusal. */
export function objectRouteLineOf(params: ObjectRouteParams): string | undefined {
	const { problem, lotFolder, root } = params
	if (PERMISSION_DENIED_PATTERN.test(problem)) return STATION_CHECK_LINES.routePermission
	if (!BROKEN_OBJECT_PATTERN.test(problem) || UNOPENED_OBJECT_PATTERN.test(problem))
		return undefined
	if (!lotFolder || !root) return undefined
	try {
		return damagedLineOf({ problem, lotFolder, root })
	} catch {
		return undefined
	}
}

/** The move or leave line of a damaged object a recorded tree of the lot holds. */
function damagedLineOf(params: {
	problem: string
	lotFolder: string
	root: string
}): string | undefined {
	const { problem, lotFolder, root } = params
	const id = objectIdOf(problem)
	if (id === undefined) return undefined
	const common = commonGitFolderOf(root)
	const file = join(common, 'objects', id.slice(0, 2), id.slice(2))
	// throws unless the file is there to move or leave
	readFileSync(file)
	const recorded = recordedTreesOf(lotFolder).some((tree) => treeHolds({ root, tree, id }))
	if (!recorded) return undefined
	const template = isUnreached({ root, id })
		? STATION_CHECK_LINES.routeMove
		: STATION_CHECK_LINES.routeLeave
	const folder = join(common, DAMAGED_OBJECTS_FOLDER)
	return fillMessage({ template, values: { id, file, folder } })
}

function objectIdOf(problem: string): string | undefined {
	for (const pattern of OBJECT_ID_PATTERNS) {
		const match = pattern.exec(problem)
		if (match) return match.slice(1).join('')
	}
	return undefined
}

/** The trees the lot's station starts, station ends and generator runs recorded. */
function recordedTreesOf(lotFolder: string): string[] {
	const { events } = readEvents({ file: join(lotFolder, STORE_FILES.events) })
	const trees = events
		.flatMap(treeValuesOf)
		.filter((value) => typeof value === 'string' && FULL_OBJECT_ID_PATTERN.test(value))
	return [...new Set(trees as string[])]
}

function treeValuesOf(event: LotEvent): unknown[] {
	if (event.kind === 'station.start' || event.kind === 'station.end') return [event.stateTree]
	if (event.kind !== 'step.end') return []
	const { before, after } = (event.generated ?? {}) as { before?: unknown; after?: unknown }
	return [before, after]
}

/** `ls-tree` would stop at a subtree already moved, and never name a second damaged one. */
function treeHolds(params: { root: string; tree: string; id: string }): boolean {
	const { root, tree, id } = params
	if (tree === id) return true
	try {
		return readGit({ root, args: ['rev-list', '--objects', '--missing=print', tree] }).includes(id)
	} catch (error) {
		return errorTextOf(error).includes(id)
	}
}

/**
 * True only when git walked every ref, reflog, worktree HEAD and index without a complaint and met `id` in none; a walk
 * git could not finish cleanly cannot tell.
 */
function isUnreached(params: { root: string; id: string }): boolean {
	const walked = probeGit({
		root: params.root,
		args: ['rev-list', '--objects', '--all', '--indexed-objects', '--reflog'],
		clean: true,
	})
	return 'yes' in walked && !walked.yes.includes(params.id)
}
