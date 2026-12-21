/** The folder whose files may import only from itself, from Node builtins and from declared packages. */
export const FACTORY_FOLDER = 'src/factory'

/** The source file extensions the boundary judges. */
export const SOURCE_EXTENSIONS: readonly string[] = [
	'ts',
	'mts',
	'cts',
	'tsx',
	'js',
	'mjs',
	'cjs',
	'jsx',
]

/**
 * The one character class a specifier may hold, as a pattern for the characters outside it: ASCII letters and digits,
 * `_ . / @ -`, and the colon of `node:`. Whitespace, control and non-ASCII characters, escapes, backslashes, query and
 * hash marks all fall outside it.
 */
export const DISALLOWED_SPECIFIER_CHARACTER = String.raw`[^A-Za-z0-9_./@:-]`

/**
 * A colon anywhere but right after a leading `node` (and only once): `file:`, `data:`, `http:`, a drive letter, an
 * upper-case `Node:` or a second colon all fall outside the one scheme a specifier may carry.
 */
export const COLON_OUTSIDE_NODE_SCHEME = String.raw`^([^:]{0,3}|[^:]{5,}|[^n:][^:]{3}|n[^o:][^:]{2}|no[^d:][^:]|nod[^e:]):|:[^:]*:`

/**
 * The path shapes refused whatever they point at: an absolute path, an empty segment (`//`), a relative path that is
 * not normalized (`./../`, an inner `/./`, a parent step after any name, a dotted name such as `a.` or `...` included)
 * and a directory (`..`, `../..`).
 */
export const PATH_SHAPES = String.raw`^/|//|^\./\.\./|/\./|(^|/)([^./][^/]*|\.[^./][^/]*|\.\.[^/]+)/\.\.(/|$)|(^|/)\.\.?$`

/**
 * The import shapes refused whatever they point at: a character outside the allow-list, a colon outside `node:`, and
 * a path shape that is not a normalized relative path.
 */
export const NEVER_SHAPES = [
	DISALLOWED_SPECIFIER_CHARACTER,
	COLON_OUTSIDE_NODE_SCHEME,
	PATH_SHAPES,
].join('|')

/** What a refused import says. */
export const FACTORY_IMPORT_MESSAGE =
	'src/factory imports only src/factory, Node builtins and declared packages, by a normalized relative path: move the module under src/factory, or give the factory its own'

/** The modules outside the factory it may still import: the ones that have not moved under it yet. */
export const PENDING_CROSSINGS: readonly string[] = [
	'src/lib/process-alive.ts',
	'src/lib/process-start-time.ts',
	'src/lib/pid-lock.ts',
	'src/lib/progress/clock.types.ts',
	'src/lib/progress/interrupt-forwarding.ts',
	'src/lib/progress/process-tree.ts',
	'src/lib/progress/progress.constants.ts',
	'src/lib/progress/system-clock.ts',
	'src/lib/stations/station-agents.constants.ts',
	'src/lib/stations/station-agents.types.ts',
	'src/lib/models/model-tiers.types.ts',
	'src/lib/store/state-folder.ts',
	'src/lib/store/store.types.ts',
	'test/fake-clock.ts',
	'test/json-schema-faults.ts',
	'test/json-schema-faults.types.ts',
]
