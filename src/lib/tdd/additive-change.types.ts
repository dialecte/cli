/** Why a modified constants or types file is not an additive change (precedence: syntax, import, removed/changed, added). */
export type AdditiveDeclineReason = 'changed' | 'removed' | 'added' | 'import' | 'syntax'

/**
 * The verdict on one modified file: additive (with the names the base file exports), or not (with the reason and,
 * when the base parses, the names the base file exports).
 */
export type AdditiveChange =
	| { additive: true; baseExports: string[] }
	| { additive: false; reason: AdditiveDeclineReason; baseExports?: string[] }

/** The inputs of the additive-change read. */
export type AdditiveChangeParams = {
	/** The modified file's path, relative to the root; its folder is where relative imports resolve. */
	file: string
	/** The file's text on the base. */
	baseText: string
	/** The file's text in the lot. */
	lotText: string
	/** Whether one exact path names a file of the base copy or of the overlay set. */
	resolves: (path: string) => boolean
}

/** One name an import declaration binds (or, for a side-effect-only import, the import itself). */
export type ImportBinding = {
	/** The specifier as written. */
	module: string
	/** The name read from the module (`default`, `*` for a namespace, or the exported name). */
	imported: string
	/** The name bound in the file; empty for a side-effect-only import. */
	local: string
	/** Erased at run time: `import type`, or a specifier marked `type`. */
	typeOnly: boolean
}
