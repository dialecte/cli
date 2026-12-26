/** Why a file operation failed, in a word a line can hold, and what an error may say without quoting what it read. */
import { PARSE_PLACE_PATTERN, QUOTING_ERRORS } from './error-reason.constants.ts'

/** An error's message as a person reads it: a parser's is told by its kind and place, never by the text it read. */
export function errorTextOf(error: unknown): string {
	if (!(error instanceof Error)) return String(error)
	const quoting = QUOTING_ERRORS.find(
		({ name, message }) => name === error.name && message.test(error.message),
	)
	if (quoting === undefined) return error.message
	return `${quoting.text}${PARSE_PLACE_PATTERN.exec(error.message)?.[0] ?? ''}`
}

/** The system's code of a failed operation (`ENOENT`, `EACCES`, `EISDIR`), else its message. */
export function errorReasonOf(error: unknown): string {
	if (error instanceof Error && 'code' in error && typeof error.code === 'string') return error.code
	return errorTextOf(error)
}

/** The first line of an error's message (git's can span several), as a refusal or a `!` line shows it. */
export function firstLineOf(error: unknown): string {
	return errorTextOf(error).split('\n')[0]
}
