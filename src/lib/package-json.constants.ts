import type { DeclaredSpec, ManifestFieldShape, PackageJson } from './package-json.types.ts'

/** A package's manifest file name. */
export const PACKAGE_MANIFEST_FILE = 'package.json'

/** The dependency fields a package declares another package in, in the order a declared spec is read from. */
export const DECLARING_FIELDS: ReadonlyArray<DeclaredSpec['field']> = [
	'dependencies',
	'devDependencies',
	'optionalDependencies',
	'peerDependencies',
]

/** The one empty manifest: a root that holds no package.json, never a read that failed. */
export const NO_MANIFEST: PackageJson = Object.freeze({})

/** The sentence of a package.json that cannot be read, and the route a plain printer adds to it. */
export const MANIFEST_TEXTS = {
	unread: '{path} cannot be read: {problem}',
	route: '; fix it, then run the command again',
} as const

/** Why a package.json cannot be read, as `MANIFEST_TEXTS.unread`'s `{problem}` says it. */
export const MANIFEST_PROBLEMS = {
	unparsable: 'it is not JSON',
	notAnObject: 'it is no JSON object',
	wrongField: '"{field}" must be {shape}',
} as const

/**
 * The fields the manifest reader checks, a parent before its children: those whose silent misread lowers a guard. A
 * field with its own reader rule (`dialecte.gate`, `dialecte.changelog`, ...) is left to that rule.
 */
export const MANIFEST_FIELD_SHAPES: readonly ManifestFieldShape[] = [
	{ path: ['name'], check: 'text', shape: 'a text' },
	{ path: ['dialecte'], check: 'object', shape: 'an object' },
	{ path: ['dialecte', 'baseBranch'], check: 'text', shape: 'a branch name' },
	{ path: ['dialecte', 'risk'], check: 'object', shape: 'an object' },
	{ path: ['dialecte', 'risk', 'high'], check: 'texts', shape: 'a list of globs' },
	{ path: ['dialecte', 'tdd'], check: 'object', shape: 'an object' },
	{ path: ['dialecte', 'tdd', 'production'], check: 'texts', shape: 'a list of folders' },
]
