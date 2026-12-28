import type { LotStatusHandoverEntryState } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'

/** What `handWrittenEntry` writes an entry of. */
export type HandWrittenEntryParams = { folder: string; state: LotStatusHandoverEntryState }

/** The part of an entry's JSON the tests read back. */
export type EntryStateRecord = { state: unknown }
