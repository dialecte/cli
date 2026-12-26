/**
 * The proof a review-round throwaway may go: every path it changed is kept elsewhere (its round snapshot, or a held
 * commit), its ignored entries are rebuilt or copies, no commit only it holds would be lost, and its HEAD is still on
 * the branch it was made on. Read-only: git and the disk, nothing moved.
 */
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, readlinkSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'

import { realPathOf } from '../file-system.ts'
import { gitFolderOf, probeGit, readCommitOrNone, readGit, tryReadGit } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { DELETION_ROUTES, THROWAWAY_AGAIN_ROUTES } from '../landing/deletion-decision.constants.ts'
import { deletionOf, routeOf } from '../landing/deletion-decision.ts'
import { BRANCH_REF_PREFIX } from '../landing/lost-work.constants.ts'
import { lostWorkText, readLostWork } from '../landing/lost-work.ts'
import { readDeletedPaths } from '../review-rounds/review-delta.ts'
import { roundNames } from '../review-rounds/round-names.ts'
import { readIdentity } from '../store/identity.ts'
import { IGNORED_FILES_SHOWN } from '../worktree/worktree.constants.ts'
import { STATUS_WITH_ORIGINAL_PATH } from './removable-ignored.constants.ts'
import { removableIgnored } from './removable-ignored.ts'
import {
	BLOB_MODE,
	BRANCH_GONE_TEXTS,
	EXECUTABLE_MODE,
	GITLINK_MODE,
	HIDDEN_FLAG_PATTERN,
	LINK_MODE,
	STATUS_ARGUMENTS,
	THROWAWAY_KEEP_REASONS,
	UNTRACKED_STATUS,
} from './throwaway-proof.constants.ts'

import type { DeletionRoutes } from '../landing/deletion-decision.types.ts'
import type { Keep } from './keep.types.ts'
import type {
	BlobVersion,
	KeptVersionsParameters,
	StatusEntry,
	StatusRead,
	ThrowawayPath,
	ThrowawayProof,
	ThrowawayProofParameters,
} from './throwaway-proof.types.ts'

/**
 * Whether the throwaway may go, or the first reason that keeps it: its HEAD's branch gone or not readable, its HEAD off
 * its branch, a path git status cannot see (a gitlink, an assume-unchanged or skip-worktree flag, an untracked folder it
 * does not descend), a changed path kept nowhere else, an ignored entry nothing rebuilds or copies, a commit only it
 * holds.
 *
 * Throws when git cannot read the throwaway (its folder gone, a broken repository): the caller keeps it then.
 *
 * @intent never remove a review throwaway that holds the only copy of anything
 * @internal
 */
export function proveThrowaway(params: ThrowawayProofParameters): ThrowawayProof {
	const keep =
		// no cards log here: the restore names the reflog
		goneBranchKeepOf({ worktree: params.throwaway, recordedTipOf: () => undefined }) ??
		headMoved(params) ??
		hiddenFromStatus(params.throwaway) ??
		changedNotKept(params) ??
		ignoredKept(params) ??
		lostCommits(params)
	return keep === undefined ? { goes: true } : { goes: false, ...keep }
}

/**
 * Why a worktree whose HEAD names a missing branch stays, or one whose branch cannot be read; undefined when HEAD is
 * detached or its branch exists (a tag of its name is none). Read before anything that throws on a missing branch.
 *
 * @intent keep a worktree whose branch is gone, naming the way to restore it
 * @internal
 */
export function goneBranchKeepOf(params: {
	worktree: string
	/** The tip a removal recorded for the branch; undefined when none did. */
	recordedTipOf: (branch: string) => string | undefined
}): Keep | undefined {
	const { worktree } = params
	const probe = probeHeadBranch(worktree)
	if (probe === undefined) return undefined
	if ('unread' in probe) {
		const kept = fillMessage({
			template: BRANCH_GONE_TEXTS.unread,
			values: { worktree, reason: probe.unread },
		})
		return { kept, keepKind: 'unread' }
	}
	const branch = probe.gone
	const kept = goneBranchText({ worktree, branch, recordedTip: params.recordedTipOf(branch) })
	return { kept, keepKind: 'branch' }
}

