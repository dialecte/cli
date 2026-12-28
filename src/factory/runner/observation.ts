import { isRecord } from '../is-record.ts'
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

/** The count a prompt result reports for a part: a finite, non-negative number, else not reported. */
function reportedCountOf(params: {
	record: PromptRecord
	part: keyof RunObservation['tokens']
}): number | undefined {
	const count = usageOf(params.record)?.[USAGE_FIELDS[params.part]]
	return typeof count === 'number' && Number.isFinite(count) && count >= 0 ? count : undefined
}

/** The tokens of the prompt results, each part summed over the turns that report it; absent when none does. */
function tokensOf(params: { records: readonly PromptRecord[] }): RunObservation['tokens'] {
	const sum: RunObservation['tokens'] = {}
	for (const record of params.records) {
		for (const part of TOKEN_PARTS) {
			const count = reportedCountOf({ record, part })
			if (count !== undefined) sum[part] = (sum[part] ?? 0) + count
		}
	}
	return sum
}

/** What the token budget counts: each turn's total, else the input and output it reports. */
export function budgetTokensOf(params: { records: readonly PromptRecord[] }): number {
	return params.records.reduce(function added(sum, record) {
		const input = reportedCountOf({ record, part: 'input' }) ?? 0
		const output = reportedCountOf({ record, part: 'output' }) ?? 0
		return sum + (reportedCountOf({ record, part: 'total' }) ?? input + output)
	}, 0)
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
	const missingPart = records.some((record) =>
		TOKEN_PARTS.some((part) => reportedCountOf({ record, part }) === undefined),
	)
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
		partial: params.running || missingPart,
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
