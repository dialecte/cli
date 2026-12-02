/**
 * The landing state of a lot (FIX-ci-loop design, section 1): the one reader every verb asks whether a lot landed.
 * Evidence in order, the first that decides wins: nothing beyond its cut (`empty`); its tip on the base (`ancestor`);
 * the host's merged change request of the lot (`host`, asked only when a host is given); its work contained in the base
 * (`tree`, a squash read offline). Else unlanded, or closed when the host closed its change request unmerged. A host
 * that refuses leaves the decision to git, its reason kept on an unlanded state. A lot that records its own commits
 * (LA) lands by `ancestor` or `tree` only with work of its own, the fact naming its newest own commit; a lot without a
 * record reads as before.
 */
import { ORIGIN_BRANCH_REF_PREFIX } from '../gate/gate-base.constants.ts'
import { isAncestorCommit, readCommitOrNone, tryReadGit } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { isContainedIn } from './contained.ts'
import {
	LANDING_UNKNOWN,
	REFLOG_ENTRY_FORMAT,
	REFLOG_ENTRY_PATTERN,
} from './landing-state.constants.ts'
import { holdsLotWork, readOwnReached } from './lot-commits.ts'

import type { ChangeRequest } from '../host/host.types.ts'
import type { LandingQuery, LandingState, ReflogEntry } from './landing-state.types.ts'

/**
 * The landing state of the lot `query` names.
 *
 * @intent tell whether a lot landed, by merge, squash or the host, with one reader
 * @internal
 */
export function readLandingState(query: LandingQuery): LandingState {
	const { root, branch, baseRef, cut } = query
	const tip =
		query.tip === undefined
			? readCommitOrNone({ root, ref: `refs/heads/${branch}` })
			: readCommitOrNone({ root, ref: query.tip })
	if (tip === undefined)
		return {
			kind: 'unknown',
			reason: fillMessage({ template: LANDING_UNKNOWN.noBranch, values: { branch } }),
		}
	if (readCommitOrNone({ root, ref: baseRef }) === undefined)
		return {
			kind: 'unknown',
			reason: fillMessage({ template: LANDING_UNKNOWN.noBase, values: { ref: baseRef } }),
		}
	if (isAncestorCommit({ root, ancestor: tip, descendant: cut })) return { kind: 'empty' }
	const ownCommits = query.ownCommits ?? undefined
	if (isAncestorCommit({ root, ancestor: tip, descendant: baseRef })) {
		if (ownCommits === undefined) return { kind: 'merged', how: 'ancestor', tip }
		const own = readOwnReached({ root, cut, tip, ownCommits })
		const [newest] = own
		if (newest !== undefined && holdsLotWork({ root, commits: own }))
			return { kind: 'merged', how: 'ancestor', tip: newest.id }
		// nothing of its own under the base: only the host can say it landed (a squash, the branch reset to the base)
		const heldByHost = readLotChangeRequest({ query, tip }).changeRequest
		if (heldByHost?.state === 'merged')
			return { kind: 'merged', how: 'host', tip: heldByHost.head, changeRequest: heldByHost }
		return { kind: 'empty' }
	}
	const asked = readLotChangeRequest({ query, tip })
	if (asked.changeRequest?.state === 'merged')
		return {
			kind: 'merged',
			how: 'host',
			tip: asked.changeRequest.head,
			changeRequest: asked.changeRequest,
		}
	const contained = treeLandingOf({ root, baseRef, cut, tip, ownCommits })
	if (contained !== undefined) return contained
	if (asked.changeRequest?.state === 'closed')
		return { kind: 'closed', changeRequest: asked.changeRequest }
	return {
		kind: 'unlanded',
		...(asked.changeRequest && { changeRequest: asked.changeRequest }),
		...(asked.refusal !== undefined && { hostRefusal: asked.refusal }),
		...(isUnprovenOffline({ query, answered: asked.changeRequest !== undefined }) && {
			proof: 'offline-unproven' as const,
		}),
	}
}

/**
 * The tree step: a lot without a record lands by tree when its tip's work is in the base (today's reading). A recorded
 * lot lands by tree on its newest own commit, never on an unrecorded tip (a commit left on top reads as work since the
 * landing), and only with work of its own; a contained tip with none (a branch moved to a squashed parent, an empty lot
 * that merged its base) holds nothing of its own. Undefined: the tree step does not decide.
 */
