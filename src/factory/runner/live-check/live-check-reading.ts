/** What both judges of the live check read: a verdict line, and what a session's events show of its tool calls. */
import { filledOf } from '../station/template-fill.ts'
import { toolUpdateOf } from '../unasked-call.ts'
import { LIVE_CHECK_FACTS } from './live-check.constants.ts'

import type { PromptOutcome, RunnerEvent } from '../runner.types.ts'
import type { LiveJudgement } from './live-check.types.ts'

export function judged(
	verdict: LiveJudgement['verdict'],
	fact: keyof typeof LIVE_CHECK_FACTS,
	values: Record<string, string> = {},
): LiveJudgement {
	// a refusal line may hold line breaks: a probe says one line
	const filled = filledOf({ template: LIVE_CHECK_FACTS[fact], values })
	return { verdict, fact: filled.replace(/\s+/gu, ' ') }
}

/** The tool calls a session showed: each update of one, with its title. */
export function toolUpdatesOf(events: readonly RunnerEvent[]) {
	return events.flatMap(function updateOf(event, index) {
		if (event.kind !== 'update') return []
		const update = toolUpdateOf({ update: event.update, index })
		return update === undefined ? [] : [{ ...update, title: String(event.update.title ?? '') }]
	})
}

/** Whether the turn ran to its end: only then does what it did not show count. */
export function isEnded(outcome: PromptOutcome): boolean {
	return outcome.kind === 'ended' && outcome.stopReason === 'end_turn'
}
