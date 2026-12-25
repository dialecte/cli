/**
 * The walk's order as land and approve evidence (NXT-1 D4): a lot whose first station start the order check accepted
 * (it carries the `ordered` mark) and whose walk still asks for a step station, or holds an open run, is refused.
 */
import { join } from 'node:path'

import { readEvents } from '../events/read-events.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readLotStateInput, registryOfLotFolder } from './lot-records.ts'
import { STATION_NAMES } from './next-station.constants.ts'
import { STATION_ORDER_EVIDENCE } from './station-order.constants.ts'
import { positionOf, walkStationOf } from './station-order.ts'
import { readStationRecords, walkedNextOf } from './station-records.ts'
import { STORE_FILES } from './store.constants.ts'

import type { LotEvent } from '../events/event.types.ts'

/**
 * The reason `lot land` and `lot approve` refuse the lot in `lotFolder`: its walk asks for a step station or a step-level check (its station or check, step and why)
 * or holds an open run (its why); undefined when it does not, and for a lot the backstop exempts: a simulated lot, a lot
 * that does not read, a lot whose first station start carries no `ordered` mark (none at all included: started before the check), a lot whose
 * checks the walk cannot read, and a hand-over lot. `stateAside`: the walk read over the station records with the lot's
 * state set aside (approve reads a `ready` lot's unfinished walk).
 *
 * @intent tell, once for lot land, lot approve and lot review, whether the lot skipped a station of its walk
 * @internal
 */
export function stationOrderEvidenceRefusalOf(params: {
	lotFolder: string
	stateAside?: boolean
}): string | undefined {
	const { lotFolder } = params
	const input = readLotStateInput({ lotFolder, registry: registryOfLotFolder(lotFolder) })
	if (input === undefined || input.identity.simulated) return undefined
	const { events } = readEvents({ file: join(lotFolder, STORE_FILES.events) })
	if (firstWalkStart({ events })?.ordered !== true) return undefined
	const records = readStationRecords({ lotFolder, input, events })
	if (records.checks === 'none' || records.flow === 'hand-over') return undefined
	const { next } = walkedNextOf({
		records: params.stateAside === true ? { ...records, state: 'working' } : records,
	})
	if (next.kind === 'running')
		return fillMessage({ template: STATION_ORDER_EVIDENCE.running, values: { why: next.why } })
	if (next.kind === 'check' && next.step !== null)
		return fillMessage({
			template: STATION_ORDER_EVIDENCE.check,
			values: {
				check: next.check ?? '',
				position: positionOf(next),
				why: next.why,
			},
		})
	if (next.kind !== 'station' || next.step === null) return undefined
	return fillMessage({
		template: STATION_ORDER_EVIDENCE.station,
		values: { station: next.station ?? '', position: positionOf(next), why: next.why },
	})
}

/** The lot's first start of one of the walk's stations (a strong implementer's included); undefined when none. */
function firstWalkStart(params: { events: readonly LotEvent[] }): LotEvent | undefined {
	return params.events.find(function isWalkStart(event) {
		return (
			event.kind === 'station.start' &&
			typeof event.station === 'string' &&
			(STATION_NAMES as readonly string[]).includes(walkStationOf(event.station))
		)
	})
}
