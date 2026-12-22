/**
 * The stack step of a landing (33CI CI4, FIX-ci-loop section 1). A lot started on another (`stack.json`, the parent
 * only) lands on its parent: its change request is based on the parent's branch (and linked to the parent's as a native
 * stack when the host has stacks), rebased onto the parent's newest tip when the parent moved. Once the parent merged
 * (its landing state), the lot drops the parent's commits: rebased `--onto` origin's base from its fork point, the
 * newest commit of the parent's line it holds (`lotBaseOf`, reflog-aware: an amended, rebased or squashed parent
 * moves only the lot's own commits); when the host already rewrote origin's branch (a native stack), the lot follows
 * it (never forcing its own rebase over the host's). A conflict stops the landing, the rebase undone: never a silent
 * resolution.
 */
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'

import { SHORT_SHA_LENGTH } from '../gate-records/gate-records.constants.ts'
import { ORIGIN_BRANCH_REF_PREFIX } from '../gate/gate-base.constants.ts'
import { isAncestorCommit, readCommitOrNone, readGit } from '../git.ts'
import { hostNounsOf } from '../host/select-host.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { lotBaseOf } from '../landing/lot-base.ts'
import { readLotLanding, recordLanded } from '../landing/lot-landing.ts'
import { lotShapeOf } from '../landing/lot-shape.ts'
import { MERGE_ROLES } from '../landing/merge-into.constants.ts'
import { mergeInto } from '../landing/merge-into.ts'
import { rebaseOnto } from '../landing/rebase-onto.ts'
import { readStack } from '../store/stack.ts'
import { ORIGIN_LABEL } from './land-lot.constants.ts'
import { readLanding } from './land-record.ts'
import { STACK_CONFLICT_EXIT, STACK_LANDING_LINES } from './land-stack.constants.ts'

import type { HostAdapter, ChangeRequest } from '../host/host.types.ts'
import type { LandingState } from '../landing/landing-state.types.ts'
import type { LotBase } from '../landing/lot-base.types.ts'
import type { LotLanding } from '../landing/lot-landing.types.ts'
import type { MergeRole } from '../landing/merge-into.types.ts'
import type { StackRecord } from '../store/stack.types.ts'
import type { LandingRecord } from './land-lot.types.ts'
import type { StackLanding, StackMove, StackRefusal } from './land-stack.types.ts'

/**
 * How the stacked lot in `lotFolder` lands now, its rebase done; undefined for a lot that is not stacked; the refusal
 * of a parent whose records or change request are missing, or of a rebase that conflicts (exit 2). `landing` is the lot's own landing record (the head its last landing pushed).
 *
 * @intent land a lot started on another open lot as a stack
 * @internal
 */
export function prepareStackLanding(params: {
	lot: string
	worktree: string
	branch: string
	base: string
	lotFolder: string
	host: HostAdapter
	landing: LandingRecord | undefined
	/** When the landing runs: the time of the parent's landed fact it records. */
	now: Date
}): StackLanding | StackRefusal | undefined {
	const record = readStack({ lotFolder: params.lotFolder })
	if (record === undefined) return undefined
	if ('damage' in record)
		return {
			exitCode: 1,
			refusal: fillMessage({
				template: STACK_LANDING_LINES.damaged,
				values: { lot: params.lot, damage: record.damage },
			}),
		}
	const parent = readParent({ ...params, record })
	if ('refusal' in parent) return parent
	const originBase = `${ORIGIN_BRANCH_REF_PREFIX}${params.base}`
	const base = lotBaseOf({
		root: params.worktree,
		head: 'HEAD',
		baseRef: originBase,
		parent: { branch: parent.branch, landing: parent.landing },
	})
	if ('refusal' in base) return { exitCode: 1, refusal: `lot land: ${base.refusal}` }
	if (parent.landing.kind === 'merged')
		return offMergedParent({
			...params,
			record,
			lotBase: base,
			parentChangeRequest: parent.changeRequest,
		})
	// the parent is open: its change request is what the child's stacks on
	const parentChangeRequest = parent.changeRequest
	if (parentChangeRequest === undefined)
		return {
			exitCode: 1,
			refusal: noParentRefusal({ ...params, parent: record.parent }),
		}
	const support = params.host.probeStacks({ root: params.worktree })
	const restacked = onParentTip({ ...params, base, parentBranch: parent.branch })
	if ('refusal' in restacked) return restacked
	const note = support.stacks
		? []
		: [
				fillMessage({
					template: STACK_LANDING_LINES.basedOn,
					values: {
						number: String(parentChangeRequest.number),
						branch: parent.branch,
						why: support.why,
					},
				}),
			]
	return {
		changeRequestBase: parent.branch,
		textBase: base.ref,
		route: support.stacks ? 'native' : 'branch',
		// a change request a landing opened on a host with stacks was linked then: the landing refuses otherwise
		linked: support.stacks && params.landing?.branch === params.branch,
		parentMerged: false,
		parentChangeRequest,
		...(restacked.wrote !== undefined && { wrote: restacked.wrote }),
		lines: [...note, ...restacked.lines],
	}
}

