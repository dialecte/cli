/** The variable naming the scratch root: set by the test suite and CI, it wins over every other root. */
export const SCRATCH_VARIABLE = 'DIALECTE_SCRATCH'

/** The scratch root's folder in the workspace's worktrees folder, beside the pool and the trash. */
export const WORKSPACE_SCRATCH_FOLDER = '_scratch'

/** The scratch root's folder in the system's temporary folder, when the cli runs outside every workspace. */
export const SYSTEM_SCRATCH_FOLDER = 'dialecte-scratch'

/** The file of each scratch folder naming the process that made it: prune tells live from leaked by it. */
export const SCRATCH_MARKER_FILE = 'scratch.json'

/** The message of the error thrown when a folder's marker and then its removal failed: `{folder}` the folder left. */
export const SCRATCH_FOLDER_LEFT =
	'the scratch marker could not be written and the folder could not be removed: {folder}'

/** The short POSIX folder a rehearsal hook's temporary folder is made in by default. */
export const POSIX_HOOK_FOLDER_ROOT = '/tmp'

/** The socket path limit of macOS (`sun_path`, the shorter of the POSIX systems). */
export const SOCKET_PATH_LIMIT = 104

/**
 * The longest socket a hook's tool makes under its `TMPDIR`: tsx's IPC pipe under an unresolved `os.tmpdir()`, uid and
 * pid at their widest; a tool that realpaths its `TMPDIR` is not covered: the 56-byte bound has no margin.
 */
export const LONGEST_TOOL_SOCKET_SUFFIX = '/tsx-4294967295/4294967295.pipe'

/** The length of the random suffix `mkdtemp` appends to a temporary folder's prefix. */
export const TEMPORARY_SUFFIX_LENGTH = 6
