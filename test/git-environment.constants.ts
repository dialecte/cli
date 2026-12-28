import { join } from 'node:path'

/**
 * The identity git passes to a hook: a scratch repository sets its own, the hook's must not
 * override it.
 */
export const IDENTITY_ENVIRONMENT_VARIABLES = [
	'GIT_AUTHOR_NAME',
	'GIT_AUTHOR_EMAIL',
	'GIT_AUTHOR_DATE',
	'GIT_COMMITTER_NAME',
	'GIT_COMMITTER_EMAIL',
	'GIT_COMMITTER_DATE',
] as const

/**
 * Stops a scratch repository's git from looking for a repository above its folder, or below a
 * ceiling.
 */
export const DISCOVERY_ENVIRONMENT_VARIABLES = [
	'GIT_CEILING_DIRECTORIES',
	'GIT_DISCOVERY_ACROSS_FILESYSTEM',
] as const

/**
 * Git config given in the environment (`git -c` options, GIT_CONFIG_COUNT): the cli keeps it, a
 * scratch repository must not take a hook's.
 */
export const CONFIG_ENVIRONMENT_VARIABLES = [
	'GIT_CONFIG',
	'GIT_CONFIG_PARAMETERS',
	'GIT_CONFIG_COUNT',
] as const

/**
 * The suite's global git config (GIT_CONFIG_GLOBAL): no background maintenance, nothing else. A file, not the
 * environment's GIT_CONFIG_COUNT: git drops that for the receive-pack a local push runs in the other repository.
 */
export const SUITE_GIT_CONFIG_FILE = join(import.meta.dirname, 'suite.gitconfig')

/**
 * The folder name, inside the suite's guarded temporary folder, npm's global prefix points at for the whole suite: a
 * folder never created, so npx finds no machine-global package.
 */
export const SUITE_NPM_PREFIX_FOLDER = 'npm-prefix-absent'

/**
 * The folder name, inside the suite's guarded temporary folder, npm's cache points at for the whole suite: no test
 * reads the person's cache.
 */
export const SUITE_NPM_CACHE_FOLDER = 'npm-cache'
