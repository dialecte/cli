import { isRecord } from '../../lib/knowledge/ask/read-report-fields.ts'
import { TOKEN_PARTS, USAGE_FIELDS, USAGE_UPDATE_KIND } from './observation.constants.ts'

import type {
	BudgetVerdictParams,
	ObservationParams,
	PromptRecord,
	UsageUpdateFact,
} from './observation.types.ts'
import type { AcpSessionUpdate, RunBudget, RunObservation } from './runner.types.ts'

/** The `usage` of a prompt result, when it carries one. */
function usageOf(record: PromptRecord): Record<string, unknown> | undefined {
	const usage = isRecord(record.result) ? record.result.usage : undefined
	return isRecord(usage) ? usage : undefined
}

/** The tokens of the prompt results, summed part by part from their `usage` only; a missing part counts 0. */
export function tokensOf(params: { records: readonly PromptRecord[] }): RunObservation['tokens'] {
	const sum = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 }
	for (const record of params.records) {
		const usage = usageOf(record)
		if (usage === undefined) continue
		for (const part of TOKEN_PARTS) {
			const count = usage[USAGE_FIELDS[part]]
			if (typeof count === 'number') sum[part] += count
		}
	}
	return sum
}

/** The observation of a session from what the protocol carried: served models, summed tokens, peak context, cost (design SO4-A section 4). */
export function observationOf(params: ObservationParams): RunObservation {
	const { identity, profile, records, updates, exit } = params
	const servedModels = [
		...new Set(
			records.flatMap(function modelsOf(record) {
				return record.result === undefined
					? []
					: profile.servedModelsOf({ promptResult: record.result })
			}),
		),
	]
	const peak = updates.reduce<{ used: number; size: number } | undefined>(function larger(
		best,
		update,
	) {
		return best === undefined || update.used > best.used
			? { used: update.used, size: update.size }
			: best
	}, undefined)
	const cost = updates.reduce<UsageUpdateFact['cost']>(
		(last, update) => update.cost ?? last,
		undefined,
	)
	const unknownUsage = records.some((record) => usageOf(record) === undefined)
	return {
		...identity,
		servedModels,
		tokens: tokensOf({ records }),
		...(peak === undefined ? {} : { peakContext: peak }),
		...(cost === undefined ? {} : { cost }),
		prompts: params.prompts,
		outcomes: records.map((record) => record.outcome),
		...(exit === undefined ? {} : { exit }),
		durationMs: params.durationMs,
		partial: params.running || unknownUsage,
	}
}

/**
 * The budget limits a run is over, context first then total; empty when within. Only strictly more than a limit is
 * over it. `maxContextTokens` bounds one turn (the current usage context), `maxTotalTokens` the session total.
 */
export function budgetVerdictOf(params: BudgetVerdictParams): readonly (keyof RunBudget)[] {
	const { budget, context, totalTokens } = params
	const over: (keyof RunBudget)[] = []
	if (context !== undefined && context.used > budget.maxContextTokens) over.push('maxContextTokens')
	if (totalTokens > budget.maxTotalTokens) over.push('maxTotalTokens')
	return over
}

/** The context and cost a `usage_update` carries; undefined for any other update or a malformed one. */
export function usageUpdateOf(params: { update: AcpSessionUpdate }): UsageUpdateFact | undefined {
	const { update } = params
	if (update.sessionUpdate !== USAGE_UPDATE_KIND) return undefined
	const { used, size, cost } = update
	if (typeof used !== 'number' || typeof size !== 'number') return undefined
	const priced =
		isRecord(cost) && typeof cost.amount === 'number' && typeof cost.currency === 'string'
			? { cost: { amount: cost.amount, currency: cost.currency } }
			: {}
	return { used, size, ...priced }
}
