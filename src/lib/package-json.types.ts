import type { GateStep } from './gate/gate-config.types.ts'

/** The part of a package.json the contributor commands read. */
export type PackageJson = {
	name?: string
	version?: string
	/** The package's bins: a path (the bin takes the package's name) or a map of bin names to paths. */
	bin?: unknown
	/** The entry points the package ships: a package without one has no runtime api. */
	exports?: unknown
	scripts?: Record<string, string>
	dependencies?: Record<string, string>
	devDependencies?: Record<string, string>
	optionalDependencies?: Record<string, string>
	peerDependencies?: Record<string, string>
	dialecte?: DialecteField
}

/** `"dialecte"` in a package's package.json: what the contributor commands need to know about it. */
export type DialecteField = {
	/** Extended regular expressions of text never committed in this package (its standard's names). */
	referencePatterns?: string[]
	/**
	 * Labels of generic patterns this package commits on purpose (an app citing its tickets: `ticket number`,
	 * `acceptance criterion`, `plan tag`); a citation of a standard is never allowed.
	 */
	allowReferences?: string[]
	/** Files a docs build rewrites that are restored byte for byte after `gate --full`. */
	generatedDocs?: string[]
	/** The branch work is merged into (`main` when not said): `worktree add` starts from it, `worktree prune` compares with it. */
	baseBranch?: string
	/** `contributor` (a package of the Dialecte family) or `consumer` (an app; the default). */
	profile?: string
	/** The package steps of `dialecte contrib`, replacing the default ones (`docs`, `type-bench`). */
	contrib?: { steps?: GateStep[]; skip?: Record<string, string> }
	/**
	 * Steps that replace the default ones of `dialecte gate`; `skip` maps the name of a default step to the reason
	 * the package opts out of it.
	 */
	gate?: {
		fast?: GateStep[]
		full?: GateStep[]
		release?: GateStep[]
		/** The steps `gate --hook` runs; absent: every full step. */
		hook?: GateStep[]
		skip?: Record<string, string>
	}
	/**
	 * `dialecte tdd`: `production` lists folders (`src/test`) whose files are production code although
	 * their name says test (a package's test entry): only the test files, fixtures, snapshots and
	 * `*.script.ts` under them stay test code.
	 */
	tdd?: { production?: string[] }
	/**
	 * `dialecte changelog` / contrib's changelog row: `asking` lists the package's own files (a folder ends in `/`)
	 * that ask for a changelog fragment, beside `README.md` and `doc/`. Read as given: a value that is no list of
	 * paths fails the row.
	 */
	changelog?: { asking?: unknown }
	/**
	 * Ignored folders, relative to this package root and ending with `/` (`coverage/`), that a build or a run
	 * rebuilds: a worktree removal may delete them. Read from the main checkout's package.json only; an entry of
	 * another shape (absolute, climbing with `..`, without its trailing `/`, not a string) counts for nothing.
	 */
	rebuiltIgnored?: unknown[]
	/** `risk.high`: globs of the files whose change makes a lot high risk whatever its size. */
	risk?: { high?: string[] }
	/** The cli's step-events capability: 1 or higher when it writes step events (read by `worktreeCli`; any other value counts for nothing). */
	stepEvents?: unknown
}

/** A dependency a manifest declares: the field it sits in and its spec. */
export type DeclaredSpec = {
	field: 'dependencies' | 'devDependencies' | 'optionalDependencies' | 'peerDependencies'
	spec: string
}

/**
 * A package.json's version as a reader finds it: the version, absent (no file or no version field), or unreadable (it
 * does not parse or the field is no string).
 */
export type VersionRead = { version: string } | { absent: true } | { unreadable: true }

/** Why a package.json cannot be read: no JSON, no JSON object, or a checked field of another shape. */
export type ManifestProblem =
	| { kind: 'unparsable' }
	| { kind: 'not-an-object' }
	| { kind: 'wrong-field'; field: string; shape: string }

/** A package.json that cannot be read: where, why, and the cli's own sentence for it (never the parser's text). */
export type ManifestUnread = { path: string; problem: ManifestProblem; text: string }

/** What a package.json text holds: the manifest, or why it cannot be read. */
export type ManifestText = { manifest: PackageJson } | { unread: ManifestUnread }

/** The manifest at a root, or why it cannot be read; a root without a package.json declares nothing (`origin: 'none'`). */
export type ManifestRead =
	| { manifest: PackageJson; origin: 'package.json' | 'none' }
	| { unread: ManifestUnread }

/** One field the manifest reader checks: its keys from the root, how, and the shape it must have, in words. */
export type ManifestFieldShape = {
	path: readonly string[]
	check: 'text' | 'object' | 'texts'
	shape: string
}
