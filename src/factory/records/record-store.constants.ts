/**
 * The record store keeps each stream on a ref: `refs/atelier/<stream>` for shared records, `refs/atelier-local/<stream>`
 * for local ones. The cli never pushes `refs/atelier-local`, but a `git push --mirror` would send it.
 */
export const REF_ROOTS = { shared: 'refs/atelier', local: 'refs/atelier-local' } as const

/** The subject kind a stream is made from, and its stream's first part. */
export const LOT_STREAM = { subjectKind: 'lot', prefix: 'lots/' } as const

/**
 * The one spelling of a stream's name. A ref is a file name: on a disk that ignores case, two cases of one name are one
 * ref.
 */
export const STREAM_NAME_PATTERN = /^[0-9a-z][0-9a-z._/-]*$/

/** The most bytes of one record's file, its newline included (64 KiB). */
export const MOST_RECORD_BYTES = 65_536

/** How many times a record is composed while its stream keeps moving, when the caller gives no number. */
export const DEFAULT_TRIES = 30

/** The author and committer of every record commit: no person or machine is named. */
export const RECORD_IDENTITY = { name: 'atelier', email: 'atelier@invalid' } as const

export const RECORD_COMMIT_MESSAGE = 'record'

/** The most bytes a git command of the store may answer; a larger output is refused, never cut. */
export const MOST_GIT_OUTPUT_BYTES = 1e8

/**
 * Given to every git command: no hook of the hooks folder and no file system monitor runs, no shared index file is
 * left, and a commit names no encoding of the person's.
 */
export const GIT_SETTINGS: readonly string[] = [
	'core.hooksPath=/dev/null',
	'core.splitIndex=false',
	'core.fsmonitor=false',
	'i18n.commitEncoding=UTF-8',
]

/** The config keys that make a hook defined in git config, which `core.hooksPath` does not stop. */
export const CONFIGURED_HOOK_KEYS = {
	pattern: '^hook\\..*\\.event$',
	prefix: 'hook.',
	suffix: '.event',
} as const

/** The variable `--config-env` reads to disable a configured hook: its name may hold `=`, which `-c` would split at. */
export const HOOK_DISABLED = { variable: 'ATELIER_HOOK_DISABLED', value: 'false' } as const

/** Given to the ref swap: git waits this long for another writer's lock. */
export const SWAP_SETTINGS: readonly string[] = [
	'core.filesRefLockTimeout=2000',
	'reftable.lockTimeout=2000',
]

/**
 * The variables that point git at a repository, an index or an object folder, dropped from the store's git. The same
 * names as REPOSITORY_ENVIRONMENT_VARIABLES of `src/lib/git-environment.constants.ts`, which the factory may not import,
 * plus GIT_CONFIG.
 */
export const DROPPED_GIT_VARIABLES: readonly string[] = [
	'GIT_DIR',
	'GIT_WORK_TREE',
	'GIT_COMMON_DIR',
	'GIT_IMPLICIT_WORK_TREE',
	'GIT_PREFIX',
	'GIT_INDEX_FILE',
	'GIT_OBJECT_DIRECTORY',
	'GIT_ALTERNATE_OBJECT_DIRECTORIES',
	'GIT_SHALLOW_FILE',
	'GIT_GRAFT_FILE',
	'GIT_NO_REPLACE_OBJECTS',
	'GIT_REPLACE_REF_BASE',
	// where the refs are kept, which part of them, a hook's held-back objects, another config file or attribute tree
	'GIT_REFERENCE_BACKEND',
	'GIT_NAMESPACE',
	'GIT_QUARANTINE_PATH',
	'GIT_CONFIG',
	'GIT_ATTR_SOURCE',
]

/** Set for every git command of the store. */
export const GIT_ENVIRONMENT = {
	GIT_NO_REPLACE_OBJECTS: '1',
	GIT_OPTIONAL_LOCKS: '0',
	LC_ALL: 'C',
	// a partial clone's missing object is refused, never fetched
	GIT_NO_LAZY_FETCH: '1',
} as const

/** The name of the folder, inside the git folder, that holds the temporary index of one append. */
export const INDEX_FOLDER_PREFIX = 'atelier-index-'

/** The mode of a record's file in its tree. */
export const RECORD_FILE_MODE = '100644'

/** Why an append or a read is refused; never a record's value. */
export const STORE_WHYS = {
	streamName: 'git takes no ref for the stream {stream}',
	streamSpelling:
		"{stream} is not a stream name: lower-case letters, digits, '.', '_', '-' and '/' only",
	notComposed: 'not a composed record',
	anotherId: 'compose answered another id than at its first call',
	otherKind: 'a record of another kind than the one appended',
	otherVisibility: 'not the visibility of its kind',
	otherSubject: 'a subject of another stream',
	tooLarge: 'larger than {bytes} bytes',
	notPlainJson: 'not plain JSON data',
	keptMoving: '{ref} moved at each of {tries} tries',
	outputTooLarge: 'output larger than {bytes} bytes',
	notCommit: '{ref} is not a commit',
	symbolicRef: '{ref} is a symbolic ref',
	refsFolder: 'the refs folder of {ref} cannot be read: {code}',
	olderVersion: 'not the newest version of its kind',
	notWrittenAt: 'not a time that exists',
} as const

/** Why a stream is damaged. */
export const DAMAGE_WHYS = {
	parents: 'damaged: a commit with two parents',
	noRecord: 'damaged: a commit that adds no record',
	notOnlyAdded: 'damaged: a commit that changes or deletes a file',
	notRecordPath: 'damaged: a file that is not at the path of a record',
	notFile: 'damaged: not a file',
	notJson: 'damaged: not JSON',
	otherPath: 'damaged: its path does not match its kind and id',
	otherVisibility: 'damaged: its visibility is not that of its ref',
} as const
