/** The front of a walk whose stations are run by `dialecte runner run`, on the world's fake agent. */
import { RUNNABLE_STATIONS } from '../../../src/factory/runner/station/station-run.constants.ts'
import { STATIONS } from '../../../src/lib/stations/station-agents.constants.ts'

import type { RunnerFrontParams, StationFront } from './play-walk.types.ts'

/** The runner as the front of a walk played in `params.world`. */
export function runnerFrontOf(params: RunnerFrontParams): StationFront {
	const { world, takes = hasRunnerEnvelope } = params
	return {
		takes,
		prepare({ station, work, verdict }) {
			world.fakeAgent.give({ station, work, verdict })
		},
	}
}

/** Whether the runner can run the station: one it lists that also has an envelope row. */
function hasRunnerEnvelope(params: { station: string }): boolean {
	const { station } = params
	return (
		RUNNABLE_STATIONS.some((name) => name === station) &&
		STATIONS.some((definition) => definition.name === station)
	)
}
