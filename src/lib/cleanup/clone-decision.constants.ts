import type { CloneKeep } from './clone-decision.types.ts'
import type { KeepKind } from './keep.types.ts'

/** The states of a registry entry whose hand-over folder's clones belong to its lot: a done hand-over. */
export const OWNING_ENTRY_STATES: readonly string[] = ['committed', 'abandoned']

/** The kind each clone keep names; an `unknown` with a `pid` still runs, which `cloneKindOf` reads first. */
export const CLONE_KEEP_KINDS: Readonly<Record<CloneKeep['tag'], KeepKind>> = {
	link: 'link',
	unreadable: 'unread',
	kept: 'lot',
	alive: 'inUse',
	process: 'inUse',
	processesUnknown: 'processesUnknown',
	unknown: 'unread',
}
