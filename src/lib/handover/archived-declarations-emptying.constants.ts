/** The bound of the slow row: the move's 10 s lock wait, the scratch repository, the child's release. */
export const EMPTYING_SLOW_TIMEOUT = 60_000

/** Where the symbolic link's target sits, and the folder the hand-over folders of the rows are named from. */
export const LINK_TARGET_FILE = 'elsewhere-lot.json'
export const EMPTYING_FOLDER_PREFIX = 'dialecte-archive-emptying-'
