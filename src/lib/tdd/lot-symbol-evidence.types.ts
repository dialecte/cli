import type { ModuleResolver } from './tdd.types.ts'
import type { TestCodePath } from './test-code-presence.types.ts'

/**
 * What the lot adds that a test file reads, per file and production target, sorted by file then target. `names` are
 * the names read that the target's base text does not export and the lot's text exports as a value (not only as a
 * type); for a target the base does not hold (`entirelyNew`) every name read is listed. `*`: the namespace passed on
 * whole, or a side-effect import of a target the base lacks. `keys` are the dotted keys read that an exported object
 * or enum of the base's text lacks and the lot's writes; absent when there are none.
 */
export type LotSymbolEvidence = readonly {
	file: string
	target: string
	names: readonly string[]
	keys?: readonly string[]
	entirelyNew: boolean
}[]

/** The inputs of the read of the symbols the lot adds that a test reads. */
export type LotSymbolEvidenceParams = {
	/** The roots of the walk (the test file), each read when it matches SOURCE_FILE_PATTERN. */
	files: readonly TextFile[]
	/**
	 * The pool the walk may reach: the overlaid production files and the test-code dependencies, each read only when
	 * reachable from `files` through a value import, export-from, dynamic `import()` or `require`.
	 */
	overlaid: readonly TextFile[]
	/** The production paths the lot adds, renames to or modifies, not overlaid (`targetsOf`). */
	targets: readonly string[]
	/** Resolves a specifier to a local file first; a relative one falls back to the mapped candidate paths. */
	resolveModule: ModuleResolver
	/** A target's text on the base; undefined when the base does not hold the file. */
	baseTextOf: (path: string) => string | undefined
	/** A target's text in the lot. */
	lotTextOf: (path: string) => string
}

/** The inputs of the choice of the production targets of a lot. */
export type TargetsOfParams = {
	/** The presence map's paths: every path the change touches since the base. */
	paths: ReadonlyMap<string, TestCodePath>
	/** Whether a path is production code (the run passes the lot's own predicate). */
	isProduction: (path: string) => boolean
	/** The overlay: its overlaid files are never targets, its declined ones are targets like any other. */
	overlay: { overlaid?: readonly string[]; declined?: readonly string[] }
}

/** A file's path and its text. */
export type TextFile = { path: string; text: string }

/** What every file's read shares in one base run: the production targets and the module resolver. */
export type SharedEvidenceInputs = {
	targets: readonly string[]
	resolveModule: ModuleResolver
}
