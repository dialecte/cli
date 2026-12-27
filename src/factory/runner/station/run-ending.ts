import { printObservationOf } from '../fallback/print-observation.ts'
import { END_FACTS_LEFT_OUT_LINE } from './end-facts.constants.ts'
import { keptEndWordsOf } from './end-facts.ts'
import { runnerAttestationOf } from './run-outcome.ts'
import { printResultOf, runResultOf } from './run-result.ts'
import { stationRefusalOf } from './station-refusal.ts'
import { END_REFUSED_LINE } from './station-run.constants.ts'
import { stationEndWordsOf } from './station-words.ts'
import { filledOf } from './template-fill.ts'

import type { RunnerSession } from '../runner.types.ts'
import type { RunEnding } from './run-ending.types.ts'
import type {
	RunnerDeps,
	StationPlan,
	StationRunRefusal,
	StationRunResult,
} from './station-run.types.ts'

/** The refusal of a run an interrupt stopped before its start was recorded. */
export function interruptedRefusalOf(): StationRunRefusal {
	return stationRefusalOf({ refusal: 'interrupted-before-start', values: {} })
}

/**
 * The end of a run's start, written through `deps.station` at most once (`endOnce`): the first of the interrupt
 * hook and the run's own end writes it, every later call does nothing. The calls are synchronous, so a hook that
 * runs while the run waits writes the end before it returns.
 */
export function endingOf(params: {
	plan: StationPlan
	/** The pinned agent row id the attestation names; a print run has none to attest. */
	agent: string
	deps: RunnerDeps
}): RunEnding {
	const { plan, agent, deps } = params
	let started: { run: string; session?: RunnerSession; at: number } | undefined
	let outside: (() => StationRunResult['outside']) | undefined
	let hookRan = false
	let written = false
	let refused: readonly string[] | undefined
	let said = false

	function end(each: { result: StationRunResult }): void {
		if (started === undefined || written) return
		written = true
		const { run, session } = started
		const { result } = each
		const kept = keptEndWordsOf({
			words: [
				plan.lot,
				'end',
				plan.station,
				...stationEndWordsOf({ plan, run, result, vocabulary: deps.vocabulary }),
			],
			cwd: plan.worktree,
			deps,
		})
		if (kept.leftOut.length > 0) {
			const values = { run, facts: kept.leftOut.join(', ') }
			deps.out(filledOf({ template: END_FACTS_LEFT_OUT_LINE, values }))
		}
		const answer = deps.station({
			cwd: plan.worktree,
			words: kept.words,
			...(session !== undefined && {
				runner: runnerAttestationOf({ session: session.sessionId, agent, result }),
			}),
		})
		// a refusal is held for the report; a recorded end says what it left unchecked now
		if (answer.exitCode !== 0) refused = answer.lines
		else for (const line of answer.lines) deps.out(line)
	}

	function elapsedMs(): number {
		return started === undefined ? 0 : Math.round(deps.clock.now() - started.at)
	}

	function endStopped(): StationRunResult | undefined {
		if (started === undefined || written) return undefined
		const result = stoppedResultOf({ ...started, outside: outside?.(), durationMs: elapsedMs() })
		end({ result })
		return result
	}

	function sayRefusal(): void {
		if (started === undefined || refused === undefined || said) return
		said = true
		const values = { run: started.run, lines: refused.join('; ') }
		deps.out(filledOf({ template: END_REFUSED_LINE, values }))
	}

	return {
		begin(each) {
			started = { ...each, at: deps.clock.now() }
		},
		heard(each) {
			outside = each.outside
		},
		fire() {
			hookRan = true
			endStopped()
			// the signal ends the process: no report will say it
			sayRefusal()
		},
		fired: () => hookRan,
		endStopped,
		end,
		elapsedMs,
		sayRefusal,
		refusal: () => (said ? undefined : refused),
	}
}

/** The result of a run an interrupt stops; a print run has no session, so nothing is reported yet but the time it took. */
function stoppedResultOf(params: {
	session?: RunnerSession
	outside: StationRunResult['outside'] | undefined
	durationMs: number
}): StationRunResult {
	const { session, outside, durationMs } = params
	const reading = { outcome: { kind: 'stopped', by: 'interrupt' } } as const
	if (session !== undefined) {
		return runResultOf({
			reading,
			observation: session.observation(),
			...(outside !== undefined && { outside }),
		})
	}
	return printResultOf({
		reading,
		observation: printObservationOf({ output: '', exitCode: undefined, durationMs }),
	})
}
