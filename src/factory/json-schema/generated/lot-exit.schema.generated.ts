// Generated from lot-exit.schema.json by npm run schema:generate. Do not edit.

/** An exit of the lot verbs and of the cli floor of lot, tdd and handover under --json */
export type LotExit = LotExitDamaged | LotExitError | LotExitUsage

/** A damaged lot: its folder's name, the reason and the stop to run (exit 6). */
export type LotExitDamaged = {
	schema: LotExitVersion
	lot: string
	state: 'damaged'
	reason: string
	next: string
}

/** A refusal (exit 2) or the failure of a verb after its record was written (exit 1). */
export type LotExitError = {
	schema: LotExitVersion
	error: string
	next: null
}

/** A usage error (exit 2): the reason's first line and the usage. */
export type LotExitUsage = {
	schema: LotExitVersion
	error: string
	usage: string
	next: null
}

export type LotExitVersion = 1
