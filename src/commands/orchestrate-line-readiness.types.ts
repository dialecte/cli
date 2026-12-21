/** The verb of a person line that is judged. */
export type JudgedVerb = 'approve' | 'design-approve'

/** What the form of a line gives: the folder and the command's words, or the reason the form is refused. */
export type LineForm = { folder: string; words: string[] } | { reason: string }
