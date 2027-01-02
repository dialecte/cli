import { judgementRunBodyOf } from './judgement-run-record.ts'
import { STORE_FAILED_REASON } from './judgement.constants.ts'

import type { RunObservation, RunnerSession } from '../runner/runner.types.ts'
import type { JudgementEnding } from './judgement-ending.types.ts'
import type { KeepRunResult, KeptRun } from './judgement-run-record.types.ts'
import type { JudgementDeps, JudgementEnd, JudgementPlan } from './judgement.types.ts'

/** The writer of one run's two records, through `keepRun`. */
export function judgementEndingOf(params: {
	plan: JudgementPlan
	keepRun: JudgementDeps['keepRun']
}): JudgementEnding {
	const { plan, keepRun } = params
	const { kind, subject, tree } = plan
	let session: RunnerSession | undefined
	let start: KeptRun | undefined
	let isEnded = false
	let lost: readonly string[] | undefined

	function keep(each: { observation: RunObservation; end?: JudgementEnd }): KeepRunResult {
		try {
			const body = judgementRunBodyOf({ kind, subject, tree, ...each })
			return keepRun({ root: tree.root, body, ...(start !== undefined && { start }) })
		} catch {
			// the runner's own words: the caught message may name a path
			return { faults: [STORE_FAILED_REASON] }
		}
	}

	function end(each: { end: JudgementEnd; observation: RunObservation }): void {
		if (session === undefined || isEnded) return
		isEnded = true
		const kept = keep(each)
		if ('faults' in kept) lost = kept.faults
	}

	return {
		open(each) {
			session = each.session
			const kept = keep({ observation: session.observation() })
			if ('faults' in kept) return kept.faults
			start = kept
			return undefined
		},
		end,
		fire() {
			if (session === undefined || isEnded) return
			const outcome = { kind: 'stopped', by: 'interrupt' } as const
			end({ end: { state: 'failed', outcome }, observation: session.observation() })
		},
		notRecorded: () => lost,
	}
}
