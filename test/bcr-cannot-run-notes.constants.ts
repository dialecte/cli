/** The phrases of the help notes that tell a case the lot base cannot run (D6). */

/** The distinctive phrase of both notes: the production the base holds lacks a name the lot adds. */
export const LACKS_A_NAME_PHRASE = 'lacks a name the lot adds'

/** A load failure counts only for a module the lot adds. */
export const LOAD_FAILURE_PHRASE = 'cannot load the test file for a module the lot adds'

/** The unqualified wording of an earlier text (any load failure counted), in any note: the phrase without the module the lot adds. */
export const UNQUALIFIED_LOAD_PATTERN = /cannot load the test file(?! for a module the lot adds)/

/** The `red -` note of `tdd --help`: a base that cannot load the test file for a module the lot adds, or whose production lacks a name the lot adds, cannot judge the case. */
export const RED_NOTE_CANNOT_RUN_PARTS = [
	`${LOAD_FAILURE_PHRASE}, or whose production ${LACKS_A_NAME_PHRASE} and the test reads, cannot judge the case`,
	'an exact lot revised entry records it revised',
]

/** The `revised -` note of `lot --help`: an exact entry records a case the base cannot run for such a module or name. */
export const REVISED_NOTE_CANNOT_RUN_PARTS = [
	LOAD_FAILURE_PHRASE,
	LACKS_A_NAME_PHRASE,
	'exact entry',
	'records it revised',
]
