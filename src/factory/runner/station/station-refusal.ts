import { STATION_RUN_REFUSALS } from './station-run.constants.ts'
import { filledOf } from './template-fill.ts'

import type { StationRunRefusal, StationRunRefusalId } from './station-run.types.ts'

/** A refusal of a station run: its id and its line with every `{name}` filled. */
export function stationRefusalOf(params: {
	refusal: StationRunRefusalId
	values: Readonly<Record<string, string | number>>
}): StationRunRefusal {
	const { refusal, values } = params
	return { refusal, line: filledOf({ template: STATION_RUN_REFUSALS[refusal], values }) }
}

/** Whether a plan or a resolution is a refusal. */
export function isStationRefusal(value: object): value is StationRunRefusal {
	return 'refusal' in value
}
