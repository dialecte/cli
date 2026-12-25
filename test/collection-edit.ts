/**
 * An edit made while a verb runs, with no seam: a test file that appends a comment to a file when vitest collects it,
 * only while the environment variable names that file (armed for the act alone; the caller unstubs the environment).
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	COLLECTION_EDIT_LEDGER_VARIABLE,
	COLLECTION_EDIT_TARGET_VARIABLE,
	COLLECTION_EDIT_TEST_FILE,
	COLLECTION_EDIT_TEST_FILE_TEXT,
} from './collection-edit.constants.ts'

import { vi } from 'vitest'

/** Puts the editing test file in `worktree` (a listed test file of its own). */
export function writeCollectionEditFile(params: { worktree: string }): void {
	writeFileSync(join(params.worktree, COLLECTION_EDIT_TEST_FILE), COLLECTION_EDIT_TEST_FILE_TEXT)
}

/** Arms the edit of `target`; with `ledger`, only once that tdd ledger holds a green receipt. */
export function armCollectionEdit(params: { target: string; ledger?: string }): void {
	vi.stubEnv(COLLECTION_EDIT_TARGET_VARIABLE, params.target)
	if (params.ledger !== undefined) vi.stubEnv(COLLECTION_EDIT_LEDGER_VARIABLE, params.ledger)
}
