/**
 * A stacked lot that holds a merge is merged, never linearised: the open parent's new tip, origin's base once the
 * parent merged (its commits kept) and the host's rewrite of its branch are merged into it; the commits a stack move
 * wrote are held again, and a refusal undoes every move.
 */
import { REFUSED_READ } from '../../../test/failing-git.constants.ts'
import { failGitReadsOf } from '../../../test/failing-git.ts'
import {
	landOnOrigin,
	parentChangeRequest,
	recordingHost,
	stackedRepository,
} from '../../../test/land-lot.ts'
import {
	childHead,
	holdMerge,
	hostRewritesChild,
	isAncestor,
	messageOf,
	midMerge,
	moveParent,
	nameOriginBaseMerges,
	originHead,
	parentsOf,
	squashParent,
	storeStackedRepository,
} from '../../../test/land-stack.ts'
import { commitIn } from '../../../test/landing-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { SHORT_SHA_LENGTH } from '../gate-records/gate-records.constants.ts'
import { MERGE_MESSAGE, MERGE_ROLES } from '../landing/merge-into.constants.ts'
import { tierModelNames } from '../models/model-names.ts'
import { LANDING_LINES } from './land-lot.constants.ts'
import { landLot } from './land-lot.ts'
import { LANDING_NAME_LINES } from './landing-names.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RecordingHost, StackedRepository } from '../../../test/land-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-12-22T09:00:00Z')
const CHILD = '0002-repo-y'

/** The lines of a stack's kept merge shape, in their words: their keys do not exist before the change. */
const REMERGED_LINE = 'merged {label} {commit} (the lot holds a merge: kept merge-shaped)'
const MERGE_CONFLICT_LINE =
	'lot land: merging {label} into {lot} conflicts in {files}: the merge is undone; merge {label} into {lot} and resolve, then land again'
const KEPT_MERGED_LINE =
	"{lot} holds a merge: its parent's commits stay, and it is merged with origin/{base} when behind"
const SHAPE_UNREAD_PATTERN = `^lot land: ${CHILD}'s shape against feat/x cannot be read: .*${REFUSED_READ}.*: nothing pushed$`

/** `landLot` of the stack's child `feat/y` into main through `host`. */
function landChild(params: { stack: StackedRepository; host: RecordingHost }) {
	return landLot({
		lot: CHILD,
		worktree: params.stack.child.worktree,
		branch: 'feat/y',
		base: 'main',
		lotFolder: params.stack.child.lotFolder,
		host: params.host.host,
		now: NOW,
	})
}

/** The line `template` gives for a label and a commit (shortened as the landing shortens it). */
function mergedLineOf(params: { label: string; commit: string }): string {
	return REMERGED_LINE.replace('{label}', params.label).replace(
		'{commit}',
		params.commit.slice(0, SHORT_SHA_LENGTH),
	)
}

/** The child landed once as a native stack's top (its branch pushed, its landing recorded), a merge held after it. */
function landedThenHoldsMerge(params: { stack: StackedRepository; host: RecordingHost }): void {
	const landed = landChild(params)
	if (landed.exitCode !== 0)
		throw new Error(`the first landing exited ${landed.exitCode}: ${landed.lines.join(' | ')}`)
	commitIn({
		root: params.stack.child.worktree,
		files: { 'src/z.ts': 'export const z = 4\n' },
		message: 'feat(y): z answers four',
	})
	holdMerge({
		stack: params.stack,
		topic: { 'src/z.ts': 'export const z = 5\n' },
		resolved: { 'src/z.ts': 'export const z = 6\n' },
	})
}

const Y_TOPIC = { 'src/y.ts': 'export const y = 5\n' }
const Y_RESOLVED = { 'src/y.ts': 'export const y = 6\n' }