/** The missing branch `worktree`'s HEAD names, or why git cannot tell; undefined when HEAD is detached or on a branch. */
function probeHeadBranch(worktree: string): { gone: string } | { unread: string } | undefined {
	// exit 1 is git's "no": a detached HEAD here, a missing branch below
	const head = probeGit({ root: worktree, args: ['symbolic-ref', '--quiet', 'HEAD'], noExit: [1] })
	if ('failed' in head) return { unread: head.read }
	if ('no' in head) return undefined
	const ref = head.yes.trim()
	if (!ref.startsWith(BRANCH_REF_PREFIX)) return undefined
	const branch = probeGit({
		root: worktree,
		args: ['rev-parse', '--verify', '--quiet', ref],
		noExit: [1],
	})
	if ('failed' in branch) return { unread: branch.read }
	return 'yes' in branch ? undefined : { gone: ref.slice(BRANCH_REF_PREFIX.length) }
}

/** The keep of a worktree whose branch is gone: the create-only restore, at its recorded tip else its HEAD reflog's. */
function goneBranchText(params: {
	worktree: string
	branch: string
	recordedTip: string | undefined
}): string {
	const { worktree, branch, recordedTip } = params
	const tip =
		recordedTip ??
		fillMessage({
			template: BRANCH_GONE_TEXTS.reflogTip,
			// git's own folder of the worktree: a moved worktree keeps the name it was made with
			values: { name: basename(gitFolderOf(worktree)) },
		})
	return fillMessage({ template: BRANCH_GONE_TEXTS.kept, values: { branch, worktree, tip } })
}

/** The throwaway's HEAD is no longer on its branch: where it is now. */
function headMoved(params: ThrowawayProofParameters): Keep | undefined {
	const { throwaway, branch } = params
	const head = tryReadGit({
		root: throwaway,
		args: ['symbolic-ref', '--quiet', '--short', 'HEAD'],
	})?.trim()
	if (head === branch) return undefined
	const kept = fillMessage({
		template: THROWAWAY_KEEP_REASONS.headMoved,
		values: { branch, head: head || 'a detached HEAD' },
	})
	return { kept, keepKind: 'branch' }
}

/** A gitlink, or a path git status hides: what status cannot compare keeps it. */
function hiddenFromStatus(throwaway: string): Keep | undefined {
	const staged = nulEntries(readGit({ root: throwaway, args: ['ls-files', '-s', '-z'] }))
	const gitlink = staged.find((entry) => entry.startsWith(`${GITLINK_MODE} `))
	if (gitlink !== undefined) {
		const kept = fillMessage({
			template: THROWAWAY_KEEP_REASONS.gitlink,
			values: { path: gitlink.slice(gitlink.indexOf('\t') + 1) },
		})
		return { kept, keepKind: 'files' }
	}
	return hiddenFlagKeepOf({ worktree: throwaway })
}

/**
 * Why a worktree holding a path on disk that a flag (assume-unchanged, skip-worktree) hides from git status stays: its
 * removal would delete an edit nothing shows. A flagged path absent from disk (a sparse checkout) holds none.
 *
 * Throws when git cannot list the index or a flagged path cannot be read: the caller keeps the worktree then.
 *
 * @intent never remove a worktree over an edit git status cannot show
 * @internal
 */
export function hiddenFlagKeepOf(params: { worktree: string }): Keep | undefined {
	const { worktree } = params
	const hidden = nulEntries(readGit({ root: worktree, args: ['ls-files', '-v', '-z'] }))
		.filter((entry) => HIDDEN_FLAG_PATTERN.test(entry))
		.map((entry) => entry.slice(2))
		.filter((path) => isOnDisk(join(worktree, path)))
		.sort()
	if (hidden.length === 0) return undefined
	const kept = fillMessage({
		template: THROWAWAY_KEEP_REASONS.hidden,
		values: { count: String(hidden.length), path: hidden[0] },
	})
	return { kept, keepKind: 'files' }
}

/** Whether something stands at `path`, a dangling link too; a read that fails for another reason throws. */
function isOnDisk(path: string): boolean {
	try {
		lstatSync(path)
		return true
	} catch (error) {
		const { code } = error as NodeJS.ErrnoException
		if (code === 'ENOENT' || code === 'ENOTDIR') return false
		throw error
	}
}

/**
 * Each changed path's working file and staged blob compared with the round snapshot and the held commits: the first
 * path kept nowhere else, with how many are not; an untracked folder git does not descend keeps it.
 */
