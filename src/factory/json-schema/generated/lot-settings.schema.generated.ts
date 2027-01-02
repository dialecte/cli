// Generated from lot-settings.schema.json by npm run schema:generate. Do not edit.

/** The answer of lot settings --json */
export type LotSettings = LotSettingsJson

/** The two settings records of a lot; no personal hash. */
export type LotSettingsJson = {
	schema: 1
	lot: string
	repository: readonly LotSettingsRepositoryRecord[]
	personal: readonly LotSettingsPersonalChange[]
	personalUnreadable: number
}

/** A personal record as shown: changed or not against the one before it. */
export type LotSettingsPersonalChange = {
	at: string
	op: 'pin' | 'run' | 'repin'
	run?: string
	changed: boolean
}

/** One line of a lot's personal records, kept on this machine: in no output. */
export type LotSettingsPersonalRecord = {
	schema: 1
	at: string
	op: 'pin' | 'run' | 'repin'
	run?: string
	personal: string
}

/** The settings pinned at a lot's start. */
export type LotSettingsPinRecord = {
	schema: 1
	at: string
	op: 'pin'
	code: string
	profiles: string
	policy: string | null
}

/** The settings a person pinned anew. */
export type LotSettingsRepinRecord = {
	schema: 1
	at: string
	op: 'repin'
	by: string
	reason: string
	code: string
	profiles: string
	policy: string | null
}

/** One line of a lot folder's settings records. */
export type LotSettingsRepositoryRecord =
	| LotSettingsPinRecord
	| LotSettingsRunRecord
	| LotSettingsRepinRecord

/** The settings of a station start. */
export type LotSettingsRunRecord = {
	schema: 1
	at: string
	op: 'run'
	run: string
	code: string
	profiles: string
	policy: string | null
}
