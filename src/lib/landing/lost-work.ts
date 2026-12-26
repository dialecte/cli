/**
 * The keep rules of a removal (FIX-landed-leftovers design, section 1): is a lot's current work landed
 * (`workSinceLanding`), and would a removal lose a commit (`readLostWork`). The "no commit of its own" rule of a merged
 * branch lives here too: a branch nobody committed on is still in use.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

import { readGitOrWhy } from '../cleanup/git-read.ts'
import { SHORT_SHA_LENGTH } from '../gate-records/gate-records.constants.ts'
import { commonGitFolderOf, probeGit, readCommitOrNone, readGit, readGitBytes } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import {
	BRANCH_REF_PREFIX,
	CHANGE_HEADER_FORMAT,
	BINARY_SECTION_PATTERN,
	DIFF_INDEX_LINE_PREFIX,
	FILE_SECTION_PATTERN,
	HUNK_RANGES_PATTERN,
	LOST_WHY,
	LOST_WORK_SUBJECTS,
	LOST_WORK_TEXTS,
	NO_OWN_COMMIT_REASONS,
	PER_WORKTREE_REF_PREFIXES,
	REMOTE_REF_PREFIX,
	TAG_REF_PREFIX,
	WORKTREES_ADMIN_FOLDER,
} from './lost-work.constants.ts'
import { reflogUnlistedOf } from './reflog-check.ts'

import type {
	LostCommit,
	LostUnread,
	LostWorkRead,
	RecordsRead,
	Removal,
} from './lost-work.types.ts'

/**
 * The commits (full ids) a lot's branch tip holds beyond its landed tip, its cut and its base: work since its landing
 * (a branch synced with its base after the landing holds no work of the base's).
 *
 * @intent tell whether a merged lot holds work its landing did not carry
 * @internal
 */
export function workSinceLanding(params: {
	/** The repository (any of its worktrees: refs are shared). */
	root: string
	/** The lot's branch, its short name. */
	branch: string
	/** The commit the lot was cut from. */
	cut: string
	/** The tip that landed. */
	landedTip: string
	/** The ref the lot lands on (`refs/remotes/origin/<base>`): commits it holds are no work since the landing. */
	baseRef: string
}): string[] {
	const { root } = params
	const tip = readCommitOrNone({ root, ref: `${BRANCH_REF_PREFIX}${params.branch}` })
	if (tip === undefined) return []
	return linesOf(
		readGit({
			root,
			args: ['rev-list', '--ignore-missing', '--stdin'],
			input: `${tip}\n--not\n${params.landedTip}\n${params.cut}\n${params.baseRef}\n`,
		}),
	)
}

/**
 * The commits one removal would lose, each with why, or why they could not be read. Lost: those only the removed records
 * reach (a worktree's HEAD and HEAD reflog, a branch's tip and reflog) that no surviving branch tip, surviving branch
 * reflog, tag, landed tip or remote-tracking ref (but origin's copy of a removed branch) holds by ancestry, and whose
 * change no holder carries (a change id twin among the commits the holders reach beyond it: the same change at the same
 * place). Merge and root commits are held by ancestry only; a commit with no change never has a twin. A read that fails,
 * or a damaged reflog, answers unread: never fewer records nor holders.
 *
 * @intent tell exactly which commits a worktree or branch removal would lose, never nothing lost for nothing read
 * @internal
 */
export function readLostWork(params: {
	/** The repository (any of its worktrees: refs are shared). */
	root: string
	/** Everything this one removal takes, as a set. */
	removes: Removal
	/** The tips the `landed.json` of the lots concerned record. */
	landedTips: string[]
}): LostWorkRead {
	const { root, removes } = params
	const dropped = joinedRecordsOf(
		removes.branches.map((branch) => branchRecordsOf({ root, branch })),
	)
	if ('unread' in dropped) return dropped
	const detached = joinedRecordsOf(
		removes.worktrees.map((worktree) => headRecordsOf({ root, worktree })),
	)
	if ('unread' in detached) return detached
	if (dropped.records.length + detached.records.length === 0) return { lost: [] }
	const holders = holdersOf({ root, removes, landedTips: params.landedTips })
	if ('unread' in holders) return holders
	// a commit the removed branch records reach is dropped from that branch; one only a HEAD reached is detached
	const byBranch = beyondHolders({ root, candidates: dropped.records, holders: holders.records })
	if ('unread' in byBranch) return byBranch
	const byHead = beyondHolders({ root, candidates: detached.records, holders: holders.records })
	if ('unread' in byHead) return byHead
	const leftover = [
		...byBranch.records.map((commit) => ({ commit, why: LOST_WHY.dropped })),
		...byHead.records
			.filter((commit) => !byBranch.records.includes(commit))
			.map((commit) => ({ commit, why: LOST_WHY.detached })),
	]
	if (leftover.length === 0) return { lost: [] }
	const twins = twinnedCommits({
		root,
		candidates: leftover.map((lost) => lost.commit),
		holders: holders.records,
	})
	if ('unread' in twins) return twins
	return { lost: leftover.filter((lost) => !twins.commits.has(lost.commit)) }
}