function changedNotKept(params: ThrowawayProofParameters): Keep | undefined {
	const { throwaway, lotFolder, round } = params
	const entries = statusEntriesOf(throwaway)
	if (entries.length === 0) return undefined
	const embedded = entries.find((entry) => entry.untracked && entry.path.endsWith('/'))
	if (embedded !== undefined) {
		const kept = fillMessage({
			template: THROWAWAY_KEEP_REASONS.embedded,
			values: { path: embedded.path },
		})
		return { kept, keepKind: 'files' }
	}
	const names = roundNames(round)
	const snapshot = join(lotFolder, names.folder)
	if (params.handMadeOf !== undefined)
		return heldNowhere({ ...params, handMadeOf: params.handMadeOf, entries })
	if (!isDirectory(snapshot)) {
		const kept = fillMessage({
			template: THROWAWAY_KEEP_REASONS.noSnapshot,
			values: { round: String(round) },
		})
		return { kept, keepKind: 'files' }
	}
	// a snapshot of no deletion may have no `.deleted` file: nothing listed
	const deleted = new Set(
		existsSync(join(lotFolder, names.deleted))
			? readDeletedPaths({ folder: lotFolder, previous: round })
			: [],
	)
	const holders = params.holders.flatMap(function resolved(ref) {
		const commit = readCommitOrNone({ root: throwaway, ref })
		return commit === undefined ? [] : [commit]
	})
	const paths = [...new Set(entries.map((entry) => entry.path))].sort()
	const differ = paths.filter(function notKept(path) {
		const kept = keptVersionsOf({ throwaway, snapshot, deleted, holders, path })
		const staged = entries.some((entry) => entry.path === path && entry.staged)
		return ![
			workingVersionOf({ throwaway, path }),
			...(staged ? [indexVersionOf({ throwaway, path })] : []),
		].every((version) => kept.some((one) => sameVersion({ left: one, right: version })))
	})
	if (differ.length === 0) return undefined
	const kept = fillMessage({
		template: THROWAWAY_KEEP_REASONS.differs,
		values: { round: String(round), count: String(differ.length), path: differ[0] },
	})
	return { kept, keepKind: 'files' }
}

/**
 * A hand-made throwaway's changed paths, each kept only by a held commit (there is no snapshot): the first path held
 * nowhere, with how many are not.
 */
function heldNowhere(
	params: ThrowawayProofParameters & { handMadeOf: string; entries: readonly StatusEntry[] },
): Keep | undefined {
	const { throwaway, entries } = params
	const holders = params.holders.flatMap(function resolved(ref) {
		const commit = readCommitOrNone({ root: throwaway, ref })
		return commit === undefined ? [] : [commit]
	})
	const paths = [...new Set(entries.map((entry) => entry.path))].sort()
	const differ = paths.filter(function notHeld(path) {
		const kept = keptVersionsOf({
			throwaway,
			snapshot: undefined,
			deleted: new Set(),
			holders,
			path,
		})
		const staged = entries.some((entry) => entry.path === path && entry.staged)
		return ![
			workingVersionOf({ throwaway, path }),
			...(staged ? [indexVersionOf({ throwaway, path })] : []),
		].every((version) => kept.some((one) => sameVersion({ left: one, right: version })))
	})
	if (differ.length === 0) return undefined
	const kept = fillMessage({
		template: THROWAWAY_KEEP_REASONS.heldNowhere,
		values: { lot: params.handMadeOf, count: String(differ.length), path: differ[0] },
	})
	return { kept, keepKind: 'files' }
}

/** The versions of `path` kept elsewhere: the snapshot's file (or its deletion), each held commit's blob. */
function keptVersionsOf(params: KeptVersionsParameters): BlobVersion[] {
	const { path } = params
	const fromSnapshot =
		params.snapshot === undefined ? undefined : fileVersionOf(join(params.snapshot, path))
	return [
		...(fromSnapshot === undefined ? [] : [fromSnapshot]),
		...(params.deleted.has(path) ? ['absent' as const] : []),
		...params.holders.flatMap(function blobIn(holder) {
			const listed = tryReadGit({
				root: params.throwaway,
				args: ['--literal-pathspecs', 'ls-tree', '-z', holder, '--', path],
			})
			const entry = nulEntries(listed ?? '')[0]
			if (entry === undefined) return []
			const [mode, , sha] = entry.slice(0, entry.indexOf('\t')).split(' ')
			return [{ mode, sha }]
		}),
	]
}

/** The working file's version: absent when gone from disk. */
function workingVersionOf(params: ThrowawayPath): BlobVersion {
	return fileVersionOf(join(params.throwaway, params.path)) ?? 'absent'
}

/** The staged blob's version: absent when the index no longer holds the path (a staged deletion). */
function indexVersionOf(params: ThrowawayPath): BlobVersion {
	const entry = nulEntries(
		readGit({
			root: params.throwaway,
			args: ['--literal-pathspecs', 'ls-files', '-s', '-z', '--', params.path],
		}),
	)[0]
	if (entry === undefined) return 'absent'
	const [mode, sha] = entry.slice(0, entry.indexOf('\t')).split(' ')
	return { mode, sha }
}

