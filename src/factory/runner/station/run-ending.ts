import { END_FACTS_LEFT_OUT_LINE } from './end-facts.constants.ts'
import { keptEndWordsOf } from './end-facts.ts'
import { runnerAttestationOf } from './run-outcome.ts'
import { runResultOf } from './run-result.ts'
import { END_REFUSED_LINE } from './station-run.constants.ts'
import { stationEndWordsOf } from './station-words.ts'
import { filledOf } from './template-fill.ts'

import type { RunnerSession } from '../runner.types.ts'
import type { RunEnding } from './run-ending.types.ts'
import type { RunnerDeps, StationPlan, StationRunResult } from './station-run.types.ts'

/**
 * The end of a run's start, written through `deps.station` at most once (`endOnce`): the first of the interrupt
 * hook and the run's own end writes it, every later call does nothing. The calls are synchronous, so a hook that
 * runs while the run waits writes the end before it returns.
 */
export function endingOf(params: {
	plan: StationPlan
	/** The pinned agent row id the attestation names. */
	agent: string
	deps: RunnerDeps
}): RunEnding {
	const { plan, agent, deps } = params
	let started: { run: string; session: RunnerSession } | undefined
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
			runner: runnerAttestationOf({ session: session.sessionId, agent, result }),
		})
		// a refusal is held for the report; a recorded end says what it left unchecked now
		if (answer.exitCode !== 0) refused = answer.lines
		else for (const line of answer.lines) deps.out(line)
	}

	function endStopped(): StationRunResult | undefined {
		if (started === undefined || written) return undefined
		const result = runResultOf({
			reading: { outcome: { kind: 'stopped', by: 'interrupt' } },
			observation: started.session.observation(),
			...(outside !== undefined && { outside: outside() }),
		})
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
			started = each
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
		sayRefusal,
		refusal: () => (said ? undefined : refused),
	}
}
