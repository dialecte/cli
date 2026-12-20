import type { PromptRecord } from './observation.types.ts'
import type { Turn, TurnsState } from './runner-session.types.ts'

/** The state of the prompt side: closure-held, read and changed through its functions only. */
export function turnsStateOf(): TurnsState {
	const records: PromptRecord[] = []
	let inFlight: Turn | undefined
	let escapedMode: string | undefined
	let promptCount = 0
	let sentPrompts = 0
	let lastOutcomeAt: number | undefined

	return {
		record(record) {
			records.push(record)
			return record.outcome
		},
		records: () => [...records],
		nextPromptId: () => `prompt-${++promptCount}`,
		countSent() {
			sentPrompts += 1
		},
		sentPrompts: () => sentPrompts,
		inFlight: () => inFlight,
		setInFlight(turn) {
			inFlight = turn
		},
		escapedMode: () => escapedMode,
		setEscapedMode(mode) {
			escapedMode = mode
		},
		stampOutcome(at) {
			lastOutcomeAt = at
		},
		lastOutcomeAt: () => lastOutcomeAt,
	}
}
