/**
 * `npm run build` without a moment where `dist/` is missing: the build writes a folder of its own, whose files are
 * then renamed over those of `dist/`.
 */
import {
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	renameSync,
	rmdirSync,
	rmSync,
} from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'

import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { releasePidLock, takePidLock } from '../pid-lock.ts'
import { isProcessAlive } from '../process-alive.ts'
import { createSystemClock } from '../progress/system-clock.ts'
import {
	ASKING_FLAGS,
	BIN_NOT_BUILT,
	BUILD_CACHE_FOLDER,
	BUILD_FOLDER_PREFIX,
	HELD_FILE_CODES,
	HELD_FILE_PAUSE_MS,
	HELD_FILE_PLATFORM,
	HELD_FILE_WAIT_MS,
	KILLED_BUILD_EXIT,
	LAST_SWAPPED_FILE,
	OUT_DIR,
	OUT_DIR_FLAG,
	OUT_DIR_FLAGS,
	SWAP_LOCK,
	SWAP_LOCK_DEADLINE_MS,
	SWAP_LOCK_HELD,
	WATCH_FLAG,
	WATCH_REFUSED,
} from './build-swap.constants.ts'

import type { Clock } from '../progress/clock.types.ts'
import type { BuildAndSwapParams } from './build-swap.types.ts'

/**
 * Builds the package in a folder of its own, then moves its files into `dist/` once the build succeeds, one swap at a
 * time under a pid lock, so `dist/` is never missing nor a file of it half written. A build that exits 0 without the
 * bin swaps nothing: it is refused, unless it only printed help or a version. Arguments naming an out folder go
 * to the build as they are, with no swap; `--watch` without one is refused. Answers the build's exit code, a failure
 * when a signal killed it; rejects when refused.
 */
export async function buildAndSwap(params: BuildAndSwapParams): Promise<number> {
	const { root, args, runBuild } = params
	const flags = args.map(flagOf)
	if (flags.some((flag) => OUT_DIR_FLAGS.includes(flag))) {
		const exitCode = await runBuild({ root, args })
		return exitCode ?? KILLED_BUILD_EXIT
	}
	if (flags.includes(WATCH_FLAG)) throw new Error(WATCH_REFUSED)

	const cache = join(root, BUILD_CACHE_FOLDER)
	mkdirSync(cache, { recursive: true })
	sweepLeftBuilds(cache)
	const built = mkdtempSync(join(cache, `${BUILD_FOLDER_PREFIX}${process.pid}-`))
	try {
		const exitCode = await runBuild({
			root,
			args: [...args, OUT_DIR_FLAG, relative(root, built)],
		})
		if (exitCode !== 0) return exitCode ?? KILLED_BUILD_EXIT
		if (!existsSync(join(built, LAST_SWAPPED_FILE))) {
			if (writesNothing({ flags, built })) return exitCode
			throw new Error(fillMessage({ template: BIN_NOT_BUILT, values: { bin: LAST_SWAPPED_FILE } }))
		}
		const clock = params.clock ?? createSystemClock()
		const deadlineMs = params.lockDeadlineMs ?? SWAP_LOCK_DEADLINE_MS
		swapUnderLock({ root, built, deadlineMs, clock })
		return exitCode
	} finally {
		rmSync(built, { recursive: true, force: true })
	}
}

/** Whether the run only asked tsup to print: an asking flag, and no file in the build folder. */
function writesNothing(params: { flags: string[]; built: string }): boolean {
	return (
		params.flags.some((flag) => ASKING_FLAGS.includes(flag)) &&
		filesUnder(params.built).length === 0
	)
}

/** The flag an argument names, its `=value` left out. */
function flagOf(argument: string): string {
	return argument.split('=')[0] ?? argument
}

/** Removes the build folders a killed run left: those whose process is gone. */
function sweepLeftBuilds(cache: string): void {
	for (const name of readdirSync(cache)) {
		if (!name.startsWith(BUILD_FOLDER_PREFIX)) continue
		const pid = Number(name.slice(BUILD_FOLDER_PREFIX.length).split('-')[0])
		if (Number.isSafeInteger(pid) && pid > 0 && !isProcessAlive(pid))
			rmSync(join(cache, name), { recursive: true, force: true })
	}
}