describe(
	'lot land: a stacked lot that holds a merge',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it('2.2 a stacked lot holding a merge, its open parent moved -> merged with the parent tip as second parent, the remerged line naming feat/x, the old head an ancestor, the parent-tip role message, exit 0', () => {
			const stack = stackedRepository()
			holdMerge({ stack, topic: Y_TOPIC, resolved: Y_RESOLVED })
			const head = childHead({ stack })
			const tip = moveParent({
				stack,
				files: { 'src/w.ts': 'export const w = 3\n' },
			})
			const host = recordingHost({ parent: parentChangeRequest() })

			const landed = landChild({ stack, host })

			const pushed = originHead({ stack, branch: 'feat/y' })
			expect({
				exitCode: landed.exitCode,
				remerged: landed.lines.includes(mergedLineOf({ label: 'feat/x', commit: tip })),
				second: pushed === '' ? '' : parentsOf({ stack, commit: pushed })[1],
				kept: pushed !== '' && isAncestor({ stack, ancestor: head, of: pushed }),
				message: pushed === '' ? '' : messageOf({ stack, commit: pushed }),
			}).toEqual({
				exitCode: 0,
				remerged: true,
				second: tip,
				kept: true,
				message: MERGE_MESSAGE.replace('{role}', MERGE_ROLES.onParentTip),
			})
		})

		it('2.3 the same, the parent tip conflicting with the lot in src/y.ts -> only the stack merge-conflict line naming src/y.ts, exit 2, no MERGE_HEAD, HEAD as before, nothing pushed', () => {
			const stack = stackedRepository()
			holdMerge({ stack, topic: Y_TOPIC, resolved: Y_RESOLVED })
			const head = childHead({ stack })
			moveParent({ stack, files: { 'src/y.ts': 'export const y = 9\n' } })
			const host = recordingHost({ parent: parentChangeRequest() })

			const landed = landChild({ stack, host })

			expect({
				exitCode: landed.exitCode,
				lines: landed.lines,
				mergeHead: midMerge({ stack }),
				head: childHead({ stack }),
				pushed: originHead({ stack, branch: 'feat/y' }),
			}).toEqual({
				exitCode: 2,
				lines: [
					MERGE_CONFLICT_LINE.replaceAll('{label}', 'feat/x')
						.replaceAll('{lot}', CHILD)
						.replace('{files}', 'src/y.ts'),
				],
				mergeHead: false,
				head,
				pushed: '',
			})
		})

		it("2.4 a stacked lot holding a merge, its parent squash-merged -> the parent's tip and the old head kept, the kept-merged line then origin's base merged under its role as second parent, pushed at HEAD", () => {
			const stack = stackedRepository()
			holdMerge({ stack, topic: Y_TOPIC, resolved: Y_RESOLVED })
			const head = childHead({ stack })
			const tip = squashParent({ stack })
			const host = recordingHost({
				parent: parentChangeRequest({ state: 'merged' }),
			})

			const landed = landChild({ stack, host })

			const pushed = originHead({ stack, branch: 'feat/y' })
			const kept = KEPT_MERGED_LINE.replace('{lot}', CHILD).replace('{base}', 'main')
			const merged = mergedLineOf({ label: 'origin/main', commit: tip })
			expect({
				exitCode: landed.exitCode,
				moves: landed.lines.filter((line) => line === kept || line === merged),
				parentKept: pushed !== '' && isAncestor({ stack, ancestor: stack.parent.tip, of: pushed }),
				headKept: pushed !== '' && isAncestor({ stack, ancestor: head, of: pushed }),
				second: pushed === '' ? '' : parentsOf({ stack, commit: pushed })[1],
				message: pushed === '' ? '' : messageOf({ stack, commit: pushed }),
				pushedIsHead: pushed === childHead({ stack }),
			}).toEqual({
				exitCode: 0,
				moves: [kept, merged],
				parentKept: true,
				headKept: true,
				second: tip,
				message: MERGE_MESSAGE.replace('{role}', MERGE_ROLES.ontoOrigin),
				pushedIsHead: true,
			})
		})
	},
)

