import { join } from 'node:path'

/** Where `buildCli` puts the bin, below the folder it is given. */
export const BUILT_BIN = join('dist', 'cli.js')
/** The branch of a world's repository and of its bare remote. */
export const WORLD_BRANCH = 'main'

/** The root of the package under test: the folder its build runs in and ships from. */
export const PACKAGE_ROOT = join(import.meta.dirname, '..', '..', '..')
/** The package's tsup, run with node. */
export const TSUP_BIN = join(PACKAGE_ROOT, 'node_modules', 'tsup', 'dist', 'cli-default.js')
/** Leaves the declaration files out: the bin needs none, and they take most of a build's time. */
export const NO_DECLARATIONS_FLAG = '--no-dts'
/** A bound against a build that hangs (3 to 25 s of wall at a load of 22), never a measure of speed. */
export const BUILD_TIMEOUT_MS = 120_000
/** The folder the bundle resolves its imports from. */
export const DEPENDENCIES_FOLDER = 'node_modules'
