import type { PackageJson } from '../package-json.types.ts'
import type ts from 'typescript'

/** What a package declares as generated or as production, as one value handed to every judge of a run. */
export type PackageDeclaration = {
	/** `dialecte.tdd.production`. */
	productionFolders: readonly string[]
	/** `dialecte.generatedDocs` and the skills' `api.json` files. */
	generatedDocs: readonly string[]
	/** The kinds `tsconfig.build.json` leaves out by name; absent when it names none. */
	leftOut?: LeftOutKinds
}

/** The file patterns of a package's build config, each relative to `folder`, climbing patterns starting with `../`. */
export type LeftOutKinds = {
	/** The package's folder, as a full path. */
	folder: string
	include: readonly string[]
	/** The `exclude` patterns that name a kind of file. */
	exclude: readonly string[]
}

/** The text of the file at a full path; undefined when there is none. */
export type ConfigReader = (path: string) => string | undefined

/** A build config's source file, with the merged specs TypeScript's parser leaves on it. */
export type BuildConfigSource = ts.TsConfigSourceFile & {
	configFileSpecs?: {
		validatedIncludeSpecs?: readonly string[]
		validatedExcludeSpecs?: readonly string[]
	}
}

/** The kinds a build config leaves out, or why it cannot be read. */
export type LeftOutRead = { leftOut?: LeftOutKinds } | { unread: { why: string } }

/**
 * The declaration with the line to say when it is not the lot base's, or why none can be read: `unread.text` is the
 * complete refusal, its route included, printed as it is.
 */
export type PackageDeclarationRead =
	| { declaration: PackageDeclaration; note?: string }
	| { unread: { text: string } }

/** A file or folder of a commit git cannot read, by its path from the package's root, with git's reason. */
export type UnreadFile = { file: string; why: string }

/** What the worktree holds that must always read. */
export type WorkTree = { packageJson: PackageJson; leftOut?: LeftOutKinds }

export type WorkTreeRead = WorkTree | { unread: { text: string } }
