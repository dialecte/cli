/** What a package declares as generated or as production, as one value handed to every judge of a run. */
export type PackageDeclaration = {
	/** `dialecte.tdd.production`. */
	productionFolders: readonly string[]
	/** `dialecte.generatedDocs` and the skills' `api.json` files. */
	generatedDocs: readonly string[]
}

/**
 * The declaration with the line to say when it is not the lot base's, or why none can be read: `unread.text` is the
 * complete refusal, its route included, printed as it is.
 */
export type PackageDeclarationRead =
	| { declaration: PackageDeclaration; note?: string }
	| { unread: { text: string } }
