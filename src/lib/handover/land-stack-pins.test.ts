/**
 * Two stack moves of a lot with no merge stay as they are: a linear stacked lot is rebased onto its moved parent's new
 * tip, and a lot with nothing beyond its pushed head follows the host's rewrite with a hard-keeping reset.
 */
import { parentChangeRequest, recordingHost, stackedRepository } from '../../../test/land-lot.ts'
import {
	childHead,
	hostRewritesChild,
	isAncestor,
	moveParent,
	originHead,
	parentsOf,
	squashParent,
} from '../../../test/land-stack.ts'
import { git } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { SHORT_SHA_LENGTH } from '../gate-records/gate-records.constants.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { landLot } from './land-lot.ts'
import { STACK_LANDING_LINES } from './land-stack.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RecordingHost, StackedRepository } from '../../../test/land-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-12-22T09:00:00Z')
const CHILD = '0002-repo-y'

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

/** The commits of `range` in the child's worktree that hold more than one parent: the merges. */
function mergesIn(params: { stack: StackedRepository; range: string }): string {
	return git({
		root: params.stack.child.worktree,
		args: ['rev-list', '--merges', params.range],
	}).trim()
}

describe('a stack move of a lot holding no merge', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('2.1 a linear stacked lot whose open parent moved -> rebased onto the parent new tip, no merge commit, exit 0', () => {
		const stack = stackedRepository()
		const tip = moveParent({ stack, files: { 'src/w.ts': 'export const w = 3\n' } })
		const host = recordingHost({ parent: parentChangeRequest() })

		const landed = landChild({ stack, host })

		expect({
			exitCode: landed.exitCode,
			restacked: landed.lines.includes(
				fillMessage({
					template: STACK_LANDING_LINES.restacked,
					values: { parent: 'feat/x', commit: tip.slice(0, SHORT_SHA_LENGTH) },
				}),
			),
			onParentTip: parentsOf({ stack, commit: childHead({ stack }) }),
			holdsTip: isAncestor({ stack, ancestor: tip, of: 'HEAD' }),
			merges: mergesIn({ stack, range: `${tip}..${originHead({ stack, branch: 'feat/y' })}` }),
			pushed: originHead({ stack, branch: 'feat/y' }) === childHead({ stack }),
		}).toEqual({
			exitCode: 0,
			restacked: true,
			onParentTip: [tip],
			holdsTip: true,
			merges: '',
			pushed: true,
		})
	})

	it('2.5 the host rewrote the branch, nothing beyond the pushed head -> reset --keep onto the rewrite, no new commit, exit 0', () => {
		const stack = stackedRepository()
		const host = recordingHost({ stacks: true, parent: parentChangeRequest() })
		landChild({ stack, host })
		squashParent({ stack })
		const rewritten = hostRewritesChild({ stack })
		host.setParent(parentChangeRequest({ state: 'merged' }))

		const landed = landChild({ stack, host })

		expect({
			exitCode: landed.exitCode,
			followed: landed.lines.includes(
				fillMessage({
					template: STACK_LANDING_LINES.followed,
					values: { branch: 'feat/y', base: 'main', commit: rewritten.slice(0, SHORT_SHA_LENGTH) },
				}),
			),
			head: childHead({ stack }),
			newCommits: git({
				root: stack.child.worktree,
				args: ['rev-list', '--count', `${rewritten}..HEAD`],
			}).trim(),
			pushed: originHead({ stack, branch: 'feat/y' }),
		}).toEqual({
			exitCode: 0,
			followed: true,
			head: rewritten,
			newCommits: '0',
			pushed: rewritten,
		})
	})
})
