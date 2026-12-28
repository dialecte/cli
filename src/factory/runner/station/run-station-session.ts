/** The session part of a station run alone, with no lot and no relay: the live check's station probe. */
import { runOutcomeOf } from './run-outcome.ts'
import { runResultOf, settledOf } from './run-result.ts'
import { stallWatchOf } from './stall-watch.ts'
import { transcriptOf } from './transcript.ts'
import { unaskedWatchOf } from './unasked-watch.ts'

import type { AgentConnection, Clock, RunnerRefusal, RunnerSession } from '../runner.types.ts'
import type { RunBounds, StationPlan, StationRunResult } from './station-run.types.ts'

/** Opens the plan's session on a started agent, runs its prompt, closes it; a refused open has no result. */
export async function runStationSession(params: {
	connection: AgentConnection
	plan: StationPlan
	bounds: RunBounds
	clock: Clock
}): Promise<{ session: RunnerSession | RunnerRefusal; result?: StationRunResult }> {
	const { connection, plan, bounds, clock } = params
	const session = await connection.openSession({ ...plan.open, budget: bounds.budget })
	if ('refusal' in session) return { session }
	const transcript = transcriptOf({ session })
	const watch = stallWatchOf({ session, connection, stallMs: bounds.stallMs, clock })
	const calls = unaskedWatchOf({ session, connection, clock })
	try {
		await session.prompt({ text: plan.prompt, from: 'runner' })
		const reading = settledOf({
			reading: runOutcomeOf({
				prompts: transcript.prompts(),
				verdicts: plan.verdicts,
				judges: plan.judges,
			}),
			interrupted: false,
			stoppedByOutside: false,
			stalled: watch.stalled(),
			unasked: calls.unasked(),
		})
		return { session, result: runResultOf({ reading, observation: session.observation() }) }
	} finally {
		watch.stop()
		calls.stop()
		transcript.stop()
		await session.close()
	}
}