/**
 * After the change request is known: a stacked change request just opened on a host with stacks is linked on its parent's
 * (the parent open), and one that merges into another branch than the landing's is retargeted; the lines saying so, or
 * the host's refusal.
 *
 * @intent keep a stacked change request on the right base
 * @internal
 */
export function settleStackedChangeRequest(params: {
	worktree: string
	host: HostAdapter
	stack: StackLanding
	changeRequest: ChangeRequest
	opened: boolean
}): { lines: string[] } | { refusal: string } {
	const { host, stack, changeRequest, worktree } = params
	const lines: string[] = []
	const parentChangeRequest = stack.parentChangeRequest
	if (
		stack.route === 'native' &&
		!stack.linked &&
		!stack.parentMerged &&
		parentChangeRequest !== undefined
	) {
		const linked = host.linkStack({
			root: worktree,
			parent: parentChangeRequest.url,
			child: changeRequest.url,
		})
		if (linked !== undefined) return linked
		lines.push(
			fillMessage({
				template: STACK_LANDING_LINES.linked,
				values: { number: String(parentChangeRequest.number) },
			}),
		)
	}
	if (!params.opened && changeRequest.base !== stack.changeRequestBase) {
		const moved = host.retargetChangeRequest({
			root: worktree,
			number: changeRequest.number,
			base: stack.changeRequestBase,
		})
		if (moved !== undefined) return moved
		lines.push(
			fillMessage({
				template: STACK_LANDING_LINES.retargeted,
				values: {
					...hostNounsOf({ root: params.worktree }),
					number: String(changeRequest.number),
					base: stack.changeRequestBase,
				},
			}),
		)
	}
	return { lines }
}

/**
 * The parent lot's branch, its landing state (its landed fact, else git and the host) and its change request (the one its
 * landing state names, else its `landing.json`'s as the host holds it), or the refusal.
 */
function readParent(params: {
	lot: string
	worktree: string
	lotFolder: string
	host: HostAdapter
	record: StackRecord
	now: Date
}): { branch: string; landing: LandingState; changeRequest?: ChangeRequest } | StackRefusal {
	const { record, lot } = params
	const parentFolder = join(dirname(params.lotFolder), record.parent)
	const read = readLotLanding({ lotFolder: parentFolder, root: params.worktree, host: params.host })
	if ('refusal' in read)
		return {
			exitCode: 1,
			refusal: fillMessage({
				template: STACK_LANDING_LINES.noParent,
				values: { lot, parent: record.parent },
			}),
		}
	const { state } = read
	// a landing acts: a parent proven merged (git or the host) gets its landed fact, as lot close records it
	const recorded = recordedParentOf({ lot, parent: record.parent, landing: read, now: params.now })
	if (recorded !== undefined) return recorded
	if (state.kind === 'unlanded' && state.hostRefusal !== undefined)
		return { exitCode: 1, refusal: `lot land: ${state.hostRefusal}` }
	const branch = read.identity.branch
	const changeRequest = 'changeRequest' in state ? state.changeRequest : undefined
	if (changeRequest !== undefined) return { branch, landing: state, changeRequest: changeRequest }
	const number = readLanding({ lotFolder: parentFolder })?.number
	const asked =
		number === undefined
			? undefined
			: params.host.readChangeRequest({ root: params.worktree, ref: String(number) })
	if (asked !== undefined && 'refusal' in asked)
		return { exitCode: 1, refusal: `lot land: ${asked.refusal}` }
	return { branch, landing: state, ...(asked !== undefined && { changeRequest: asked }) }
}

