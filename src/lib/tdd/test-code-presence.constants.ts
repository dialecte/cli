/**
 * The git reads the presence map is built from, worded for a refusal: the diff against the base (`{base}` is the base
 * commit), the repository's prefix of the package, and the status.
 */
export const PRESENCE_READS = {
	diff: 'diff {base}',
	prefix: 'rev-parse --show-prefix',
	status: 'status',
} as const

/** What a presence map says when one of its reads fails in a work tree: the cli's own words, never git's. */
export const PRESENCE_READ_FAILED =
	"the change's test code cannot be read: git {read} failed in {root}"