/**
 * The line that names the commits a removal would lose: `<n> commit(s) its removal would lose: <short ids>`.
 *
 * @intent say which commits keep a worktree or a branch
 * @internal
 */
export function lostWorkText(lost: readonly LostCommit[]): string {
	return fillMessage({
		template: LOST_WORK_TEXTS.lost,
		values: { count: String(lost.length), commits: shortIdsOf(lost.map((one) => one.commit)) },
	})
}

/**
 * The line that names a lot's work since its landing: `<n> commit(s) made since its landing: <short ids>`.
 *
 * @intent say which commits keep a merged lot open
 * @internal
 */
export function workSinceLandingText(commits: readonly string[]): string {
	return fillMessage({
		template: LOST_WORK_TEXTS.since,
		values: { count: String(commits.length), commits: shortIdsOf(commits) },
	})
}

/**
 * The line that names commits a worktree removal leaves held only by its branch's reflog (work reset or rebased away):
 * `<short ids>: dropped from the branch, kept in its reflog until git's reflog expiry (gc.reflogExpireUnreachable)`.
 *
 * @intent tell the person which dropped commits live on only in a branch reflog, and for how long
 * @internal
 */
export function droppedHeldText(commits: readonly string[]): string {
	return fillMessage({
		template: LOST_WORK_TEXTS.droppedHeld,
		values: { commits: shortIdsOf(commits) },
	})
}

/**
 * Why a branch whose work all landed is still in use, or undefined: nothing in its reflog, nothing but its creation
 * there, or its tip still the HEAD its worktree was made at (`baselineHead`).
 *
 * @intent keep a branch nobody committed on yet
 * @internal
 */
export function noOwnCommitReason(params: {
	root: string
	branch: string
	baselineHead: string | undefined
}): string | undefined {
	const { root, branch } = params
	const entries = readGit({
		root,
		args: ['reflog', 'show', '--format=%gs', `${BRANCH_REF_PREFIX}${branch}`, '--'],
	})
		.split('\n')
		.filter(Boolean)
	if (entries.length === 0) return NO_OWN_COMMIT_REASONS.emptyReflog
	if (entries.length <= 1) return NO_OWN_COMMIT_REASONS.onlyCreation
	const tip = readCommitOrNone({ root, ref: `${BRANCH_REF_PREFIX}${branch}` })
	return tip !== undefined && tip === params.baselineHead
		? NO_OWN_COMMIT_REASONS.sinceWorktree
		: undefined
}