/** A file's or link's version as git would store it (no filter): its mode and blob id; undefined when there is none. */
function fileVersionOf(path: string): BlobVersion | undefined {
	let status
	try {
		status = lstatSync(path)
	} catch {
		return undefined
	}
	if (status.isSymbolicLink())
		return { mode: LINK_MODE, sha: blobIdOf({ bytes: readlinkSync(path, { encoding: 'buffer' }) }) }
	if (!status.isFile()) return undefined
	// git keeps one executable bit: the owner's
	return {
		mode: (status.mode & 0o100) !== 0 ? EXECUTABLE_MODE : BLOB_MODE,
		sha: blobIdOf({ bytes: readFileSync(path) }),
	}
}

/** The blob id git gives these bytes (`git hash-object`, no filter). */
function blobIdOf(params: { bytes: Buffer }): string {
	const { bytes } = params
	return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')
}

/** Whether two versions are the same content at the same mode, or both absent. */
function sameVersion(params: { left: BlobVersion; right: BlobVersion }): boolean {
	const { left, right } = params
	if (left === 'absent' || right === 'absent') return left === right
	return left.mode === right.mode && left.sha === right.sha
}

/** The ignored entries `git worktree remove` would delete that nothing rebuilds or copies. */
function ignoredKept(params: ThrowawayProofParameters): Keep | undefined {
	const { kept: paths } = removableIgnored({ worktree: params.throwaway, main: params.main })
	if (paths.length === 0) return undefined
	const shown = paths.slice(0, IGNORED_FILES_SHOWN).join(', ')
	const kept =
		paths.length > IGNORED_FILES_SHOWN
			? fillMessage({
					template: THROWAWAY_KEEP_REASONS.ignoredMany,
					values: { count: String(paths.length), paths: shown },
				})
			: fillMessage({ template: THROWAWAY_KEEP_REASONS.ignored, values: { paths: shown } })
	return { kept, keepKind: 'files' }
}

/** The commits only the throwaway's HEAD holds, which its removal would lose. */
function lostCommits(params: ThrowawayProofParameters): Keep | undefined {
	const loss = readLostWork({
		root: params.throwaway,
		removes: { worktrees: [params.throwaway], branches: [] },
		landedTips: params.landedTips,
	})
	// no landing: a throwaway's commit is kept only where a holder has it
	const deletion = deletionOf({ loss, landed: { landed: [] }, routes: routesOf(params) })
	if ('unread' in deletion) return { kept: deletion.unread, keepKind: 'unread' }
	return 'lost' in deletion
		? { kept: lostWorkText(deletion.lost), keepKind: 'lostWork' }
		: undefined
}

/** The routes an unread throwaway is kept with: the verb that asks, on the lot read from its folder. */
function routesOf(params: ThrowawayProofParameters): DeletionRoutes {
	const identity = readIdentity({ lotFolder: params.lotFolder })
	// an identity that stopped reading since the plan: the folder's name stands in
	const folder = basename(params.lotFolder)
	return {
		again: routeOf({
			template: THROWAWAY_AGAIN_ROUTES[params.by],
			values: { lot: identity?.name ?? folder, feature: identity?.feature ?? folder },
		}),
		anyway: routeOf({
			template: DELETION_ROUTES.removeWorktree,
			values: { main: realPathOf(params.main), worktree: params.throwaway },
		}),
	}
}

/**
 * The entries of `git status -z --porcelain=v1 --untracked-files=all`: each path with whether it is untracked and
 * whether its index differs from HEAD; a rename or copy record gives both its paths.
 */
function statusEntriesOf(throwaway: string): StatusEntry[] {
	const tokens = nulEntries(readGit({ root: throwaway, args: [...STATUS_ARGUMENTS] }))
	return tokens.reduce<StatusRead>(
		function readToken(read, token): StatusRead {
			// the field after a rename or copy record is its original path, staged away
			if (read.originalNext)
				return {
					entries: [...read.entries, { path: token, untracked: false, staged: true }],
					originalNext: false,
				}
			const code = token.slice(0, 2)
			const untracked = code === UNTRACKED_STATUS
			return {
				entries: [
					...read.entries,
					{ path: token.slice(3), untracked, staged: !untracked && code[0] !== ' ' },
				],
				originalNext: STATUS_WITH_ORIGINAL_PATH.some((letter) => code.includes(letter)),
			}
		},
		{ entries: [], originalNext: false },
	).entries
}

function nulEntries(text: string): string[] {
	return text.split('\0').filter(Boolean)
}

function isDirectory(path: string): boolean {
	try {
		return statSync(path).isDirectory()
	} catch {
		return false
	}
}
