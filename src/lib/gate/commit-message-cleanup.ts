/** The cleanup git applies to a commit message, from the environment git hands the `commit-msg` hook. */
import {
	COMMIT_MSG_DEFAULT_CLEANUP,
	COMMIT_MSG_DEFAULT_CLEANUP_NAME,
	COMMIT_MSG_KNOWN_CLEANUPS,
	COMMIT_MSG_NO_EDITOR,
} from './hook-declared-commit.constants.ts'

import type { CleanupMode, CommitCleanup, MessageSource } from './hook-declared-commit.types.ts'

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

/** Whether `value` is a `commit.cleanup` value git documents (`default` is read apart). */
export function isCleanupMode(value: string): value is CleanupMode {
	return (COMMIT_MSG_KNOWN_CLEANUPS as readonly string[]).includes(value)
}

/**
 * The cleanup git applies, and where the hook read it from: the configured `commit.cleanup`, else git's default for the
 * source. `scissors` counts only when an editor runs (else git uses `whitespace`); a value outside git's documented set
 * strips nothing (`whitespace`).
 */
export function cleanupModeOf(params: {
	configured: string | undefined
	source: MessageSource
}): CommitCleanup {
	const { configured, source } = params
	if (configured === undefined || configured === COMMIT_MSG_DEFAULT_CLEANUP_NAME) {
		return { mode: COMMIT_MSG_DEFAULT_CLEANUP[source], from: 'default', configured }
	}
	if (!isCleanupMode(configured)) return { mode: 'whitespace', from: 'config-unknown', configured }
	if (configured === 'scissors' && source !== 'editor') {
		return { mode: 'whitespace', from: 'config-no-editor', configured }
	}
	return { mode: configured, from: 'config', configured }
}
