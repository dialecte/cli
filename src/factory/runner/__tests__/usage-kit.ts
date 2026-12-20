/** What the observation cases share (design SO4-A section 4): prompt results with usage and model names, and the usage sums. */
import type { FakeTurnEnd } from './fake-acp-script.types.ts'

/** A prompt result with these usage parts and the names of the models that served it (token counts far above `usage`). */
export function resultOf(params: {
	usage?: Record<string, number>
	models?: readonly string[]
	stopReason?: string
}) {
	return {
		stopReason: params.stopReason ?? 'end_turn',
		...(params.usage === undefined ? {} : { usage: params.usage }),
		...(params.models === undefined
			? {}
			: {
					_meta: {
						quota: {
							model_usage: params.models.map((model) => ({ model, token_count: 99_999 })),
						},
					},
				}),
	}
}

export function usageOf(params: {
	input: number
	output: number
	read: number
	write: number
	total: number
}) {
	return {
		inputTokens: params.input,
		outputTokens: params.output,
		cachedReadTokens: params.read,
		cachedWriteTokens: params.write,
		totalTokens: params.total,
	}
}

export const FIRST_USAGE = usageOf({ input: 10, output: 20, read: 30, write: 40, total: 100 })
export const SECOND_USAGE = usageOf({ input: 1, output: 2, read: 3, write: 4, total: 10 })
export const ZERO_TOKENS = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 }
export const SUMMED_TOKENS = { input: 11, output: 22, cacheRead: 33, cacheWrite: 44, total: 110 }

export function resultEndOf(params: {
	usage: ReturnType<typeof usageOf>
	models?: readonly string[]
}): FakeTurnEnd {
	return {
		kind: 'result',
		stopReason: 'end_turn',
		usage: params.usage,
		modelUsage: params.models?.map((model) => ({ model, token_count: 99_999 })),
	}
}
