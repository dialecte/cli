import { NO_OUTSIDE } from './run-result.constants.ts'
import { RUN_EXIT_CODES } from './station-run.constants.ts'
import { exitRowOf } from './station-words.ts'

import type { PrintObservation } from '../fallback/print-agent.types.ts'
import type { RunObservation } from '../runner.types.ts'
import type { UnaskedCall } from '../unasked-call.types.ts'
import type {
	StationOutcomeReading,
	StationRunOutcome,
	StationRunResult,
} from './station-run.types.ts'

/**
 * What a run settles to: the runner's own cause beats the prompts' (an interrupt first, then a call never asked
 * for, then a stop asked from outside, then a stall), else the reading of the prompts.
 */
export function settledOf(params: {
	reading: StationOutcomeReading
	interrupted: boolean
	stoppedByOutside: boolean
	stalled: { silentMs: number } | undefined
	unasked?: UnaskedCall
}): StationOutcomeReading {
	const { reading, interrupted, stoppedByOutside, stalled, unasked } = params
	if (interrupted) return { outcome: { kind: 'stopped', by: 'interrupt' } }
	if (unasked !== undefined) return { outcome: { kind: 'unasked-call', callKind: unasked.kind } }
	if (stoppedByOutside) return { outcome: { kind: 'stopped', by: 'outside' } }
	if (stalled !== undefined) return { outcome: { kind: 'stalled', silentMs: stalled.silentMs } }
	return reading
}

/** The result of a run on the agent: the outcome with its exit code, the verdict and what was observed. */
export function runResultOf(params: {
	reading: StationOutcomeReading
	observation: RunObservation
	outside?: StationRunResult['outside']
}): StationRunResult {
	const { reading, observation, outside = NO_OUTSIDE } = params
	return {
		via: 'acp',
		...readingResultOf({ reading }),
		observation,
		outside,
		partial: observation.partial || isCut({ outcomes: [reading.outcome, ...observation.outcomes] }),
	}
}

/** Whether the run or one of its turns did not end by itself: its count may then be short. */
function isCut(params: { outcomes: readonly StationRunOutcome[] }): boolean {
	return params.outcomes.some(
		({ kind }) => kind !== 'ended' && kind !== 'no-verdict' && kind !== 'outside-verdict',
	)
}

/** The result of a run in the print form: its tokens are never exact, and nobody outside reaches it. */
export function printResultOf(params: {
	reading: StationOutcomeReading
	observation: PrintObservation
}): StationRunResult {
	const { reading, observation } = params
	return {
		via: 'print',
		...readingResultOf({ reading }),
		observation,
		outside: NO_OUTSIDE,
		partial: true,
	}
}

/** The outcome with its exit code, and the verdict with whose turn gave it. */
function readingResultOf(params: { reading: StationOutcomeReading }) {
	const { outcome, verdict, verdictFrom } = params.reading
	return {
		outcome,
		...(verdict !== undefined && { verdict }),
		...(verdictFrom !== undefined && { verdictFrom }),
		exit: RUN_EXIT_CODES[exitRowOf({ outcome })].exit,
	}
}
