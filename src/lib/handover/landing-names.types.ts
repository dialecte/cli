/** A name a lot's text holds that it must not, and where. */
export type LandingNameFault =
	| { where: 'commit'; sha: string; line: number; name: string }
	| { where: 'changes'; file: string; line: number; name: string }
	| { where: 'title'; name: string }
	| { where: 'body'; line: number; name: string }

/** A changelog entry the lot adds or edits, read at its head. */
export type LandingChangeEntry = { file: string; text: string }

/** The names to hold a lot's texts to, or the refusal of a record that cannot be read. */
export type LandingNames = { names: string[] } | { refusal: string }