/** The parent's landed fact written when its landing is proven merged; the refusal when it cannot be written. */
function recordedParentOf(params: {
	lot: string
	parent: string
	landing: LotLanding
	now: Date
}): StackRefusal | undefined {
	try {
		recordLanded({ landing: params.landing, now: params.now })
		return undefined
	} catch (error) {
		return {
			exitCode: 1,
			refusal: fillMessage({
				template: STACK_LANDING_LINES.parentNotRecorded,
				values: {
					lot: params.lot,
					parent: params.parent,
					reason: (error as Error).message.trim(),
				},
			}),
		}
	}
}

/**
 * The lot moved onto its parent's newest branch tip when it does not hold it, from its fork point so only its own
 * commits move (`movedOnto`): merged when it holds a merge, else rebased; the lines saying so, a refusal.
 */
function onParentTip(params: {
	lot: string
	worktree: string
	base: LotBase
	parentBranch: string
}): StackMove | StackRefusal {
	const { worktree, base } = params
	const tip = readCommitOrNone({ root: worktree, ref: base.ref })
	if (tip === undefined || isAncestorCommit({ root: worktree, ancestor: tip, descendant: 'HEAD' }))
		return { lines: [] }
	return movedOnto({
		lot: params.lot,
		worktree,
		onto: tip,
		upstream: base.forkPoint,
		label: params.parentBranch,
		role: MERGE_ROLES.onParentTip,
		rebasedLine: fillMessage({
			template: STACK_LANDING_LINES.restacked,
			values: { parent: params.parentBranch, commit: tip.slice(0, SHORT_SHA_LENGTH) },
		}),
	})
}

/**
 * The lot off its merged parent: when the host already rewrote origin's branch (a native stack's top once its bottom
 * merged: origin's branch is no longer the head the lot's last landing pushed), the lot follows that rewrite; else it
 * is rebased `--onto` origin's base from its fork point, unless origin's base holds the fork point already (the base's
 * own rebase does the rest).
 */
function offMergedParent(params: {
	lot: string
	worktree: string
	branch: string
	base: string
	record: StackRecord
	lotBase: LotBase
	parentChangeRequest: ChangeRequest | undefined
	landing: LandingRecord | undefined
}): StackLanding | StackRefusal {
	const originBase = `${ORIGIN_BRANCH_REF_PREFIX}${params.base}`
	const rewritten = hostRewriteOf(params)
	const moved: StackMove | StackRefusal =
		rewritten === undefined
			? offParentCommits({ ...params, originBase })
			: followHost({ ...params, remote: rewritten.remote, pushed: rewritten.pushed })
	if ('refusal' in moved) return moved
	return {
		changeRequestBase: params.base,
		textBase: originBase,
		route: rewritten === undefined ? 'branch' : 'native',
		linked: rewritten !== undefined,
		parentMerged: true,
		parentChangeRequest: params.parentChangeRequest,
		...(moved.lease !== undefined && { lease: moved.lease }),
		...(moved.wrote !== undefined && { wrote: moved.wrote }),
		lines: moved.lines,
	}
}
/**
 * Origin's branch as the host rewrote it once the parent merged: it is not the head the lot's last landing pushed,
 * and that head is known (a lot that never pushed was never rewritten); undefined otherwise.
 */
function hostRewriteOf(params: {
	worktree: string
	branch: string
	landing: LandingRecord | undefined
}): { remote: string; pushed: string } | undefined {
	const remote = readCommitOrNone({
		root: params.worktree,
		ref: `${ORIGIN_BRANCH_REF_PREFIX}${params.branch}`,
	})
	const pushed = params.landing?.branch === params.branch ? params.landing.head : undefined
	if (remote === undefined || pushed === undefined || remote === pushed) return undefined
	return { remote, pushed }
}

/**
 * The lot rebased `--onto` origin's base from its fork point, unless origin's base holds the fork point (a parent
 * merged with its own commits, or a lot already moved: the base's own rebase does the rest). A lot that holds a merge
 * is not moved: its parent's commits stay, and the move onto origin merges origin's base when it is behind.
 */
