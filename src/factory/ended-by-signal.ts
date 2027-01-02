import { NODE_LIMIT_CODES } from './ended-by-signal.constants.ts'

/**
 * How a child ended by a signal is told, whatever pipe error came with it; undefined when no signal ended it or
 * node itself stopped it at one of its limits.
 */
export function endedBySignalOf(params: {
	error?: Error
	signal: NodeJS.Signals | null
}): string | undefined {
	const { signal } = params
	const code = (params.error as NodeJS.ErrnoException | undefined)?.code
	if (signal === null || NODE_LIMIT_CODES.includes(code ?? '')) return undefined
	return `ended by ${signal}`
}
