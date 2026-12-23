/** The texts and bounds of one case id (`case-id.ts`). */

/** How many nearest whole ids an unknown case id names. */
export const NEAREST_CASE_ID_LIMIT = 3

/** Where a cut id's name splits into the pieces its whole id holds in order: each ellipsis, and a quote after it. */
export const CUT_PIECE_SEPARATOR = /…'?/u

/**
 * A written case id that names no known case: `{written}` the id as one shell word, `{nearest}` `CASE_ID_NEAREST` filled,
 * empty when there is none.
 */
export const CASE_ID_UNKNOWN = 'no such case id: {written}{nearest}'

/** The nearest whole ids after an unknown one: `{ids}` joined by `, `, each a shell word. */
export const CASE_ID_NEAREST = '; the nearest: {ids}'

/** After an unknown id, when the known set of its file is complete and holds no case: `{file}` the file. */
export const CASE_ID_NO_KNOWN = '; {file} holds no case it can name'

/** A written id with no suffix that names one case per project: `{written}` one shell word, `{ids}` each a shell word. */
export const CASE_ID_AMBIGUOUS = '{written} names {count} cases, one per project: {ids}; name one'

/** A written id whose file is no test file of the lot's change: `{file}` the file. */
export const CASE_ID_OUTSIDE_CHANGE = "{file} is not a test file of the lot's change"

/**
 * A written case id that names no case, where the runner reports only the cases it ran (node, pytest), so no nearest
 * id can be named: `{written}` the id as one shell word.
 */
export const CASE_ID_UNKNOWN_UNLISTED =
	'no such case id: {written}; this runner reports only the cases it ran'

/** A written case id whose cases the run skipped: `{written}` one shell word, `{ids}` each a shell word. */
export const CASE_ID_SKIPPED =
	'{written} names {ids}, which the run skipped (a name filter, a runtime skip condition or a skip mark)'

/**
 * A `tdd` target whose test file is in the run set but which the run never named, with no load error: `{written}` the
 * id as one shell word.
 */
export const CASE_ID_FILE_NOT_RUN = '{written}: the run never named its file'

/**
 * A written case id whose test file is in the change but whose cases cannot be listed (it fails to load):
 * `{file}` the file, `{error}` the load error.
 */
export const CASE_ID_UNLISTED_FILE = '{file}: its cases cannot be listed ({error})'
