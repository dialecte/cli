/** The cleanup git applies to a commit message, from the environment git hands the `commit-msg` hook. */
import {
	COMMIT_MSG_DEFAULT_CLEANUP,
	COMMIT_MSG_DEFAULT_CLEANUP_NAME,
	COMMIT_MSG_KNOWN_CLEANUPS,
	COMMIT_MSG_NO_EDITOR,
} from './hook-declared-commit.constants.ts'

import type { MessageSource } from './hook-declared-commit.types.ts'

/** Where git's message came from, as the environment git hands the commit-msg hook tells it. */
export function messageSourceOf(params: {
	gitEditor: string | undefined
	indexFile: string | undefined
}): MessageSource {
	const { gitEditor, indexFile } = params
	if (gitEditor === COMMIT_MSG_NO_EDITOR) return 'no-editor'
	if (gitEditor !== undefined) return 'editor'
	return indexFile === undefined ? 'unknown' : 'editor'
}

/** The cleanup git applies: the configured `commit.cleanup`, else git's default for the source;
 * a value outside git's documented set strips nothing (`whitespace`). */
export function cleanupModeOf(params: {
	configured: string | undefined
	source: MessageSource
}): string {
	const { configured, source } = params
	if (configured === undefined || configured === COMMIT_MSG_DEFAULT_CLEANUP_NAME) {
		return COMMIT_MSG_DEFAULT_CLEANUP[source]
	}
	return COMMIT_MSG_KNOWN_CLEANUPS.includes(configured) ? configured : 'whitespace'
}
