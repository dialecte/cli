/** Read-only git questions the contributor commands ask about the repository they run in. */
import { spawnSync } from 'node:child_process'
import { existsSync, realpathSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'

import { endedBySignalOf } from '../factory/ended-by-signal.ts'
import { onDiskPathOf, realPathOf } from './file-system.ts'
import {
	CAT_FILE_HEADER_PATTERN,
	FETCH_ENVIRONMENT,
	FETCH_FAILED_LINE,
	FETCH_TIMEOUT_MS,
	GIT_FLOOR,
	GIT_PROBE_READ,
	GIT_READ_ENVIRONMENT,
	GIT_VERSION_PATTERN,
	ORIGIN_REMOTE,
} from './git.constants.ts'
import { fillMessage } from './knowledge/standard/fill-message.ts'
import { LOT_FILE_PATTERN } from './worktree/worktree.constants.ts'

import type { GitProbe } from './git-probe.types.ts'
import type { SpawnSyncReturns } from 'node:child_process'

/**
 * Runs git in `root` once, the cli's one read spawn: paths as they are (`core.quotePath=false`), never an optional lock,
 * a 1e8 buffer; answers what the spawn gave (status, signal, output, a start error), never a throw.
 */
function runGit(params: {
	root: string
	args: string[]
	/** Variables set for this command only, over the cli's environment (`GIT_INDEX_FILE`). */
	environment?: NodeJS.ProcessEnv
	/** What git reads on its standard input (`--stdin`): no limit on the length of an argument list. */
	input?: string
}): SpawnSyncReturns<string> {
	// paths as they are (`été.ts`), not octal-quoted
	return spawnSync('git', ['-c', 'core.quotePath=false', ...params.args], {
		cwd: params.root,
		encoding: 'utf8',
		input: params.input,
		maxBuffer: 1e8,
		// a status or diff never refreshes the index behind a commit running at the same time
		env: { ...process.env, ...GIT_READ_ENVIRONMENT, ...params.environment },
	})
}

/**
 * Why a spawn of git in `root` answered no status: the folder that is not there, what the spawn gave, or the signal;
 * undefined when git answered a status (its own output then says why).
 */
function noStatusReasonOf(params: {
	root: string
	result: SpawnSyncReturns<string | Buffer>
}): string | undefined {
	const { status, error, signal } = params.result
	if (status !== null) return undefined
	const ended = endedBySignalOf(params.result)
	if (ended !== undefined) return ended
	// a missing folder is reported as `spawnSync git ENOENT`, naming git and not the folder
	if (error !== undefined)
		return existsSync(params.root) ? error.message : `no folder ${params.root}`
	return `ended by ${signal}`
}

/** Runs git in `root` and answers its standard output; throws with why when it fails or did not run. */
export function readGit(params: {
	root: string
	args: string[]
	/** Variables set for this command only, over the cli's environment (`GIT_INDEX_FILE`). */
	environment?: NodeJS.ProcessEnv
	/** What git reads on its standard input (`--stdin`): no limit on the length of an argument list. */
	input?: string
}): string {
	const result = runGit(params)
	if (result.status !== 0) {
		const reason =
			noStatusReasonOf({ root: params.root, result }) ?? (result.stderr || result.stdout).trim()
		throw new Error(`git ${params.args.join(' ')}: ${reason}`)
	}
	return result.stdout
}

/**
 * Runs git in `root` and tells git's "no" from a read that failed: `yes` with the output, `no` for a status the caller
 * listed in `noExit`, else `failed` naming the read; never a throw.
 */
export function probeGit(params: {
	root: string
	args: string[]
	noExit?: number[]
	/** What git reads on its standard input (`--stdin`). */
	input?: string
	/**
	 * git's messages untranslated, and an exit 0 with an error line (no `warning:`) is a failed read too; `failed`
	 * then ends with git's words.
	 */
	clean?: boolean
}): GitProbe<string> {
	const result = runGit({
		...params,
		// untranslated messages: the `warning:` prefix is then told from an error
		environment: params.clean ? { LC_ALL: 'C' } : undefined,
	})
	const read = fillMessage({
		template: GIT_PROBE_READ,
		values: { args: params.args.join(' '), root: params.root },
	})
	const failed = {
		failed: true as const,
		read: params.clean
			? `${read}: ${noStatusReasonOf({ root: params.root, result }) ?? result.stderr.trim()}`
			: read,
	}
	// git did not start, or died of a signal: no status to read
	if (result.error !== undefined || result.status === null) return failed
	if (result.status === 0)
		return params.clean && holdsErrorLine(result.stderr) ? failed : { yes: result.stdout }
	return (params.noExit ?? []).includes(result.status) ? { no: true } : failed
}

/** True when git wrote a line on its standard error that is no warning. */
function holdsErrorLine(stderr: string): boolean {
	return stderr.split('\n').some((line) => line !== '' && !line.startsWith('warning:'))
}

/**
 * The text of `path` at the commit `ref` in the repository at `root`: `no` when the commit lists no such path, `failed`
 * naming the read when the commit or the file cannot be read.
 */
export function probeFileAtRef(params: {
	root: string
	ref: string
	path: string
	/** As `probeGit`'s: `failed` ends with git's words. */
	clean?: boolean
}): GitProbe<string> {
	const { root, clean } = params
	// `show` exits 128 for a missing path and a bad commit alike: the listing tells them apart
	const listed = probeGit({
		root,
		clean,
		args: ['ls-tree', '--name-only', params.ref, '--', params.path],
	})
	if (!('yes' in listed)) return listed
	if (listed.yes === '') return { no: true }
	return probeGit({ root, clean, args: ['show', `${params.ref}:./${params.path}`] })
}

/** `readGit`, undefined instead of a throw when git fails (an unknown ref, a missing object). */
export function tryReadGit(params: { root: string; args: string[] }): string | undefined {
	try {
		return readGit(params)
	} catch {
		return undefined
	}
}

/** HEAD's commit as a full sha; undefined in a repository with no commit yet. */
export function readHeadOrNone(root: string): string | undefined {
	return (
		tryReadGit({ root, args: ['rev-parse', '--verify', '--quiet', 'HEAD^{commit}'] })?.trim() ||
		undefined
	)
}

/** The commit `ref` names, as a full sha; undefined when it names none. */
export function readCommitOrNone(params: { root: string; ref: string }): string | undefined {
	return (
		tryReadGit({
			root: params.root,
			args: ['rev-parse', '--verify', '--quiet', `${params.ref}^{commit}`],
		})?.trim() || undefined
	)
}

/** `readGit`'s output as git wrote it, bytes never decoded (a path that is no UTF-8 kept byte for byte). */
export function readGitBytes(params: {
	root: string
	args: string[]
	/** What git reads on its standard input (`--stdin`). */
	input?: string
}): Buffer {
	const result = spawnSync('git', ['-c', 'core.quotePath=false', ...params.args], {
		cwd: params.root,
		input: params.input,
		maxBuffer: 1e8,
		env: { ...process.env, ...GIT_READ_ENVIRONMENT },
	})
	if (result.status !== 0) {
		const reason =
			noStatusReasonOf({ root: params.root, result }) ?? result.stderr.toString().trim()
		throw new Error(`git ${params.args.join(' ')}: ${reason}`)
	}
	return result.stdout
}

/**
 * The text of each file (relative to `root`) as `revision` holds it, all read in one `git cat-file --batch` call; a
 * file the revision does not hold is absent from the map, and every file is when git fails (an unknown revision, not
 * a repository).
 */
export function readFilesAtRevision(params: {
	root: string
	revision: string
	files: readonly string[]
}): Map<string, string> {
	const texts = new Map<string, string>()
	if (params.files.length === 0) return texts
	const result = spawnSync('git', ['cat-file', '--batch'], {
		cwd: params.root,
		input: params.files.map((file) => `${params.revision}:./${file}\n`).join(''),
		maxBuffer: 1e9,
		env: { ...process.env, ...GIT_READ_ENVIRONMENT },
	})
	if (result.status !== 0) return texts
	const output = result.stdout
	let offset = 0
	for (const file of params.files) {
		const headerEnd = output.indexOf(0x0a, offset)
		if (headerEnd === -1) break
		const header = output.subarray(offset, headerEnd).toString('utf8')
		offset = headerEnd + 1
		// `<oid> <type> <size>` then the content and a newline, else `<object> missing` (or `ambiguous`) alone
		const found = CAT_FILE_HEADER_PATTERN.exec(header)
		if (found === null) continue
		const end = offset + Number(found.groups?.size)
		if (found.groups?.type === 'blob')
			texts.set(file, output.subarray(offset, end).toString('utf8'))
		offset = end + 1
	}
	return texts
}

/**
 * The bytes of `file` (relative to the repository root) as the index of `root` holds it, never decoded; undefined
 * only when the index holds no entry for it. An unmerged path (a conflict's stages 1-3) throws, as does any other
 * failure (a missing object, not a repository), with git's message.
 */
export function readStagedFile(params: { root: string; file: string }): Buffer | undefined {
	const stages = readGit({
		root: params.root,
		args: ['ls-files', '--stage', '-z', '--', params.file],
	})
		.split('\0')
		.filter(Boolean)
		.filter((entry) => entry.slice(entry.indexOf('\t') + 1) === params.file)
		// `<mode> <object> <stage>\t<path>`
		.map((entry) => entry.slice(0, entry.indexOf('\t')).split(' ')[2])
	if (stages.length === 0) return undefined
	if (stages.some((stage) => stage !== '0'))
		throw new Error(`${params.file} is unmerged in the index (a conflict not resolved)`)
	return readGitBytes({ root: params.root, args: ['show', `:${params.file}`] })
}

/**
 * Files changed against HEAD, staged or not, and new files git does not ignore; deleted files left out
 * unless asked. Relative to the repository root, sorted. The lot declaration (`.dialecte/lot.json`) is
 * never part of a change: the orchestrator writes it for the gate, nobody commits it.
 */
export function listChangedFiles(params: {
	root: string
	withDeleted?: boolean
	/** The commit the change is read from (`rules --base`); HEAD when left out. */
	since?: string
}): string[] {
	const filter = params.withDeleted ? [] : ['--diff-filter=d']
	const changed = readGit({
		root: params.root,
		args: ['diff', '--name-only', '--relative', '--no-renames', ...filter, params.since ?? 'HEAD'],
	})
	const untracked = readGit({
		root: params.root,
		args: ['ls-files', '--others', '--exclude-standard'],
	})
	return [...new Set(`${changed}\n${untracked}`.split('\n').filter(Boolean))]
		.filter((file) => !LOT_FILE_PATTERN.test(file))
		.sort()
}

/** Files under `folder` git tracks or would add (ignored ones left out), relative to `root`, sorted. */
export function listRepositoryFiles(params: { root: string; folder: string }): string[] {
	return readGit({
		root: params.root,
		args: ['ls-files', '--cached', '--others', '--exclude-standard', '--', params.folder],
	})
		.split('\n')
		.filter(Boolean)
		.sort()
}

/** This worktree's own git folder (a linked worktree has one of its own under the main repository). */
export function gitFolderOf(root: string): string {
	const folder = readGit({ root, args: ['rev-parse', '--git-dir'] }).trim()
	return isAbsolute(folder) ? folder : join(root, folder)
}

/** `root` is inside a git work tree: the source reader lists its files through git and keeps a cache. */
export function isInWorkTree(root: string): boolean {
	return tryReadGit({ root, args: ['rev-parse', '--is-inside-work-tree'] })?.trim() === 'true'
}

/** The git folder every worktree of the repository `root` is in shares (absolute). */
export function commonGitFolderOf(root: string): string {
	const common = readGit({
		root,
		args: ['rev-parse', '--path-format=absolute', '--git-common-dir'],
	}).trim()
	return resolve(root, common)
}

/** The name of the branch checked out in `root` (`HEAD` when detached). */
export function currentBranchOf(root: string): string {
	return readGit({ root, args: ['rev-parse', '--abbrev-ref', 'HEAD'] }).trim()
}

/** The branch exists as a ref of the repository `root` (`refs/heads/<branch>`). */
export function branchExists(params: { root: string; branch: string }): boolean {
	try {
		readGit({
			root: params.root,
			args: ['show-ref', '--verify', '--quiet', `refs/heads/${params.branch}`],
		})
		return true
	} catch {
		return false
	}
}

/** The main checkout of the repository `root` belongs to (itself when it is not a linked worktree). */
export function mainCheckoutOf(root: string): string {
	const common = readGit({
		root,
		args: ['rev-parse', '--path-format=absolute', '--git-common-dir'],
	}).trim()
	const main = basename(common) === '.git' ? dirname(common) : common
	// git answers the real path (`/private/var` for `/var` on macOS): keep the caller's spelling of itself
	return realpathSync(main) === realpathSync(root) ? root : main
}

/**
 * The real path of the main checkout of the repository `folder` is in; undefined when git cannot read it, when `folder`
 * is in no work tree, or, with `topLevelOnly`, when `folder` is not its work tree's top.
 */
export function mainCheckoutAt(params: {
	folder: string
	topLevelOnly: boolean
}): string | undefined {
	try {
		const top = readGit({ root: params.folder, args: ['rev-parse', '--show-toplevel'] }).trim()
		// the folder as the file system holds it: a caller may name it in another case where case folds
		if (params.topLevelOnly && onDiskPathOf(top) !== onDiskPathOf(params.folder)) return undefined
		return realPathOf(mainCheckoutOf(top))
	} catch {
		return undefined
	}
}

/** `ancestor` is `descendant` or one of its ancestors; a commit git does not hold is not. */
export function isAncestorCommit(params: {
	root: string
	ancestor: string
	descendant: string
}): boolean {
	return (
		spawnSync('git', ['merge-base', '--is-ancestor', params.ancestor, params.descendant], {
			cwd: params.root,
			env: { ...process.env, ...GIT_READ_ENVIRONMENT },
		}).status === 0
	)
}

/** The value of a git config key in `root`, or undefined when it is not set. */
export function readGitConfig(params: { root: string; key: string }): string | undefined {
	const result = spawnSync('git', ['config', '--get', params.key], {
		cwd: params.root,
		encoding: 'utf8',
	})
	return result.status === 0 ? result.stdout.trim() : undefined
}

/** Files staged in the index of `root`, sorted. */
export function listStagedFiles(root: string): string[] {
	return readGit({ root, args: ['diff', '--cached', '--name-only', '--no-renames'] })
		.split('\n')
		.filter(Boolean)
		.sort()
}

/**
 * Whether the repository at `root` has an `origin` remote.
 *
 * @intent tell whether work lands on a host or only in this repository
 * @internal
 */
export function hasOrigin(params: { root: string }): boolean {
	const remotes = tryReadGit({ root: params.root, args: ['remote'] })?.split('\n') ?? []
	return remotes.includes(ORIGIN_REMOTE)
}

/**
 * Fetches `origin` into its remote-tracking refs (pruned) for the repository at `root`, so a base branch read next is
 * the host's (a queue lands there): undefined when it fetched or there is no `origin`; the line saying why not
 * otherwise (offline, a timeout) - the last known refs are then read, nothing thrown.
 *
 * @intent bring the host's base branch here before a lot is cut or closed
 * @internal
 */
export function fetchOrigin(params: { root: string }): string | undefined {
	if (!hasOrigin(params)) return undefined
	// the refspec is the call's own: a rewritten `remote.origin.fetch` never decides what origin's refs read
	const run = spawnSync(
		'git',
		[
			'fetch',
			'--quiet',
			'--prune',
			'--refmap=',
			ORIGIN_REMOTE,
			'+refs/heads/*:refs/remotes/origin/*',
		],
		{
			cwd: params.root,
			encoding: 'utf8',
			timeout: FETCH_TIMEOUT_MS,
			// never a prompt: a credential or passphrase asked would hold the command until the timeout
			stdio: ['ignore', 'pipe', 'pipe'],
			env: { ...process.env, ...FETCH_ENVIRONMENT },
		},
	)
	if (run.status === 0) return undefined
	const reason = run.error?.message ?? (run.stderr.trim().split('\n')[0] || `exit ${run.status}`)
	return FETCH_FAILED_LINE.replace('{reason}', () => reason)
}

/** What a `git --version` line says: the version, its major and minor, and the trimmed line; undefined for any other text. */
export function gitVersionOf(params: {
	text: string
}): { major: number; minor: number; version: string; line: string } | undefined {
	const line = params.text.trim()
	const groups = GIT_VERSION_PATTERN.exec(line)?.groups
	if (groups?.version === undefined) return undefined
	return { major: Number(groups.major), minor: Number(groups.minor), version: groups.version, line }
}

/** Whether the version is older than `floor` (`GIT_FLOOR` when left out). */
export function belowGitFloor(params: {
	version: NonNullable<ReturnType<typeof gitVersionOf>>
	/** The floor (major, minor); `GIT_FLOOR` when left out. */
	floor?: readonly [number, number]
}): boolean {
	const [floorMajor, floorMinor] = params.floor ?? GIT_FLOOR
	const { major, minor } = params.version
	return major < floorMajor || (major === floorMajor && minor < floorMinor)
}

/** The raw `git --version` line, read in `root` (one read; callers parse it with `gitVersionOf`). */
export function readGitVersion(params: { root: string }): string {
	return readGit({ root: params.root, args: ['--version'] })
}

/**
 * The repository-relative paths between two commits or trees (`git diff --name-only -z --no-renames --no-relative`),
 * both sides of a rename, sorted: the frame of a lot's scope entries, whatever `diff.relative` says.
 */
export function listLotChangePaths(params: { root: string; from: string; to: string }): string[] {
	const output = readGit({
		root: params.root,
		args: ['diff', '--name-only', '-z', '--no-renames', '--no-relative', params.from, params.to],
	})
	return [...new Set(output.split('\0').filter(Boolean))].sort()
}
