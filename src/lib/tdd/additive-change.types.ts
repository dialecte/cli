import type { ModuleResolver } from './tdd.types.ts'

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

/** One name a file exports, with whether the export is erased at run time (a type only). */
export type ExportEntry = {
	name: string
	typeOnly: boolean
}

/** The inputs of the read of which declined files a test file reads a lacking name from. */
export type TargetsLackingReadNamesParams = {
	/** The test file's path, relative to the root. */
	file: string
	/** The test file's text in the lot. */
	text: string
	/** The declined files, in the overlay's order. */
	targets: readonly string[]
	/** A declined file's text on the base (the base copy). */
	baseTextOf: (target: string) => string
	/** The same file's text in the lot. */
	lotTextOf: (target: string) => string
	/** Resolves a specifier to a local file first (aliases included). Default: relative specifiers only. */
	resolveModule?: ModuleResolver
}

/** The inputs of the read of the names a text reads that a target's base text does not export. */
export type LackingReadNamesParams = {
	/** The reading file's path, relative to the root. */
	file: string
	/** The reading file's text in the lot. */
	text: string
	/** The production files the lot adds or changes. */
	targets: readonly string[]
	/** A target's text on the base; undefined when the base does not hold it (it lacks every name read). */
	baseTextOf: (target: string) => string | undefined
	/** The same file's text in the lot. */
	lotTextOf: (target: string) => string
	/** Resolves a specifier to a local file first; a relative one falls back to the mapped candidate paths. Default: relative specifiers only. */
	resolveModule?: ModuleResolver
}
