/**
 * The cross-check of a reflog file against git's listing of it: git exits 0 on a damaged reflog and skips the entries
 * it cannot read.
 */

import { NULL_ID_PATTERN, REFLOG_LINE_PATTERN } from './lost-work.constants.ts'

/**
 * How many entries of the reflog file `text` git did not list: the lines that do not parse, and the new ids (but the
 * null id) `listed` lacks; undefined when none.
 *
 * @intent tell a damaged reflog from a whole one
 * @internal
 */
export function reflogUnlistedOf(params: {
	/** The reflog file's text. */
	text: string
	/** The commit ids git lists for that reflog. */
	listed: readonly string[]
}): number | undefined {
	const listed = new Set(params.listed)
	const unlisted = params.text
		.split('\n')
		.filter(Boolean)
		.filter(function isNotListed(line) {
			const next = REFLOG_LINE_PATTERN.exec(line)?.groups?.next
			if (next === undefined) return true
			return !NULL_ID_PATTERN.test(next) && !listed.has(next)
		})
	return unlisted.length === 0 ? undefined : unlisted.length
}
