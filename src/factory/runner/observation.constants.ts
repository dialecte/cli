import type { RunObservation } from './runner.types.ts'

/** The `usage` field of a prompt result that fills each part of the observation's tokens. */
export const USAGE_FIELDS = {
	input: 'inputTokens',
	output: 'outputTokens',
	cacheRead: 'cachedReadTokens',
	cacheWrite: 'cachedWriteTokens',
	total: 'totalTokens',
} as const satisfies Record<keyof RunObservation['tokens'], string>

/** The `session/update` kind that carries the context used and the cost so far. */
export const USAGE_UPDATE_KIND = 'usage_update'

/** The parts of the observation's tokens. */
export const TOKEN_PARTS = Object.keys(USAGE_FIELDS) as (keyof RunObservation['tokens'])[]