function offParentCommits(params: {
	lot: string
	worktree: string
	base: string
	originBase: string
	record: StackRecord
	lotBase: LotBase
	parentChangeRequest: ChangeRequest | undefined
}): StackMove | StackRefusal {
	const { worktree, lotBase } = params
	const baseTip = readGit({ root: worktree, args: ['rev-parse', params.originBase] }).trim()
	if (isAncestorCommit({ root: worktree, ancestor: lotBase.forkPoint, descendant: baseTip }))
		return { lines: [] }
	const label = ORIGIN_LABEL.replace('{branch}', () => params.base)
	const shape = lotShapeOf({ worktree, upstream: lotBase.forkPoint })
	if (typeof shape === 'object') return shapeRefusalOf({ lot: params.lot, onto: label, shape })
	if (shape === 'merge')
		return {
			lines: [
				fillMessage({
					template: STACK_LANDING_LINES.keptMerged,
					values: { lot: params.lot, base: params.base },
				}),
			],
		}
	const rebased = stackRebaseOf({
		lot: params.lot,
		worktree,
		onto: baseTip,
		upstream: lotBase.forkPoint,
		label,
	})
	if ('refusal' in rebased) return rebased
	return {
		wrote: rebased.wrote,
		lines: [
			fillMessage({
				template: STACK_LANDING_LINES.offParent,
				values: {
					parent: params.record.parent,
					base: params.base,
					commit: baseTip.slice(0, SHORT_SHA_LENGTH),
					merged:
						params.parentChangeRequest === undefined
							? params.record.parent
							: `#${params.parentChangeRequest.number}`,
				},
			}),
		],
	}
}

/**
 * The host's rewrite followed: nothing local beyond the last pushed head, the worktree moves to it (`git reset
 * --keep`); more, those commits moved onto it (`movedOnto`: merged when they hold a merge, else rebased). Its head is
 * the next push's lease.
 */
function followHost(params: {
	lot: string
	worktree: string
	branch: string
	base: string
	remote: string
	pushed: string
}): StackMove | StackRefusal {
	const { worktree, remote, pushed } = params
	const label = ORIGIN_LABEL.replace('{branch}', () => params.branch)
	const followed = fillMessage({
		template: STACK_LANDING_LINES.followed,
		values: { branch: params.branch, base: params.base, commit: remote.slice(0, SHORT_SHA_LENGTH) },
	})
	const head = readGit({ root: worktree, args: ['rev-parse', 'HEAD'] }).trim()
	if (head === pushed) {
		const reset = resetKeep({ lot: params.lot, worktree, onto: remote, label })
		return reset ?? { lease: remote, lines: [followed] }
	}
	const moved = movedOnto({
		lot: params.lot,
		worktree,
		onto: remote,
		upstream: pushed,
		label,
		role: MERGE_ROLES.followHost,
		rebasedLine: followed,
	})
	if ('refusal' in moved) return moved
	return { ...moved, lease: remote }
}

/** `git reset --keep <onto>`: the worktree moved; the refusal, with git's own words, when git cannot move it. */
function resetKeep(params: {
	lot: string
	worktree: string
	onto: string
	label: string
}): StackRefusal | undefined {
	const reset = spawnSync('git', ['reset', '--quiet', '--keep', params.onto], {
		cwd: params.worktree,
		encoding: 'utf8',
	})
	if (reset.status === 0) return undefined
	return {
		exitCode: 1,
		refusal: fillMessage({
			template: STACK_LANDING_LINES.resetFailed,
			values: {
				lot: params.lot,
				onto: params.label,
				reason: reset.stderr.trim().split('\n')[0] || `exit ${reset.status}`,
			},
		}),
	}
}

/**
 * The lot's commits after `upstream` moved onto `onto`: merged in (`mergeInto`) when they hold a merge, never
 * linearised; else rebased (`rebasedLine` saying so). The range of the commits the move wrote, or its refusal; a shape
 * that cannot be read refuses.
 */
