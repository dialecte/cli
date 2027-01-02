/**
 * `dialecte lot land <id>`: the store lot's branch landed through its change request (`landLot`): rebased onto origin's
 * base branch when behind, pushed, its change request opened or reused as a draft and never queued (`lot approve`
 * queues it), the landing recorded in the lot's folder for `lot close`. `--draft`, from when lot land queued, is
 * refused naming the change.
 */
import { basename } from 'node:path'

import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { hasFlag, positionalArguments } from '../lib/config.ts'
import { isAncestorCommit, mainCheckoutOf, readCommitOrNone } from '../lib/git.ts'
import { landLotHeld } from '../lib/handover/land-lot.ts'
import { createHost } from '../lib/host/select-host.ts'
import { moveStaleLanded, readLiveLanded } from '../lib/landing/landed-record.ts'
import { recordedBaseOf } from '../lib/landing/recorded-base.ts'
import { textOf } from '../lib/print/print.ts'
import { readIdentity } from '../lib/store/identity.ts'
import { lotFailureExit } from '../lib/store/lot-exits.ts'
import { readCheckedLotState, registryOfLotFolder } from '../lib/store/lot-records.ts'
import { lotState } from '../lib/store/lot-state.ts'
import { requiredLotOf } from '../lib/store/resolve-lot.ts'
import { takeRunLock } from '../lib/store/run-lock.ts'
import { readStack } from '../lib/store/stack.ts'
import { commitFirstRefusal } from '../lib/worktree/uncommitted.ts'
import { LOT_LAND_LINES } from './lot-land.constants.ts'

import type { CommandResult } from '../lib/command-result.types.ts'
import type { HostAdapter } from '../lib/host/host.types.ts'
import type { HeldRunLock } from '../lib/store/run-lock.types.ts'

export function runLotLand(params: {
	cwd: string
	argv: string[]
	/** Where lots land; default: the repository's host. */
	host?: HostAdapter
	now?: Date
}): CommandResult {
	if (hasFlag(params.argv, 'draft'))
		return { exitCode: 2, output: textOf([LOT_LAND_LINES.draftGone]) }
	const ids = positionalArguments({ argv: params.argv, valueOptions: [] })
	if (ids.length !== 1) return { exitCode: 2, output: renderLotUsage() }
	const required = requiredLotOf({ argument: ids[0], cwd: params.cwd, mode: 'write' })
	if (!('lot' in required)) return { exitCode: 2, output: textOf(required.lines) }
	// the lot's run lock is held from here to the end of the landing: before any state is read, judged or written
	const lock = takeRunLock({ lockFolder: required.lot, name: basename(required.lot) })
	if ('refused' in lock)
		return lotFailureExit({ lines: [lock.refused], json: hasFlag(params.argv, 'json') })
	try {
		return runLotLandHeld({ params, ids, lock })
	} finally {
		lock.release()
	}
}

/** The landing of the lot at `lotFolder`, run under its run lock. */
function runLotLandHeld(held: {
	params: { cwd: string; argv: string[]; host?: HostAdapter; now?: Date }
	ids: string[]
	lock: HeldRunLock
}): CommandResult {
	const { params, ids, lock } = held
	const required = { lot: lock.lockFolder }
	const lot = basename(required.lot)
	// only a lot still at work lands: committed, canceled or failed is refused before any git step
	const checked = readCheckedLotState({
		lotFolder: required.lot,
		registry: registryOfLotFolder(required.lot),
	})
	if (checked === undefined || !('input' in checked))
		return { exitCode: 1, output: textOf([LOT_LAND_LINES.damaged.replaceAll('{lot}', () => lot)]) }
	const { state } = lotState(checked.input)
	if (state !== 'working' && state !== 'ready')
		return {
			exitCode: 1,
			output: textOf([
				LOT_LAND_LINES.notLandable.replace('{lot}', () => lot).replace('{state}', state),
			]),
		}
	const identity = readIdentity({ lotFolder: required.lot })
	if (identity === undefined || identity.worktree === null)
		return {
			exitCode: 2,
			output: textOf([LOT_LAND_LINES.noWorktree.replace('{lot}', () => ids[0])]),
		}
	// first of every check and write: a worktree holding a change not committed is refused, nothing moved
	const uncommitted = commitFirstRefusal({ verb: 'land', lot, worktree: identity.worktree })
	if (uncommitted !== undefined) return { exitCode: 1, output: textOf([uncommitted]) }
	// a stale landed fact (it names a commit the lot never made) is set aside: the landing reads git again
	const live = readLiveLanded({ lotFolder: required.lot })
	if (live !== undefined && 'stale' in live) moveStaleLanded({ lotFolder: required.lot })
	// the branch to land on is the one the lot's record names, never what a checkout's settings say now
	const recorded = recordedBaseOf({ lotFolder: required.lot })
	if ('refusal' in recorded)
		return {
			exitCode: 1,
			output: textOf([LOT_LAND_LINES.noBase.replace('{reason}', () => recorded.refusal)]),
		}
	const cut = cutRefusalOf({
		id: ids[0],
		lotFolder: required.lot,
		main: mainCheckoutOf(identity.worktree),
		base: identity.base,
		branch: recorded.branch,
	})
	if (cut !== undefined) return { exitCode: 1, output: textOf([cut]) }
	const landed = landLotHeld({
		lock,
		lot,
		worktree: identity.worktree,
		branch: identity.branch,
		base: recorded.branch,
		lotFolder: required.lot,
		host: params.host ?? createHost(),
		now: params.now ?? new Date(),
		...(checked.keep !== undefined && { keep: checked.keep }),
	})
	return { exitCode: landed.exitCode, output: textOf(landed.lines) }
}

/**
 * Why the lot's cut does not let it land on `branch`: a lot cut from another lot lands only as a stack (33CI CI4),
 * started with --on, its stack.json says on what; never rebased onto the base branch with its parent's commits. Cut
 * from the base is a cut commit that origin's copy of the branch holds, however the brief named it. Without that copy
 * the landing itself refuses.
 */
function cutRefusalOf(params: {
	id: string
	lotFolder: string
	main: string
	base: { ref: string; commit: string }
	branch: string
}): string | undefined {
	const { main, base, branch } = params
	if (readStack({ lotFolder: params.lotFolder }) !== undefined) return undefined
	const upstream = `refs/remotes/origin/${branch}`
	if (readCommitOrNone({ root: main, ref: upstream }) === undefined) return undefined
	if (isAncestorCommit({ root: main, ancestor: base.commit, descendant: upstream }))
		return undefined
	const local = isAncestorCommit({
		root: main,
		ancestor: base.commit,
		descendant: `refs/heads/${branch}`,
	})
	return (local ? LOT_LAND_LINES.localBaseOnly : LOT_LAND_LINES.stacked)
		.replace('{lot}', () => params.id)
		.replace('{from}', () => base.ref)
		.replace('{commit}', () => base.commit.slice(0, 12))
		.replaceAll('{base}', () => branch)
}
