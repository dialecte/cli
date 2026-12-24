import type { ScopeChange } from '../../factory/json-schema/generated/scope-change.schema.generated.ts'

/**
 * What a scope change does: narrows the lot's scope (`drop`), widens it (`add`), or takes back exactly what the add
 * before it appended (`undo`, when a lot met the add once it was written).
 */
export type ScopeChangeOp = ScopeChange['op']

/** The changes of a lot folder in file order, and how many lines did not read as one. */
export type ScopeChanges = {
	changes: ScopeChange[]
	unreadable: number
}