function movedOnto(params: {
	lot: string
	worktree: string
	onto: string
	upstream: string
	/** How the lines name `onto`. */
	label: string
	role: MergeRole
	rebasedLine: string
}): StackMove | StackRefusal {
	const { lot, worktree, label } = params
	const shape = lotShapeOf({ worktree, upstream: params.upstream })
	if (typeof shape === 'object') return shapeRefusalOf({ lot, onto: label, shape })
	if (shape === 'merge')
		return stackMergeOf({ lot, worktree, tip: params.onto, role: params.role, label })
	const rebased = stackRebaseOf(params)
	if ('refusal' in rebased) return rebased
	return { wrote: rebased.wrote, lines: [params.rebasedLine] }
}

/**
 * `rebaseOnto` of the stacked lot, each answer in the stack's words: a stop that is undone or not, exit 2; a rebase git
 * refused before it started, exit 1.
 */
function stackRebaseOf(params: {
	lot: string
	worktree: string
	onto: string
	upstream: string
	label: string
}): { wrote: string } | StackRefusal {
	const rebased = rebaseOnto(params)
	if (rebased.kind === 'done') return { wrote: rebased.wrote }
	const values = { lot: params.lot, onto: params.label }
	if (rebased.kind === 'failed')
		return {
			exitCode: 1,
			refusal: fillMessage({
				template: STACK_LANDING_LINES.rebaseFailed,
				values: { ...values, reason: rebased.reason },
			}),
		}
	const files = rebased.files.length > 0 ? rebased.files.join(', ') : 'the lot'
	return {
		exitCode: STACK_CONFLICT_EXIT,
		refusal:
			rebased.kind === 'notUndone'
				? fillMessage({
						template: STACK_LANDING_LINES.notUndone,
						values: { ...values, files, reason: rebased.reason },
					})
				: fillMessage({ template: STACK_LANDING_LINES.conflict, values: { ...values, files } }),
	}
}

/**
 * `mergeInto` of the stacked lot, each answer in the stack's words: the remerged line and the merge commit alone as
 * what it wrote; a conflict or a merge not undone exits 2 (the stack's code), a failed merge 1.
 */
function stackMergeOf(params: {
	lot: string
	worktree: string
	tip: string
	role: MergeRole
	label: string
}): StackMove | StackRefusal {
	const merged = mergeInto({ worktree: params.worktree, tip: params.tip, role: params.role })
	const values = { lot: params.lot, label: params.label }
	switch (merged.kind) {
		case 'done':
			return {
				wrote: 'HEAD^!',
				lines: [
					fillMessage({
						template: STACK_LANDING_LINES.remerged,
						values: { ...values, commit: params.tip.slice(0, SHORT_SHA_LENGTH) },
					}),
				],
			}
		case 'conflict':
			return {
				exitCode: STACK_CONFLICT_EXIT,
				refusal: fillMessage({
					template: STACK_LANDING_LINES.mergeConflict,
					values: {
						...values,
						files: merged.files.length > 0 ? merged.files.join(', ') : 'the lot',
					},
				}),
			}
		case 'notUndone':
			return {
				exitCode: STACK_CONFLICT_EXIT,
				refusal: fillMessage({
					template: STACK_LANDING_LINES.mergeNotUndone,
					values: { ...values, reason: merged.reason },
				}),
			}
		case 'failed':
			return {
				exitCode: 1,
				refusal: fillMessage({
					template: STACK_LANDING_LINES.mergeFailed,
					values: { ...values, reason: merged.reason },
				}),
			}
	}
}

/** The refusal of a stacked lot whose shape against `onto` cannot be read: exit 2, the stack's code. */
function shapeRefusalOf(params: {
	lot: string
	onto: string
	shape: { reason: string }
}): StackRefusal {
	return {
		exitCode: STACK_CONFLICT_EXIT,
		refusal: fillMessage({
			template: STACK_LANDING_LINES.shapeUnread,
			values: { lot: params.lot, onto: params.onto, reason: params.shape.reason },
		}),
	}
}

/** Why a stacked lot cannot land yet: its parent has no change request; lot land the parent first. */
function noParentRefusal(params: { worktree: string; lot: string; parent: string }): string {
	return fillMessage({
		template: STACK_LANDING_LINES.noParentChangeRequest,
		values: { ...hostNounsOf({ root: params.worktree }), lot: params.lot, parent: params.parent },
	})
}
