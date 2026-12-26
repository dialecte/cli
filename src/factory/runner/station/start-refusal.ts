import { RUNNER_REFUSALS } from '../runner.constants.ts'
import { stationRefusalOf } from './station-refusal.ts'

import type { RunnerRefusal } from '../runner.types.ts'
import type { StationRunRefusal } from './station-run.types.ts'

/** What the line of a `sign-in-needed` refusal names after its template: the agent's own sign-in methods. */
function signInMethodsOf(params: { refusal: RunnerRefusal }): string {
	const [prefix = ''] = RUNNER_REFUSALS['sign-in-needed'].split('{detail}')
	return params.refusal.line.slice(prefix.length)
}

/** A refusal of the agent's start or its session open as the refusal of the station run it ends. */
export function runRefusalOf(params: {
	refusal: RunnerRefusal
	/** What the refusal is when it is not the agent's sign-in. */
	otherwise: 'agent-refused' | 'session-not-opened'
}): StationRunRefusal {
	const { refusal, otherwise } = params
	if (refusal.refusal === 'sign-in-needed') {
		return stationRefusalOf({
			refusal: 'agent-sign-in-needed',
			values: { methods: signInMethodsOf({ refusal }) },
		})
	}
	return stationRefusalOf({ refusal: otherwise, values: { line: refusal.line } })
}
