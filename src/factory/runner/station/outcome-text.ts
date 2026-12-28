import type { ExitFact } from '../runner.types.ts'
import type { StationRunOutcome } from './station-run.types.ts'

/** The reason of an agent process that exited: its code, else its signal, its error output never said. */
function exitTextOf(params: { exit: ExitFact }): string {
	const { code, signal } = params.exit
	if (typeof code === 'number') return `exited with code ${code}`
	return signal === null ? 'exited' : `exited by signal ${signal}`
}

/** The reason of an outcome, as `attach` and `run` print it (design SO5-A section 6.2). */
export function outcomeTextOf(params: { outcome: StationRunOutcome }): string {
	const { outcome } = params
	switch (outcome.kind) {
		case 'ended':
			return outcome.stopReason
		case 'cancelled':
		case 'sign-in-needed':
		case 'stalled':
		case 'no-verdict':
		case 'outside-verdict':
			return outcome.kind
		case 'stopped':
			return `stopped by ${outcome.by}`
		case 'budget':
			return `budget: ${outcome.limit}`
		case 'rate-limited': {
			const until = outcome.resetsAt === undefined ? '' : ` until ${outcome.resetsAt}`
			const pool = outcome.pool === undefined ? '' : ` (pool ${outcome.pool})`
			return `rate-limited${until}${pool}`
		}
		case 'agent-error':
			return `agent-error: ${outcome.message}`
		case 'unasked-call':
			return `unasked-call: a call (kind ${outcome.callKind}) completed with no permission request`
		case 'mode-escaped':
			return `mode-escaped: ${outcome.mode}`
		case 'exited':
			return exitTextOf({ exit: outcome.exit })
		case 'protocol-error':
		case 'relay-failed':
		case 'print-failed':
			return `${outcome.kind}: ${outcome.detail}`
	}
}
