/**
 * The lines of `lot gone <case> <reason> --by <who> --lot <lot>`: `{case}` the case as typed, `{redAt}` the `at` of
 * its red, `{by}` the signer, `{lot}` the lot, `{projects}` the projects that hold the label (`p1, p2`), `{failure}`
 * why the listing failed; in `noSignature`, a command the person copies, `{case}`, `{reason}`, `{main}` (the canonical
 * main checkout) and `{lot}` are shell words (`shellWord`), `{lot}` being the word `<lot>` when no lot holds the cwd.
 */
export const RETIRE_LINES = {
	retired: 'lot: retired the red of {case} (red {redAt}, by {by}): never counted, not carried',
	noSignature:
		"lot gone {case} {reason}: retiring a red is a person's signature; a person runs, from the main checkout {main}: lot gone {case} {reason} --by <person> --lot {lot}",
	stillListed:
		'lot gone: {case} is still in its test file: put it right (restore its test form, or lot revised and tdd red); a red is retired only when its case left the file or the change',
	noRed: 'lot gone: {case} holds no red receipt in lot {lot}: nothing to retire',
	noRedProjects:
		'lot gone: {case} holds no red receipt in lot {lot}: nothing to retire; the label is run by the projects {projects}: name the case with its [project]',
	already: 'lot gone: the red of {case} (at {redAt}) is already retired',
	listingFailure: 'lot gone: {failure}',
} as const