describe(
	'lot land: a stacked lot after the host rewrote its branch',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it("2.5 the host rewrote the branch, the lot holds a merge in its own commits beyond the pushed head -> the rewrite merged as second parent under the host's-rewrite role, the remerged line naming origin/feat/y, pushed on top of it (its lease)", () => {
			const stack = stackedRepository()
			const host = recordingHost({
				stacks: true,
				parent: parentChangeRequest(),
			})
			landedThenHoldsMerge({ stack, host })
			const head = childHead({ stack })
			squashParent({ stack })
			const rewritten = hostRewritesChild({ stack })
			host.setParent(parentChangeRequest({ state: 'merged' }))

			const landed = landChild({ stack, host })

			const pushed = originHead({ stack, branch: 'feat/y' })
			expect({
				exitCode: landed.exitCode,
				remerged: landed.lines.includes(
					mergedLineOf({ label: 'origin/feat/y', commit: rewritten }),
				),
				second: pushed === '' ? '' : parentsOf({ stack, commit: pushed })[1],
				headKept: pushed !== '' && isAncestor({ stack, ancestor: head, of: pushed }),
				message: pushed === '' ? '' : messageOf({ stack, commit: pushed }),
			}).toEqual({
				exitCode: 0,
				remerged: true,
				second: rewritten,
				headKept: true,
				message: MERGE_MESSAGE.replace('{role}', MERGE_ROLES.followHost),
			})
		})

		it("2.8 the host rewrote the branch, the lot holds a merge beyond the pushed head, origin's base moved past it, a hook naming a recorded model on line 2 of the base merge's message alone (git passes the subject with no trailing newline) -> the rewrite's remerged line, then the commit name hold's line then the moves-undone line, both merges undone to the entry head, exit 1, nothing pushed", () => {
			const stack = storeStackedRepository()
			const host = recordingHost({
				stacks: true,
				parent: parentChangeRequest(),
			})
			landedThenHoldsMerge({ stack, host })
			const head = childHead({ stack })
			squashParent({ stack })
			const rewritten = hostRewritesChild({ stack })
			landOnOrigin({
				origin: stack.origin,
				files: { 'src/other.ts': 'export const other = 1\n' },
			})
			host.setParent(parentChangeRequest({ state: 'merged' }))
			nameOriginBaseMerges({ root: stack.root })

			const landed = landChild({ stack, host })

			expect({
				exitCode: landed.exitCode,
				remerged: landed.lines.includes(
					mergedLineOf({ label: 'origin/feat/y', commit: rewritten }),
				),
				held: nameRefusalPattern().test(landed.lines.at(-2) ?? ''),
				last: landed.lines.at(-1),
				head: childHead({ stack }),
				rewriteMerged: isAncestor({
					stack,
					ancestor: rewritten,
					of: childHead({ stack }),
				}),
				mergeHead: midMerge({ stack }),
				pushed: originHead({ stack, branch: 'feat/y' }),
			}).toEqual({
				exitCode: 1,
				remerged: true,
				held: true,
				last: LANDING_LINES.moveUndone,
				head,
				rewriteMerged: false,
				mergeHead: false,
				pushed: rewritten,
			})
		})
	},
)

/**
 * The line the hook writes the model name on in land's merge message: git hands the hook the subject with no trailing
 * newline, so the name the hook appends after one newline is the second line.
 */
const HOOK_NAME_LINE = 2

/** The model-name hold's refusal of the merge commit land wrote: its template filled, the sha any short sha. */
function nameRefusalPattern(): RegExp {
	const filled = LANDING_NAME_LINES.commit
		.replace('{sha}', '\u0000')
		.replace('{line}', String(HOOK_NAME_LINE))
		.replace('{name}', tierModelNames()[0] ?? '')
		.replace('{lot}', CHILD)
	const escaped = filled.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
	return new RegExp(`^${escaped.replace('\u0000', '[0-9a-f]+')}$`)
}

describe(
	'lot land: a stacked lot whose shape cannot be read',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it('2.7 a git that fails rev-list --merges, the open parent moved -> exactly one line, the stack shape-unread line against feat/x, exit 2, HEAD as before, nothing pushed', () => {
			const stack = stackedRepository()
			const head = childHead({ stack })
			moveParent({ stack, files: { 'src/w.ts': 'export const w = 3\n' } })
			const host = recordingHost({ parent: parentChangeRequest() })
			failGitReadsOf({ pattern: 'rev-list --merges' })

			const landed = landChild({ stack, host })

			vi.unstubAllEnvs()
			expect({
				exitCode: landed.exitCode,
				lines: landed.lines.length,
				unread: new RegExp(SHAPE_UNREAD_PATTERN).test(landed.lines[0] ?? ''),
				head: childHead({ stack }),
				pushed: originHead({ stack, branch: 'feat/y' }),
			}).toEqual({ exitCode: 2, lines: 1, unread: true, head, pushed: '' })
		})
	},
)