function treeLandingOf(params: {
	root: string
	baseRef: string
	cut: string
	tip: string
	ownCommits: ReadonlySet<string> | undefined
}): LandingState | undefined {
	const { root, baseRef, tip, ownCommits } = params
	if (ownCommits === undefined)
		return isContainedIn({ root, baseRef, commit: tip })
			? { kind: 'merged', how: 'tree', tip }
			: undefined
	// containment first, the clean-merge test of the work only when it decides: an open lot costs one rev-list more
	const own = readOwnReached({ root, cut: params.cut, tip, ownCommits })
	const [newest] = own
	const newestIn = newest !== undefined && isContainedIn({ root, baseRef, commit: newest.id })
	if (newestIn && holdsLotWork({ root, commits: own }))
		return { kind: 'merged', how: 'tree', tip: newest.id }
	if (newestIn)
		return newest.id === tip || isContainedIn({ root, baseRef, commit: tip })
			? { kind: 'empty' }
			: undefined
	const tipIn = newest?.id !== tip && isContainedIn({ root, baseRef, commit: tip })
	return tipIn && !holdsLotWork({ root, commits: own }) ? { kind: 'empty' } : undefined
}

/**
 * The lot may have landed though git alone cannot prove it: no host answered, and it has a recorded change request or a
 * branch on origin (a squash main later edited the same lines of reads unlanded to git).
 */
function isUnprovenOffline(params: { query: LandingQuery; answered: boolean }): boolean {
	const { query } = params
	if (params.answered) return false
	if (query.changeRequestNumber !== undefined) return true
	return (
		readCommitOrNone({ root: query.root, ref: `${ORIGIN_BRANCH_REF_PREFIX}${query.branch}` }) !==
		undefined
	)
}

/**
 * The lot's change request as the host holds it, when a host is given: the one its landing recorded, else the branch's
 * newest, which is the lot's only when its head is a commit of the lot (beyond its cut, held by its tip or once its
 * branch's tip); the host's refusal when it cannot say.
 */
function readLotChangeRequest(params: { query: LandingQuery; tip: string }): {
	changeRequest?: ChangeRequest
	refusal?: string
} {
	const { query } = params
	if (query.host === undefined) return {}
	const byNumber = query.changeRequestNumber !== undefined
	const read = query.host.readChangeRequest({
		root: query.root,
		ref: byNumber ? String(query.changeRequestNumber) : query.branch,
	})
	if (read === undefined) return {}
	if ('refusal' in read) return { refusal: read.refusal }
	if (byNumber || isLotCommit({ query, tip: params.tip, commit: read.head }))
		return { changeRequest: read }
	return {}
}

/**
 * `commit` is the lot's own: beyond its cut, held by its tip or reached by its branch (its reflog) since the lot was
 * created (`since`), and never a commit the branch already held then (the reflog's value at `since`, or one of its
 * ancestors): a branch name reused by a new lot never takes what the name reached before, by any path.
 */
function isLotCommit(params: { query: LandingQuery; tip: string; commit: string }): boolean {
	const { query, commit } = params
	const { root } = query
	if (commit === '' || isAncestorCommit({ root, ancestor: commit, descendant: query.cut }))
		return false
	const entries = branchReflogOf({ root, branch: query.branch })
	const from = query.since === undefined ? Number.NaN : Date.parse(query.since) / 1000
	if (Number.isNaN(from))
		return (
			isAncestorCommit({ root, ancestor: commit, descendant: params.tip }) ||
			entries.some((entry) => entry.commit === commit)
		)
	const heldAtSince = entries.find((entry) => entry.seconds < from)?.commit
	if (
		heldAtSince !== undefined &&
		isAncestorCommit({ root, ancestor: commit, descendant: heldAtSince })
	)
		return false
	return (
		isAncestorCommit({ root, ancestor: commit, descendant: params.tip }) ||
		entries.some((entry) => entry.seconds >= from && entry.commit === commit)
	)
}

/** The branch's reflog entries, newest first: each commit with the unix seconds it was written at. */
function branchReflogOf(params: { root: string; branch: string }): ReflogEntry[] {
	const reached = tryReadGit({
		root: params.root,
		args: [
			'reflog',
			'show',
			'--date=unix',
			REFLOG_ENTRY_FORMAT,
			`refs/heads/${params.branch}`,
			'--',
		],
	})
	return (reached ?? '').split('\n').flatMap(function entryOf(line) {
		const match = REFLOG_ENTRY_PATTERN.exec(line)
		if (match === null) return []
		const [, commit = '', seconds = ''] = match
		return [{ commit, seconds: Number(seconds) }]
	})
}
