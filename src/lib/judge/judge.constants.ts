/** The judge of a receipt: the build the running cli was made from. */

/** The paths of the cli's checkout a build is made from: what it compiles, and how. */
export const BUILD_SOURCES = ['src', 'tsup.config.ts'] as const

/** The version of the records the running cli writes; a record naming no judge was written before the first. */
export const RECORD_VERSION = 1