/** Moves the build into `dist/` while holding the swap lock; refused when a live process keeps it. */
function swapUnderLock(params: {
	root: string
	built: string
	deadlineMs: number
	clock: Clock
}): void {
	const lockPath = join(params.root, SWAP_LOCK)
	const take = takePidLock({ lockPath, deadlineMs: params.deadlineMs })
	if ('heldBy' in take) {
		const values = { pid: String(take.heldBy.pid), lock: SWAP_LOCK }
		throw new Error(fillMessage({ template: SWAP_LOCK_HELD, values }))
	}
	try {
		swapFolder({ from: params.built, into: join(params.root, OUT_DIR), clock: params.clock })
	} finally {
		releasePidLock({ lockPath })
	}
}

/**
 * Renames each file of `from` over its counterpart in `into`, the bin last, then deletes the files of `into` that
 * `from` did not hold and the folders left empty. `into` itself is neither removed nor renamed.
 */
function swapFolder(params: { from: string; into: string; clock: Clock }): void {
	const { from, into, clock } = params
	mkdirSync(into, { recursive: true })
	const files = filesUnder(from)
	const others = files.filter((file) => file !== LAST_SWAPPED_FILE)
	const last = files.filter((file) => file === LAST_SWAPPED_FILE)
	for (const file of [...others, ...last]) {
		const target = join(into, file)
		clearWay({ into, file })
		mkdirSync(dirname(target), { recursive: true })
		renameOnceFree({ from: join(from, file), to: target, clock })
	}
	const swapped = new Set(files)
	for (const stale of filesUnder(into).filter((file) => !swapped.has(file)))
		rmSync(join(into, stale), { force: true })
	pruneEmptyFolders(into)
}

/**
 * Renames, waiting for a file another process has open: on Windows the refusal is tried again until the wait of this
 * file has passed, then thrown as it came. Anything else is thrown at the first try.
 */
function renameOnceFree(params: { from: string; to: string; clock: Clock }): void {
	const { from, to, clock } = params
	const deadline = clock.now() + HELD_FILE_WAIT_MS
	for (;;) {
		try {
			renameSync(from, to)
			return
		} catch (error) {
			if (!isHeldFile(error) || clock.now() >= deadline) throw error
			clock.sleep(HELD_FILE_PAUSE_MS)
		}
	}
}

/** Whether a rename was refused because a process has the file open. */
function isHeldFile(error: unknown): boolean {
	const code = (error as NodeJS.ErrnoException).code
	return process.platform === HELD_FILE_PLATFORM && HELD_FILE_CODES.includes(code ?? '')
}

/**
 * Removes what stands where `file` or one of its folders goes in `into` and cannot be renamed over: a file where a
 * folder goes, a folder where the file goes, or a name that differs only by letter case on a disk that ignores it (a
 * rename would keep the old name, then deleted as stale).
 */
function clearWay(params: { into: string; file: string }): void {
	const segments = params.file.split(sep)
	let folder = params.into
	for (const [index, segment] of segments.entries()) {
		const path = join(folder, segment)
		const found = lstatSync(path, { throwIfNoEntry: false })
		if (found === undefined) return
		const wantsFolder = index < segments.length - 1
		if (found.isDirectory() !== wantsFolder || !readdirSync(folder).includes(segment)) {
			rmSync(path, { recursive: true, force: true })
			return
		}
		folder = path
	}
}

/** Removes every folder under `root` that holds nothing, the deepest first. */
function pruneEmptyFolders(root: string): void {
	const folders = readdirSync(root, { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => join(entry.parentPath, entry.name))
		.sort((left, right) => right.length - left.length)
	for (const folder of folders) if (readdirSync(folder).length === 0) rmdirSync(folder)
}

/** The files at any depth of `folder`, by their path from it. */
function filesUnder(folder: string): string[] {
	return readdirSync(folder, { recursive: true, withFileTypes: true })
		.filter((entry) => !entry.isDirectory())
		.map((entry) => relative(folder, join(entry.parentPath, entry.name)))
}
