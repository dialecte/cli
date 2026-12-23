import { join } from 'node:path'

/** The folder of the whole lot folders copied from real lots: events, brief, snapshot states, trimmed to what the readers read. */
export const LOT_RECORDS_FIXTURE = join(import.meta.dirname, 'fixtures', 'lot-records')

/** The worktree the fixtures' check events name (their identity names it too): a neutral path, never made. */
export const LOT_RECORDS_WORKTREE = '/lot-records/worktree'

/** The file of a snapshot's state beside its `round-<n>/` folder. */
export const ROUND_STATE_PATTERN = /^round-([1-9]\d*)\.state$/
