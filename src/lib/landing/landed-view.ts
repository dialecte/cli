/** The landed view of a lot: its three records, and the worktree's HEAD read from git's own files. */
import { readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { readLanding } from '../handover/land-record.ts'
import { LINKED_WORKTREE_HEAD_FILE, BRANCH_HEAD_PATTERN } from '../plan/plan.constants.ts'
import {
	COMMONDIR_FILE,
	GIT_ENTRY,
	GITDIR_LINE_PATTERN,
	PACKED_REFS_FILE,
} from '../store/store.constants.ts'
import { approvedHeads } from './approved-heads.ts'
import { ciEvidenceOf } from './ci-record.ts'
import { LANDED_COMMIT_PATTERN } from './landed-record.constants.ts'
import { BRANCH_REF_PREFIX } from './lost-work.constants.ts'

import type { LotStateInput, LotStateReport } from '../store/store.types.ts'
import type { LandedFiles, LandedView } from './landed-view.types.ts'

/**
 * The landed view of a lot ready through its change request (`lot status` and the lot report build it here, so every
 * surface reads the same rows): the lot folder's files, and the worktree from `worktreeAt` when the caller reads it
 * with git, else its HEAD from git's files with no dirty state. Undefined for any other lot, or without a readable
 * landing.
 *
 * @intent build what tells a landed lot's next command, the same for every reader
 * @internal
 */
export function landedViewOf(params: {
	input: LotStateInput
	report: LotStateReport
	lotFolder: string
	/** The worktree as git reads it (`StatusLanding.worktreeAt`); its git files are read when left out. */
	worktreeAt?: (params: { lotFolder: string }) => LandedView['worktree']
}): LandedView | undefined {
	const { input, lotFolder } = params
	if (params.report.state !== 'ready' || input.landing === undefined) return undefined
	const files = readLandedView({ lotFolder })
	if (files === undefined) return undefined
	return {
		...files,
		worktree:
			params.worktreeAt === undefined
				? worktreeOfFiles({ worktree: input.identity.worktree })
				: params.worktreeAt({ lotFolder }),
	}
}

/**
 * The landed view's files part of the lot folder: `landing.json`'s pushed head, the CI evidence of that head and
 * change request, the heads of `approvals.jsonl`; undefined without a readable landing.
 *
 * @intent read what a landed lot's folder says about its pushed head
 * @internal
 */
export function readLandedView(params: { lotFolder: string }): LandedFiles | undefined {
	const { lotFolder } = params
	const landing = readLanding({ lotFolder })
	if (landing === undefined) return undefined
	const { number, head } = landing
	return {
		head,
		ci: ciEvidenceOf({ lotFolder, number, head }),
		approvedHeads: approvedHeads({ lotFolder, number }),
	}
}

/**
 * The HEAD commit of the worktree at `worktree`, from git's files alone: its `.git` file to the git folder (and the
 * common folder), `HEAD` (a detached sha, or the ref it names, loose in the git folder, else loose in the common
 * folder, else in `packed-refs`); undefined when none reads.
 *
 * @intent read a worktree's head without starting a process
 * @internal
 */
export function worktreeHeadFromFiles(params: { worktree: string }): string | undefined {
	const gitFolder = gitFolderOf({ worktree: params.worktree })
	if (gitFolder === undefined) return undefined
	const head = textOf(join(gitFolder, LINKED_WORKTREE_HEAD_FILE))?.trim()
	if (head === undefined) return undefined
	const branch = BRANCH_HEAD_PATTERN.exec(head)?.[1]
	if (branch === undefined) return LANDED_COMMIT_PATTERN.test(head) ? head : undefined
	const ref = `${BRANCH_REF_PREFIX}${branch}`
	const common = commonFolderOf({ gitFolder })
	const loose = [join(gitFolder, ref), join(common, ref)]
		.map((path) => textOf(path)?.trim())
		.find((sha) => sha !== undefined && LANDED_COMMIT_PATTERN.test(sha))
	return loose ?? packedRefSha({ commonFolder: common, ref })
}

/**
 * The sha the `packed-refs` file of the common git folder holds for `ref`, read from the file alone; its comment and
 * peeled lines never end with a ref. Undefined when the file does not read or names no such ref.
 *
 * @intent read a packed ref without starting a process
 * @internal
 */
export function packedRefSha(params: { commonFolder: string; ref: string }): string | undefined {
	const line = (textOf(join(params.commonFolder, PACKED_REFS_FILE)) ?? '')
		.split('\n')
		.find((candidate) => candidate.endsWith(` ${params.ref}`))
	const sha = line?.slice(0, line.indexOf(' '))
	return sha !== undefined && LANDED_COMMIT_PATTERN.test(sha) ? sha : undefined
}

/** The worktree part of a view read from git's files: its HEAD, its dirty state unknown; undefined when none reads. */
function worktreeOfFiles(params: { worktree: string | null }): LandedView['worktree'] {
	if (params.worktree === null) return undefined
	const head = worktreeHeadFromFiles({ worktree: params.worktree })
	return head === undefined ? undefined : { head, dirty: undefined }
}

/** The git folder of the checkout at `worktree`: its `.git` folder, or the folder its `.git` file names. */
function gitFolderOf(params: { worktree: string }): string | undefined {
	const entry = join(params.worktree, GIT_ENTRY)
	try {
		if (statSync(entry).isDirectory()) return entry
	} catch {
		return undefined
	}
	const target = GITDIR_LINE_PATTERN.exec(textOf(entry) ?? '')?.[1]
	return target === undefined ? undefined : resolve(params.worktree, target)
}

/** The common git folder of `gitFolder`: the one its `commondir` file names, else itself. */
function commonFolderOf(params: { gitFolder: string }): string {
	const commondir = textOf(join(params.gitFolder, COMMONDIR_FILE))?.trim()
	return commondir === undefined ? params.gitFolder : resolve(params.gitFolder, commondir)
}

/** The text of the file at `path`; undefined when it cannot be read. */
function textOf(path: string): string | undefined {
	try {
		return readFileSync(path, 'utf8')
	} catch {
		return undefined
	}
}
