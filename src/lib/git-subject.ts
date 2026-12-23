import { GIT_TRAILING_SPACE_PATTERN } from './git-subject.constants.ts'

/**
 * The subject git records for a commit message (its `%s`): the first paragraph, its lines joined by one space.
 * Each line loses only git's trailing whitespace, leading blank lines are skipped, and an all-blank message gives ''.
 */
export function subjectOf(message: string): string {
	const lines = message.split('\n').map(trimmedOf)
	const start = lines.findIndex(isFilled)
	if (start === -1) return ''
	const rest = lines.slice(start)
	const end = rest.findIndex(isEmpty)
	return (end === -1 ? rest : rest.slice(0, end)).join(' ')
}

function trimmedOf(line: string): string {
	return line.replace(GIT_TRAILING_SPACE_PATTERN, '')
}

function isFilled(line: string): boolean {
	return line !== ''
}

function isEmpty(line: string): boolean {
	return line === ''
}
