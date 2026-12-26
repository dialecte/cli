import { firstLineOf } from '../error-reason.ts'
import { computeStateHash } from '../gate-records/state-hash.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { TREE_MOVED_LINES } from './tree-moved.constants.ts'

/** The tree-moved line of `verb`, which judged the state `start` and finds the tree at `now`. */
export function treeMovedLineOf(params: { verb: string; start: string; now: string }): string {
	return fillMessage({ template: TREE_MOVED_LINES.moved, values: params })
}

/**
 * The unreadable-tree line of `verb`, whose read of the tree failed with `error`: its first line is the reason. A
 * pattern that does not compile (`SyntaxError`) fails again, so its line says to repair the setting.
 */
function unreadableLineOf(params: { verb: string; error: unknown }): string {
	const unparsable = params.error instanceof SyntaxError
	return fillMessage({
		template: unparsable ? TREE_MOVED_LINES.unparsable : TREE_MOVED_LINES.unreadable,
		values: { verb: params.verb, reason: firstLineOf(params.error) },
	})
}

/**
 * Runs a read of the tree that git may fail: its value, or the unreadable-tree line of `verb` when it fails, so the
 * run refuses with a route instead of throwing.
 *
 * @intent read the tree, answering the unreadable-tree line when git fails
 * @internal
 */
export function readTreeOrUnreadable<Value>(params: {
	verb: string
	read: () => Value
}): { value: Value } | { unreadable: string } {
	try {
		return { value: params.read() }
	} catch (error) {
		return { unreadable: unreadableLineOf({ verb: params.verb, error }) }
	}
}

/**
 * The refusal of a run whose tree is no longer the state `start` it judged (or whose state cannot be read to tell);
 * undefined while the tree is that state. A run that could not read a state at its start (`start` null) judges nothing
 * to compare.
 *
 * @intent refuse to record a run whose tree moved while it ran
 * @internal
 */
export function treeMovedRefusalOf(params: {
	root: string
	start: string | null
	verb: string
}): { kind: 'moved' | 'unreadable'; line: string } | undefined {
	if (params.start === null) return undefined
	const read = readTreeOrUnreadable({
		verb: params.verb,
		read: () => computeStateHash(params.root),
	})
	if ('unreadable' in read) return { kind: 'unreadable', line: read.unreadable }
	const now = read.value
	if (now === params.start) return undefined
	return {
		kind: 'moved',
		line: treeMovedLineOf({ verb: params.verb, start: params.start, now }),
	}
}
