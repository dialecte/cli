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
 * The import shapes refused whatever they point at: an absolute path, a `file:` URL, a backslash, a percent escape (a
 * `%2e%2e` is a parent step to a URL resolver), an empty segment (`//`), a query or hash mark (a resolver cuts the path
 * there), a relative path that is not normalized (`./../`, an inner `/./`, a parent step after any name, a dotted name
 * such as `a.` or `...` included) and a directory (`..`, `../..`).
 */
export const NEVER_SHAPES = String.raw`^/|^file:|\\|%|//|[?#]|^\./\.\./|/\./|(^|/)([^./][^/]*|\.[^./][^/]*|\.\.[^/]+)/\.\.(/|$)|(^|/)\.\.?$`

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
