/** The phrases of the help notes that say what counts as a name a lot adds, and what a refused assertion takes. */

/** Both notes: a key of an exported object counts as a name, and so does one of a file the lot also changes. */
export const NAME_PHRASE =
	'a name is an export or a key of an exported object, also in a file whose change is not additive'

/** The `red -` note: the one assertion that stays refused, and the route that works for it. */
export const REFUSED_ASSERTION_PARTS = [
	'a case failing by assertion that itself reads a new export of such a file is refused',
	'write the value in the test',
]
