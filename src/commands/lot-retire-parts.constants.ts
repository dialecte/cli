/** The lot verb that retires the red of a case that left its test file (`lot gone <case> ... --by`), signed on. */
export const RETIRE_VERB = 'gone'

/** The lot verb that voids the red of a case still in its test file (`lot voided <case> ... --by`), signed on. */
export const VOID_VERB = 'voided'

/** The word the `noSignature` line holds for the lot when no lot holds the current folder. */
export const RETIRE_LOT_PLACEHOLDER = '<lot>'

/** Why the cases of a lot cannot be listed when the lot's worktree is gone or the folder is no package of it. */
export const RETIRE_NO_WORKTREE_FAILURE = "the lot's worktree holds no package to list the cases in"
