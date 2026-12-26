import { VERDICT_PREFIX } from './verdict-line.constants.ts'

/** The allowed verdict word the last non-empty line of the text says exactly (`verdict: <word>`), else undefined. */
export function verdictOf(params: {
	text: string
	allowed: readonly string[]
}): string | undefined {
	const { text, allowed } = params
	const last = text
		.split('\n')
		.filter(function isNotBlank(line) {
			return line.trim() !== ''
		})
		.at(-1)
	if (last === undefined || !last.startsWith(VERDICT_PREFIX)) return undefined
	const word = last.slice(VERDICT_PREFIX.length)
	return allowed.includes(word) ? word : undefined
}
