/** What a print run's output says of it. */
import { isRecord } from '../../is-record.ts'
import { PRINT_USAGE_FIELDS } from './print-agents.constants.ts'

import type { PrintObservation } from './print-agent.types.ts'

/** The line as the result object it holds, when it holds one. */
function resultOfLine(line: string): Record<string, unknown> | undefined {
	try {
		const value: unknown = JSON.parse(line)
		return isRecord(value) && value.type === 'result' ? value : undefined
	} catch {
		return undefined
	}
}

/** The token parts the result line reports. */
function tokensOf(params: { usage: unknown }): PrintObservation['tokens'] {
	const { usage } = params
	if (!isRecord(usage)) return {}
	return Object.fromEntries(
		PRINT_USAGE_FIELDS.flatMap(function partOf([part, field]) {
			const count = usage[field]
			return typeof count === 'number' && Number.isSafeInteger(count) && count >= 0
				? [[part, count]]
				: []
		}),
	)
}

/**
 * Reads the last result line of `output`; `durationMs` and `exitCode` are what the runner saw itself. With no result
 * line the run is an error.
 */
export function printObservationOf(params: {
	output: string
	exitCode: number | undefined
	durationMs: number
}): PrintObservation {
	const { output, exitCode, durationMs } = params
	const line = output
		.split('\n')
		.flatMap(function resultsOf(text) {
			const result = resultOfLine(text)
			return result === undefined ? [] : [result]
		})
		.at(-1)
	const {
		session_id: sessionId,
		total_cost_usd: amount,
		result: resultText,
		subtype,
		modelUsage,
	} = line ?? {}
	return {
		via: 'print',
		...(typeof sessionId === 'string' && { sessionId }),
		servedModels: isRecord(modelUsage) ? Object.keys(modelUsage) : [],
		tokens: tokensOf({ usage: line?.usage }),
		...(typeof amount === 'number' && { cost: { amount, currency: 'USD' } }),
		...(typeof resultText === 'string' && { resultText }),
		isError: line === undefined || line.is_error === true,
		...(typeof subtype === 'string' && { subtype }),
		exit: { code: exitCode ?? null, signal: null, stderrTail: '' },
		durationMs,
	}
}
