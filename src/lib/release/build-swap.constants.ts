/** Where `npm run build` writes; `--out-dir` writes elsewhere. */
export const OUT_DIR = 'dist'

/** The lock a swap is made under, from the package root: one per package. */
export const SWAP_LOCK = 'node_modules/.cache/dialecte-dist.lock'

/** How long a swap waits for another one's lock by default: a swap itself takes seconds. */
export const SWAP_LOCK_DEADLINE_MS = 60_000

/** The folder, from the package root, the build folders are made in: on the disk of `dist/`, so a rename moves. */
export const BUILD_CACHE_FOLDER = 'node_modules/.cache'

/** How the name of a run's build folder starts; the pid of the run and a random part follow. */
export const BUILD_FOLDER_PREFIX = 'dialecte-dist.build-'

/** The file moved into `dist/` last: the cli's bin, so it never runs ahead of the files it loads. */
export const LAST_SWAPPED_FILE = 'cli.js'

/** The one platform a file another process has open cannot be renamed over. */
export const HELD_FILE_PLATFORM = 'win32'

/** What a rename answers there while a process has the file open. */
export const HELD_FILE_CODES: readonly string[] = ['EPERM', 'EACCES', 'EBUSY']

/** How long one file of `dist/` is waited for, and the pause between two tries. */
export const HELD_FILE_WAIT_MS = 5_000
export const HELD_FILE_PAUSE_MS = 25

/** The flag tsup takes the out folder with, and every spelling of it. */
export const OUT_DIR_FLAG = '--out-dir'
export const OUT_DIR_FLAGS: readonly string[] = [OUT_DIR_FLAG, '--outDir', '-d']

/** The flag of a build that stays and writes its out folder again at each change. */
export const WATCH_FLAG = '--watch'

/** The flags tsup only prints for: it exits 0 and builds nothing. */
export const ASKING_FLAGS: readonly string[] = ['--help', '-h', '--version', '-v']

/** The exit code answered for a build a signal killed. */
export const KILLED_BUILD_EXIT = 1

export const WATCH_REFUSED =
	'--watch writes its folder in place: run npm run dev, or name an out folder with --out-dir; nothing built'

export const SWAP_LOCK_HELD =
	'dist/ not replaced: process {pid} holds {lock}; run npm run build again once it has ended'

export const BIN_NOT_BUILT =
	'dist/ not replaced: the build exited 0 without writing {bin}; nothing swapped'

export const TSUP_MISSING = 'tsup is not installed: run npm install, then npm run build'
