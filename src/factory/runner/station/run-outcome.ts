import { verdictOf } from './verdict-line.ts'

import type { RunnerAttestation } from '../runner-attestation.types.ts'
import type {
	StationOutcomeReading,
	StationRunOutcome,
	StationRunResult,
	StationVerdicts,
} from './station-run.types.ts'

/** What a run's prompts settle to: the outcome and verdict of the last ended prompt, whatever its origin. */
export function runOutcomeOf(params: {
	prompts: readonly { outcome: StationRunOutcome; text: string; from: 'runner' | 'outside' }[]
	verdicts: StationVerdicts
	judges: boolean
}): StationOutcomeReading {
	const { prompts, verdicts, judges } = params
	const last = prompts.at(-1)
	if (last === undefined) return { outcome: { kind: 'no-verdict' } }
	const { outcome } = last
	if (outcome.kind !== 'ended' || outcome.stopReason !== 'end_turn') return { outcome }
	const verdict = verdictOf({ text: last.text, allowed: verdicts.words })
	if (verdict === undefined) {
		return verdicts.required ? { outcome: { kind: 'no-verdict' } } : { outcome }
	}
	if (last.from === 'outside' && judges) return { outcome: { kind: 'outside-verdict' } }
	return { outcome, verdict, verdictFrom: last.from === 'runner' ? 'station' : 'outside' }
}

/**
 * What the runner alone hands `lotStation`: the session and the agent row id, and at an end (with a `result`) what
 * readers of the relay sent, how exact the tokens are, and the verdict origin on an own word.
 */
export function runnerAttestationOf(params: {
	session: string
	agent: string
	result?: StationRunResult
}): RunnerAttestation {
	const { session, agent, result } = params
	const ownWord = result?.exit === 0 && result.verdict !== undefined
	return {
		session,
		agent,
		...(ownWord && result.verdictFrom !== undefined && { verdictFrom: result.verdictFrom }),
		...(result !== undefined && {
			outside: result.outside,
			tokenExactness: result.partial ? 'atLeast' : 'exact',
		}),
	}
}
