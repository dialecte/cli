/** The text a package's `.gitignore` should have: the cli's lines added when missing, the rest kept. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { IGNORE_FILE, IGNORE_LINES, IGNORE_LINES_COMMENT } from './ignore-lines.constants.ts'

/**
 * The text a package's `.gitignore` should have. A file that holds every line is answered unchanged. Else the missing
 * lines go right under the comment, or after the text, an empty line and the comment. Lines are compared without their
 * trailing spaces or carriage return.
 */
export function ignoreFileWith(params: { root: string }): string {
	const file = join(params.root, IGNORE_FILE)
	const text = existsSync(file) ? readFileSync(file, 'utf8') : ''
	const held = text.split('\n').map((line) => line.trimEnd())
	const missing = IGNORE_LINES.filter((line) => !held.includes(line))
	if (missing.length === 0) return text
	const commentAt = held.indexOf(IGNORE_LINES_COMMENT)
	if (commentAt === -1) {
		const before = text === '' ? '' : `${withLineEnd(text)}\n`
		return `${before}${[IGNORE_LINES_COMMENT, ...missing].join('\n')}\n`
	}
	const lines = withLineEnd(text).split('\n')
	lines.splice(commentAt + 1, 0, ...missing)
	return lines.join('\n')
}

function withLineEnd(text: string): string {
	return text.endsWith('\n') ? text : `${text}\n`
}
