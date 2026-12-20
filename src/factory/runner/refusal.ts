import { RUNNER_REFUSALS } from './runner.constants.ts'

import type { RunnerRefusal, RunnerRefusalId } from './runner.types.ts'

/** A refusal: its id and its line with `{detail}` filled. */
export function refusalOf(params: { refusal: RunnerRefusalId; detail: string }): RunnerRefusal {
	const { refusal, detail } = params
	return { refusal, line: RUNNER_REFUSALS[refusal].replace('{detail}', detail) }
}