/** A removed branch's records: its tip and every commit its reflog names. */
function branchRecordsOf(params: { root: string; branch: string }): RecordsRead {
	const { root } = params
	const ref = `${BRANCH_REF_PREFIX}${params.branch}`
	const tip = probeRecords({
		root,
		args: ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`],
		what: fillMessage({ template: LOST_WORK_SUBJECTS.tip, values: { ref } }),
		noExit: [1],
	})
	if ('unread' in tip) return tip
	const reflog = reflogOf({ root, ref })
	return joinedRecordsOf([tip, reflog])
}

/**
 * A removed worktree's records: its current HEAD (detached or not) and every commit its HEAD reflog names. A worktree
 * whose folder is gone is read from its own folder in the repository's git folder (`worktrees/<id>/`), which
 * `git worktree prune` deletes with its HEAD reflog.
 */
function headRecordsOf(params: { root: string; worktree: string }): RecordsRead {
	const { worktree } = params
	const gitFile = join(worktree, '.git')
	const entry = statSync(gitFile, { throwIfNoEntry: false })
	// a linked worktree holds a `.git` file: without it git there answers for whatever repository holds the folder
	if (existsSync(worktree) && entry?.isFile() !== true)
		return {
			unread: {
				why: fillMessage({
					template: LOST_WORK_TEXTS.unread,
					values: {
						what: fillMessage({ template: LOST_WORK_SUBJECTS.head, values: { worktree } }),
						read: fillMessage({
							template: entry === undefined ? LOST_WORK_TEXTS.missing : LOST_WORK_TEXTS.notFile,
							values: { file: gitFile },
						}),
					},
				}),
				kind: 'named',
			},
		}
	const admin = existsSync(worktree) ? undefined : adminFolderOf({ root: params.root, worktree })
	if (!existsSync(worktree) && admin === undefined) return { records: [] }
	const root = admin === undefined ? worktree : params.root
	const gitDir = admin === undefined ? [] : [`--git-dir=${admin}`]
	const head = probeRecords({
		root,
		args: [...gitDir, 'rev-parse', '--verify', '--quiet', 'HEAD^{commit}'],
		what: fillMessage({ template: LOST_WORK_SUBJECTS.head, values: { worktree } }),
		noExit: [1],
	})
	if ('unread' in head) return head
	const reflog = checkedReflogOf({
		root,
		gitDir,
		ref: 'HEAD',
		list: () =>
			namedRecordsOf({
				root,
				args: [...gitDir, 'reflog', 'show', '--format=%H', 'HEAD', '--'],
				what: fillMessage({ template: LOST_WORK_SUBJECTS.headReflog, values: { worktree } }),
			}),
	})
	if ('unread' in reflog) return reflog
	// the worktree's own refs (`refs/worktree/*`, `refs/bisect/*`) go with it too
	const own = namedRecordsOf({
		root,
		args: [...gitDir, 'for-each-ref', '--format=%(objectname)', ...PER_WORKTREE_REF_PREFIXES],
		what: fillMessage({ template: LOST_WORK_SUBJECTS.ownRefs, values: { worktree } }),
	})
	return joinedRecordsOf([head, reflog, own])
}

/** The git folder of the linked worktree registered at `worktree` (its `gitdir` names `<worktree>/.git`), if any. */
function adminFolderOf(params: { root: string; worktree: string }): string | undefined {
	const folder = join(commonGitFolderOf(params.root), WORKTREES_ADMIN_FOLDER)
	if (!existsSync(folder)) return undefined
	return readdirSync(folder)
		.map((id) => join(folder, id))
		.find(function registersWorktree(admin) {
			const gitdir = join(admin, 'gitdir')
			// relative to the administrative folder under `worktree.useRelativePaths`
			return (
				existsSync(gitdir) &&
				dirname(resolve(admin, readFileSync(gitdir, 'utf8').trim())) === params.worktree
			)
		})
}

/**
 * What survives the removal and holds a commit: every branch it keeps (tip and reflog), the tags, the landed tips and
 * the remote-tracking refs but origin's copy of a removed branch. Listed one by one, never `--all` nor `--reflog`:
 * those name the removed worktree's own HEAD and HEAD reflog, and it would hold itself.
 */
function holdersOf(params: { root: string; removes: Removal; landedTips: string[] }): RecordsRead {
	const { root, removes } = params
	const removedRefs = new Set(removes.branches.map((branch) => `${BRANCH_REF_PREFIX}${branch}`))
	const removedCopies = new Set(
		removes.branches.map((branch) => `${REMOTE_REF_PREFIX}origin/${branch}`),
	)
	const listed = probeRecords({
		root,
		args: [
			'for-each-ref',
			'--format=%(refname)',
			BRANCH_REF_PREFIX,
			TAG_REF_PREFIX,
			REMOTE_REF_PREFIX,
		],
		what: LOST_WORK_SUBJECTS.holderRefs,
	})
	if ('unread' in listed) return listed
	const refs = listed.records.filter((ref) => !removedRefs.has(ref) && !removedCopies.has(ref))
	const branches = refs.filter((ref) => ref.startsWith(BRANCH_REF_PREFIX))
	const branchReflogs: RecordsRead =
		branches.length === 0
			? { records: [] }
			: probeRecords({
					root,
					args: ['log', '-g', '--format=%H', ...branches, '--'],
					what: LOST_WORK_SUBJECTS.holderReflogs,
				})
	return joinedRecordsOf([{ records: refs }, branchReflogs, { records: params.landedTips }])
}

/** The commits `candidates` reach that no holder reaches, newest first; missing objects ignored. */
function beyondHolders(params: {
	root: string
	candidates: readonly string[]
	holders: readonly string[]
}): RecordsRead {
	if (params.candidates.length === 0) return { records: [] }
	// on standard input: no argument-length limit; `--not` there turns the next lines into holders
	return probeRecords({
		root: params.root,
		args: ['rev-list', '--ignore-missing', '--stdin'],
		input: `${[...params.candidates, '--not', ...params.holders].join('\n')}\n`,
		what: LOST_WORK_SUBJECTS.unreached,
	})
}

/**
 * The candidates whose change a holder carries: a change id equal to that of a commit the holders reach beyond the
 * candidate. Merge and root commits have no id (`diff-tree` prints no patch for them), nor has a commit with no
 * change: none of them is ever a twin.
 */
function twinnedCommits(params: {
	root: string
	candidates: readonly string[]
	holders: readonly string[]
}): { commits: Set<string> } | { unread: LostUnread } {
	const { root, holders } = params
	const candidateIds = changeIdsOf({ root, commits: params.candidates, lineNumbers: true })
	if (candidateIds.size === 0) return { commits: new Set() }
	const beyond = joinedRecordsOf(
		[...candidateIds.keys()].map((candidate) =>
			probeRecords({
				root,
				args: ['rev-list', '--ignore-missing', '--no-merges', '--stdin'],
				input: `${[...holders, '--not', candidate].join('\n')}\n`,
				what: LOST_WORK_SUBJECTS.holderReached,
			}),
		),
	)
	if ('unread' in beyond) return beyond
	const reached = unique(beyond.records)
	const heldIds = new Set(changeIdsOf({ root, commits: reached, lineNumbers: true }).values())
	return {
		commits: new Set(
			[...candidateIds].filter(([, id]) => heldIds.has(id)).map(([commit]) => commit),
		),
	}
}

/**
 * Each commit's change id: its `diff-tree -p --full-index --no-color` text against its first parent, bytes as git
 * wrote them, without its `index <old>..<new>` lines (kept for a file git prints no lines of, binary or `-diff`),
 * hashed as `git hash-object --stdin` hashes it. Every path, mode,
 * hunk header (its line numbers included), context, added and removed line counts: equal ids mean the same change at
 * the same place. No id for a merge, a root or a commit with no change.
 *
 * @intent tell whether two commits carry the same change
 * @internal
 */
export function changeIdsOf(params: {
	root: string
	commits: readonly string[]
	/** Whether a hunk's line numbers are part of the id: false gives a change a rebase moved one id. */
	lineNumbers: boolean
}): Map<string, string> {
	if (params.commits.length === 0) return new Map()
	// one call for every commit: each patch opens with a NUL and its commit (a diff never holds a NUL: git reads such a
	// file as binary and prints no lines of it)
	const patches = readGitBytes({
		root: params.root,
		args: [
			'diff-tree',
			'--stdin',
			'-p',
			'--full-index',
			'--no-color',
			`--pretty=format:${CHANGE_HEADER_FORMAT}`,
		],
		input: `${params.commits.join('\n')}\n`,
	})
		// latin1: one character per byte, so the bytes hashed are git's own
		.toString('latin1')
		.split('\0')
	const compared = params.lineNumbers
		? patches
		: patches.map((patch) => patch.replace(HUNK_RANGES_PATTERN, '@@'))
	return new Map(compared.flatMap(changeIdOfPatch))
}

/** The commit and change id of one `diff-tree` patch (its commit on its first line); none for an empty patch. */
function changeIdOfPatch(patch: string): [string, string][] {
	const [commit = '', ...lines] = patch.split('\n')
	const change = lines
		.join('\n')
		.split(FILE_SECTION_PATTERN)
		.map(comparedSectionOf)
		.join('')
		.replace(/\n+$/, '')
	if (commit === '' || change === '') return []
	const bytes = Buffer.from(`${change}\n`, 'latin1')
	const id = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')
	return [[commit, id]]
}

/** A file's section as compared: its `index <old>..<new>` line kept only where it holds all the change says. */
function comparedSectionOf(section: string): string {
	if (BINARY_SECTION_PATTERN.test(section)) return section
	return section
		.split('\n')
		.filter((line) => !line.startsWith(DIFF_INDEX_LINE_PREFIX))
		.join('\n')
}

/** The commits a branch's reflog names, newest first. */
function reflogOf(params: { root: string; ref: string }): RecordsRead {
	const { root, ref } = params
	return checkedReflogOf({
		root,
		gitDir: [],
		ref,
		list: () =>
			probeRecords({
				root,
				args: ['reflog', 'show', '--format=%H', ref, '--'],
				what: fillMessage({ template: LOST_WORK_SUBJECTS.reflog, values: { ref } }),
			}),
	})
}

/**
 * A reflog's listing checked against its file, since git exits 0 on a damaged one. The file is read before git lists it:
 * an entry appended in between is in git's list, never a false unread. No file: git's answer stands (no reflog, or a
 * backend that keeps none).
 */
function checkedReflogOf(params: {
	root: string
	/** `--git-dir=<folder>` of a worktree whose folder is gone, else none. */
	gitDir: string[]
	ref: string
	list: () => RecordsRead
}): RecordsRead {
	const { root, ref } = params
	const what = fillMessage({ template: LOST_WORK_SUBJECTS.reflog, values: { ref } })
	const path = probeRecords({
		root,
		args: [...params.gitDir, 'rev-parse', '--git-path', `logs/${ref}`],
		what,
	})
	if ('unread' in path) return path
	// relative to the root in a main checkout
	const file = resolve(root, path.records.join(''))
	const read = reflogTextOf(file)
	if (read === 'unreadable')
		return {
			unread: {
				why: fillMessage({ template: LOST_WORK_TEXTS.unread, values: { what, read: file } }),
				kind: 'damaged',
			},
		}
	const listing = params.list()
	if ('unread' in listing || read === 'absent') return listing
	const count = reflogUnlistedOf({ text: read.text, listed: listing.records })
	if (count === undefined) return listing
	return {
		unread: {
			why: fillMessage({
				template: LOST_WORK_TEXTS.reflogUnlisted,
				values: { ref, count: String(count), file },
			}),
			kind: 'damaged',
		},
	}
}

/** The text of the reflog file, `absent` when there is none, `unreadable` when it cannot be read (a folder). */
function reflogTextOf(file: string): { text: string } | 'absent' | 'unreadable' {
	try {
		return { text: readFileSync(file, 'utf8') }
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'absent' : 'unreadable'
	}
}

/** The lines of one git read: none for git's "no" (`noExit`), unread when it fails. */
function probeRecords(params: {
	root: string
	args: string[]
	/** What the read is, as an unread line says it. */
	what: string
	noExit?: number[]
	/** What git reads on its standard input. */
	input?: string
}): RecordsRead {
	const probe = probeGit({
		root: params.root,
		args: params.args,
		...(params.noExit !== undefined && { noExit: params.noExit }),
		...(params.input !== undefined && { input: params.input }),
	})
	if ('yes' in probe) return { records: linesOf(probe.yes) }
	if ('no' in probe) return { records: [] }
	return {
		unread: {
			why: fillMessage({
				template: LOST_WORK_TEXTS.unread,
				values: { what: params.what, read: probe.read },
			}),
			kind: 'failed',
		},
	}
}

/** The lines of one git read, unread with its full reason as `readGitOrWhy` words it. */
function namedRecordsOf(params: { root: string; args: string[]; what: string }): RecordsRead {
	const read = readGitOrWhy(params)
	return 'why' in read
		? { unread: { why: read.why, kind: 'named' } }
		: { records: linesOf(read.output) }
}

/** Every read's records, without repeats; the first unread one when a read failed. */
function joinedRecordsOf(reads: readonly RecordsRead[]): RecordsRead {
	const unread = reads.find((read) => 'unread' in read)
	if (unread !== undefined) return unread
	return { records: unique(reads.flatMap((read) => ('records' in read ? read.records : []))) }
}

/** The short ids of `commits`, comma separated. */
function shortIdsOf(commits: readonly string[]): string {
	return commits.map((commit) => commit.slice(0, SHORT_SHA_LENGTH)).join(', ')
}

/** The non-empty lines of git's output. */
function linesOf(output: string): string[] {
	return output.split('\n').filter(Boolean)
}

/** `values` without repeats, first seen kept first. */
function unique(values: readonly string[]): string[] {
	return [...new Set(values)]
}
