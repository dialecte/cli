import type { STATION_COUNT_FIELDS } from './station-event.constants.ts'

/** The step, round and attempt an end is read at: each a number, and only the fields that hold one. */
export type PairedKey = Partial<Record<(typeof STATION_COUNT_FIELDS)[number], number>>
