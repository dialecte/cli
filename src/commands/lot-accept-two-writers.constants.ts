import { LOT_DECLARATION_LINES } from './lot.constants.ts'

/** The entries a person's line and the lane's lines carry in the lot file the rows write. */
export const PERSON_CASE = 'src/other.test.ts::other > a person signed this'
export const KEPT_CASE = 'src/kept.test.ts::kept > stays'
export const REMOVED_CASE = 'src/removed.test.ts::removed > goes'
export const LINKED_CASE = 'src/linked.test.ts::linked > never written'
export const ENTRY_REASON = 'a reason'

/** How long the held child keeps the record lock before it writes its line and frees it. */
export const AGENT_HOLD_MS = 4_000
export const REMOVE_HOLD_MS = 1_500

/**
 * The hold of the refused-write rows: the bad lot.json lands only after the verb's pre-lock listing, which must end
 * within it, and before the verb's 10 s lock wait runs out. A timing margin: the lock shows no waiter to react to.
 */
export const UNREADABLE_HOLD_MS = 8_000
/** Past the vitest listing a person accept makes before its write, so the verb meets the held lock. */
export const PERSON_HOLD_MS = 9_000

/** The accept store inside the lot's folder. */
export const ACCEPT_STORE_FILE = 'accepts.jsonl'

/** What a writer leaves in `lot.json` while the verb waits for the lock: a file the verb refuses to rewrite. */
export const UNREADABLE_LOT_FILES = [
	{
		name: 'no JSON',
		written: 'this is not json',
		refusalStart: LOT_DECLARATION_LINES.notJson.split('({')[0],
	},
	{
		name: 'no object',
		written: '[1, 2]\n',
		refusalStart: LOT_DECLARATION_LINES.noObject.split('({')[0],
	},
]
