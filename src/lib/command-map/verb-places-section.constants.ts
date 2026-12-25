import type { VerbPlace } from '../cli-floor/verb-places.types.ts'

/** How the help and the command page say each place of a lot verb. */
export const PLACE_PHRASES: Record<VerbPlace, string> = {
	workplace: "in the lot's worktree",
	main: 'from the main checkout',
	outside: "outside the lot's worktree",
	anywhere: 'anywhere',
	signer: 'where --by says',
	signerOrMain: 'where --by says (a path move or an appended lot from the main checkout)',
}

/** The heading of the generated section of the lot page. */
export const VERB_PLACES_HEADING = '## Where each verb runs'

/** The header rows of the section's table. */
export const VERB_PLACES_COLUMNS = ['| Verb | Runs |', '| --- | --- |'] as const

/** What opens the note of the lot help that names the place of every verb. */
export const PLACES_NOTE_PREFIX = 'places - '

/** What joins the verbs' segments of the note, the clauses of one verb's segment, and the forms of one clause. */
export const PLACES_NOTE_SEPARATORS = { segments: '; ', clauses: ', ', forms: ' | ' } as const
