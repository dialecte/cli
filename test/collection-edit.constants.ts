/** The variable that names the file a collected test file appends a comment to (unset: no edit). */
export const COLLECTION_EDIT_TARGET_VARIABLE = 'COLLECTION_EDIT_TARGET'

/** The variable that names a tdd ledger: when set, the edit waits until that ledger holds a green receipt. */
export const COLLECTION_EDIT_LEDGER_VARIABLE = 'COLLECTION_EDIT_LEDGER'

/** The comment the edit appends. */
export const COLLECTION_EDIT_COMMENT = '// edited while the run ran'

/**
 * What a test file runs when it is collected: appends the comment to the target file once the ledger condition holds.
 * Its imports come first, so it can sit above a test file's own imports.
 */
export const COLLECTION_EDIT_PROLOGUE = [
	"import { appendFileSync, existsSync, readFileSync } from 'node:fs'",
	`const editTarget = process.env.${COLLECTION_EDIT_TARGET_VARIABLE}`,
	`const editLedger = process.env.${COLLECTION_EDIT_LEDGER_VARIABLE}`,
	'function editAllowed() {',
	'\tif (!editLedger) return true',
	'\tif (!existsSync(editLedger)) return false',
	"\treturn JSON.parse(readFileSync(editLedger, 'utf8')).entries.some((entry) => entry.kind === 'green')",
	'}',
	`if (editTarget && editAllowed()) appendFileSync(editTarget, '\\n${COLLECTION_EDIT_COMMENT}\\n')`,
	'',
].join('\n')

/** A test file of its own: the prologue and one passing case. */
export const COLLECTION_EDIT_TEST_FILE_TEXT = [
	COLLECTION_EDIT_PROLOGUE,
	"import { it } from 'vitest'",
	"it('stands for an edit', () => {})",
	'',
].join('\n')

/** Where that file goes in a worktree. */
export const COLLECTION_EDIT_TEST_FILE = 'src/dataflow/edits-when-collected.test.ts'
