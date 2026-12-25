/**
 * `lot station` says what its registries say: each row runs the verb in-process on a scratch store lot and compares
 * the line it prints with the registry template filled (never with a sentence).
 */
import { RUN_TOKEN, STATION } from '../../test/lot-station-workspace.constants.ts'
import { createStationLot, eventsOf, station } from '../../test/lot-station-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import {
	STATION_FAULTS,
	STATION_USAGE_FAULTS,
	STATION_VERDICTS,
} from '../lib/events/station-event.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { STATION_LINES, STATION_REFUSALS } from './lot-station.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

/** The verb the lines name: the verb of the command (a name, not a sentence). */
const VERB = 'lot station'

/** A verdict the fixed list does not hold. */
const UNKNOWN_VERDICT = 'maybe'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Row = {
	label: string
	/** What the verb printed, and what the registry says it prints. */
	outcome: () => { actual: unknown; expected: unknown }
}

/** The one error of a `--json` answer. */
function errorOf(output: string): string {
	return JSON.parse(output).error as string
}

const ROWS: Row[] = [
	{
		label: 'STATION_REFUSALS.closedLot',
		outcome() {
			const lot = createStationLot({ state: 'committed' })
			return {
				actual: errorOf(station(lot, ['--json', 'start', STATION]).output),
				expected: fillMessage({
					template: STATION_REFUSALS.closedLot,
					values: { verb: VERB, lot: lot.name, state: 'committed' },
				}),
			}
		},
	},
	{
		label: 'STATION_LINES.started',
		outcome() {
			const lot = createStationLot()
			const { output } = station(lot, ['start', STATION])
			return {
				actual: output.split('\n')[0],
				expected: fillMessage({
					template: STATION_LINES.started,
					values: { verb: VERB, lot: lot.name, station: STATION, run: eventsOf(lot)[0].id },
				}),
			}
		},
	},
	{
		label: 'STATION_USAGE_FAULTS.noPhase',
		outcome() {
			const lot = createStationLot()
			return {
				actual: errorOf(station(lot, ['--json']).output),
				expected: fillMessage({ template: STATION_USAGE_FAULTS.noPhase, values: { verb: VERB } }),
			}
		},
	},
	{
		label: 'STATION_FAULTS.verdict',
		outcome() {
			const lot = createStationLot()
			return {
				actual: errorOf(
					station(lot, ['--json', 'end', STATION, '--run', RUN_TOKEN, '--verdict', UNKNOWN_VERDICT])
						.output,
				).split('; '),
				expected: [
					fillMessage({ template: STATION_REFUSALS.faults, values: { verb: VERB } }),
					fillMessage({
						template: STATION_FAULTS.verdict,
						values: { verdict: UNKNOWN_VERDICT, verdicts: STATION_VERDICTS.join(', ') },
					}),
				],
			}
		},
	},
]

describe('lot station: the registries', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$label', ({ outcome }) => {
		const { actual, expected } = outcome()

		expect(actual).toEqual(expected)
	})
})
