import { fileHashOf } from '../tdd/accept-evidence.ts'
import { CASE_FILE_LINES } from './case-file-hash.constants.ts'

/** The hash of the file of a case as it is now; an absent file counts as a value of its own (the empty text). */
export function caseFileHashOf(params: { root: string; file: string }): string {
	return fileHashOf(params) ?? ''
}

/**
 * The refusal of a verb whose judged case file is no longer the one it read before its listing; undefined when it is
 * unchanged.
 *
 * @intent refuse a verb whose case file changed while it ran
 * @internal
 */
export function caseFileMovedRefusalOf(params: {
	root: string
	file: string
	before: string
}): string | undefined {
	return caseFileHashOf(params) === params.before ? undefined : CASE_FILE_LINES.moved
}
