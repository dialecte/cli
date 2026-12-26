/** The card's `not checked` rows data: the station events holding `unchecked`, read through `readEvents` (file reads only). */
import { join } from 'node:path'

import { lotFolderOf } from '../store/lot-folder.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { STATION_PHASE_BY_KIND, UNCHECKED_EVENT_FIELDS } from './events.constants.ts'
import { readEvents } from './read-events.ts'

import type { LotEvent } from './event.types.ts'
import type { UncheckedStation } from './unchecked-stations.types.ts'

/** The station event as a row's data; none for an event that was checked, or one of another kind. */
function uncheckedStationOf(event: LotEvent): UncheckedStation[] {
	const phase = STATION_PHASE_BY_KIND.get(event.kind)
	const [station, run, reason] = UNCHECKED_EVENT_FIELDS.map((field) => event[field])
	if (phase === undefined || typeof reason !== 'string') return []
	if (typeof station !== 'string' || typeof run !== 'string') return []
	return [{ station, phase, run, reason }]
}

/**
 * The station events of a lot folder's `events.jsonl` recorded with `unchecked`, in the order they are written; a
 * damaged or torn line is skipped. Empty for a folder that is no lot folder.
 */
export function readUncheckedStations(params: { folder: string }): UncheckedStation[] {
	const lotFolder = lotFolderOf({ folder: params.folder })
	if (lotFolder === undefined) return []
	const { events } = readEvents({ file: join(lotFolder, STORE_FILES.events) })
	return events.flatMap(uncheckedStationOf)
}
