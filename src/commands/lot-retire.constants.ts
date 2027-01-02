/**
 * The lines of `lot gone <case> <reason> --by <who> --lot <lot>` and, under `voided`, of `lot voided` with the same
 * words: `{case}` the case as typed, `{redAt}` the `at` of its red, `{by}` the signer, `{lot}` the lot, `{projects}` the projects that hold the label (`p1, p2`), `{failure}`
 * why the listing failed; in `noSignature`, a command the person copies, `{case}`, `{reason}`, `{main}` (the canonical
 * main checkout) and `{lot}` are shell words (`shellWord`), `{lot}` being the word `<lot>` when no lot holds the cwd.
 */
export const RETIRE_LINES = {
	retired: 'lot: retired the red of {case} (red {redAt}, by {by}): never counted, not carried',
	noSignature:
		"lot gone {case} {reason}: retiring a red is a person's signature; a person runs, from the main checkout {main}: lot gone {case} {reason} --by <person> --lot {lot}",
	stillListed:
		'lot gone: {case} is still in its test file: put it right (restore its test form, or lot revised and tdd red); a red is retired only when its case left the file or the change; when its red no longer stands for the case, a person voids it with lot voided',
	noRed: 'lot gone: {case} holds no red receipt in lot {lot}: nothing to retire',
	noRedProjects:
		'lot gone: {case} holds no red receipt in lot {lot}: nothing to retire; the label is run by the projects {projects}: name the case with its [project]',
	already: 'lot gone: the red of {case} (at {redAt}) is already retired',
	listingFailure: 'lot gone: {failure}',
	voided: {
		retired:
			'lot: voided the red of {case} (red {redAt}, by {by}): never counted, not carried; run tdd red next: it proves the case again, or finds that it passes on the lot base, and lot accept can then record it; or a person accepts it (lot accept --by)',
		noSignature:
			"lot voided {case} {reason}: voiding a red is a person's signature; a person runs, from the main checkout {main}: lot voided {case} {reason} --by <person> --lot {lot}",
		notListed:
			'lot voided: {case} is no longer a case of its test file, or its file left the change: a person retires its red with lot gone',
		noRed:
			'lot voided: {case} holds no red receipt in lot {lot}: nothing to void; a red carried from another lot is recorded by the first tdd red here: void it after that run',
		noRedProjects:
			'lot voided: {case} holds no red receipt in lot {lot}: nothing to void; the label is run by the projects {projects}: name the case with its [project]',
		already: 'lot voided: the red of {case} (at {redAt}) is already void',
		listingFailure: 'lot voided: {failure}',
	},
} as const
