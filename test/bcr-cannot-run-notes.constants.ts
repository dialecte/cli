/** The phrases of the help notes that tell a case the lot base cannot run (D6). */

/** The distinctive phrase of both notes: the production the base holds lacks a name the lot adds. */
export const LACKS_A_NAME_PHRASE = 'lacks a name the lot adds'

/** The `red -` note of `tdd --help`: the base that lacks a name the lot adds cannot judge the case. */
export const RED_NOTE_CANNOT_RUN_PARTS = [
	`cannot load the test file, or whose production ${LACKS_A_NAME_PHRASE} and the test reads, cannot judge the case`,
	'an exact lot revised entry records it revised',
]

/** The `revised -` note of `lot --help`: an exact entry records a case the base cannot run for such a name. */
export const REVISED_NOTE_CANNOT_RUN_PARTS = [
	LACKS_A_NAME_PHRASE,
	'exact entry',
	'records it revised',
]
