/** The cli floor of `dialecte lot`, `tdd` and `handover`: the words of its refusal and of its hints; `{command}` the command, `{name}` a value filled in. */

/** The refusal of a running cli older than the floor. */
export const FLOOR_REFUSAL_LINE =
	'{command}: this cli is {package} {running}, started as {started}, older than {floor} that {root} asks for ({source}); nothing done'

/** The refusal of a running cli whose version could not be read, with a floor to meet. */
export const UNREADABLE_VERSION_LINE =
	'{command}: this cli’s version could not be read ({version}), started as {started}, and {root} asks for {package} {floor} or newer ({source}); nothing done'

/** How the running cli is named: the path it was started by, and its real path when that differs. */
export const STARTED_AS_LINKED = '{invoked} ({real})'

/** How a running cli started with no path to name (`node -e`) is named. */
export const STARTED_AS_UNNAMED = 'no path'

/** What a running version that is missing reads as in the refusal. */
export const MISSING_VERSION = 'none'

/** Where a floor came from, as the refusal names it. */
export const FLOOR_SOURCE_TEXTS = {
	own: 'its package.json version',
	pin: '{field} {package} {spec}',
	installed: 'installed in node_modules, {field} {package} {spec}',
} as const

/** Added to a floor's source when it was read at the base branch's tip. */
export const AT_BRANCH_SUFFIX = ' at {branch}'

/** The hint of a floor read in the cli repository's main checkout: its own sources. */
export const OWN_CLI_HINT = 'run the repository’s own cli: node {root}/src/cli.ts {command} …'

/** The hint of a floor read in a linked worktree of the cli repository: the main checkout's build, its one judge. */
export const OWN_BUILD_HINT =
	'run the main checkout’s build: node {main}/dist/cli.js {command} … (npm run build in {main} first)'

/** The hint of a package's floor in a worktree: install there, or run the main checkout's own cli. */
export const PACKAGE_CLI_HINT =
	'fix: run npm install in {root}, or run the repository’s own cli from its main checkout: cd {main} && npx --no-install dialecte {command} …'

/** The hint of a package's floor in its main checkout, or outside git: install there. */
export const PACKAGE_INSTALL_HINT = 'fix: run npm install in {root}'

/** The hint of a running cli installed in the package itself, older than its pin. */
export const STALE_INSTALL_HINT =
	'the cli installed in {root} is older than its pin: run npm install in {root}'

/** The hint of a running cli started from a git checkout of the cli. */
export const CHECKOUT_UPDATE_HINT = 'or update that checkout: git -C {root} pull'

/** The refusal of a running cli started from a linked worktree of the cli repository, acting in that same repository. */
export const SELF_JUDGE_REFUSAL_LINE =
	'{command}: this cli runs from the linked worktree {worktree} (started as {started}), and a worktree never judges its own repository: run the main checkout’s build, node {main}/dist/cli.js {command} … (npm run build in {main} first); nothing done'

/** The refusal of a running cli started from a linked worktree whose main checkout git cannot read: refused, unjudged. */
export const SELF_JUDGE_UNREADABLE_LINE =
	'{command}: this cli runs from the linked worktree {worktree} (started as {started}), whose main checkout git cannot read, and a worktree never judges its own repository: run the main checkout’s build; nothing done'

/**
 * The refusal of a build whose checkout’s sources are no longer those it was built from: a rebuild may only be
 * running, so the command again comes first, then the build, then the sources while the build fails.
 */
export const STALE_BUILD_REFUSAL_LINE =
	'{command}: this cli was built from {built}, and the build sources of its checkout {checkout}, at {head}, are not those of that commit; a rebuild may be running after a merge, so run the command again; if it is still refused, npm run build in {checkout} (npm install first when package-lock.json moved), and while that build fails run the checkout’s own sources, node {checkout}/src/cli.ts {command} …, with {judgeVariable}={checkout}/src/cli.ts before a git commit; nothing done'

/** What a build stamped with no commit is said to be built from. */
export const UNKNOWN_BUILD_COMMIT = 'an unknown commit'

/** The start of an option word: never a lot, a brief or a folder. */
export const OPTION_PREFIX = '-'

/** A cli that is not the project's own install: `{started}` how it was started, `{place}` one of the two below. */
export const FOREIGN_CLI_LINE =
	'{command}: this cli was started from {started}, {place}, and {root} installs its own: run npm install in {root}, then npx --no-install dialecte {command} …; nothing done'
export const FOREIGN_PLACE_NPX_CACHE = 'in the npx cache'
export const FOREIGN_PLACE_ABOVE = 'above the repository'

/** The folder a package's installed dependencies live in. */
export const MODULES_FOLDER = 'node_modules'

/** The folder npx keeps the packages it downloads in. */
export const NPX_CACHE_FOLDER = '_npx'
