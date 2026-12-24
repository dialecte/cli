/** The text of the file a symbolic link names: what a write through the link, or over it, would damage. */
export const LINKED_TARGET_TEXT = '[]\n'

/** The package hash and key of the incremental file the mutation store keeps. */
export const INCREMENTAL_PACKAGE_HASH = 'a'.repeat(16)
export const INCREMENTAL_KEY = 'k'.repeat(8)

/** The tree and hash the folded records are written under. */
export const CHECK_TREE = 'a'.repeat(40)
export const TAGS_FILE_NAME = 'tags-installed.json'
