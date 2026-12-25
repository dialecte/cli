/**
 * `dialecte lot close <hand-over name|lot id|index>... [--json]`: see `closeHandovers`; `lot close --feature <name>`:
 * see `runLotCloseFeature`.
 */
import { basename, dirname, join } from 'node:path'

import { readOutsideWorktrees } from '../lib/cleanup/outside-worktrees.ts'
import { SWEEP_TIME_BOX_MS } from '../lib/cleanup/sweep-settled.constants.ts'
import { sweepLinesOf, sweepOf, withSweepOutput } from '../lib/cleanup/sweep-settled.ts'
import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { resultOf } from '../lib/command-result.ts'
import { hasFlag, positionalArguments } from '../lib/config.ts'
import { mainCheckoutOf } from '../lib/git.ts'
import { closeHandovers } from '../lib/handover/close-handovers.ts'
import { closeTargetsOf, settleCloseTargets } from '../lib/handover/close-targets.ts'
import {
	LOT_CLOSE_ALREADY_CLOSED,
	LOT_CLOSE_ALSO,
	LOT_CLOSE_LANDED_INDENT,
} from '../lib/handover/handover.constants.ts'
import { machineScratchRoots } from '../lib/handover/rehearse-handover.ts'
import { createHost } from '../lib/host/select-host.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { jsonOf, printLines } from '../lib/print/print.ts'
import { locateStore } from '../lib/store/store-folder.ts'
import { WORKTREES_FOLDER } from '../lib/workspace.constants.ts'
import { listWorktrees } from '../lib/worktree/add-worktree.ts'
import { syncBaseBranch } from '../lib/worktree/base-sync.ts'
import { listProcessFolders } from '../lib/worktree/process-folders.ts'
import { isParked, spawnDetached } from '../lib/worktree/trash.ts'
import { TRASH_FOLDER } from '../lib/worktree/worktree.constants.ts'
import { FEATURE_FLAG } from './lot-close-feature.constants.ts'
import { runLotCloseFeature } from './lot-close-feature.ts'

import type { OutsideRead, SweepParams, SweepResult } from '../lib/cleanup/sweep-settled.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { CloseResult, CloseTarget } from '../lib/handover/handover.types.ts'
import type { HostAdapter } from '../lib/host/host.types.ts'
import type { BackgroundSpawner, ProcessFolder } from '../lib/worktree/worktree.types.ts'

export function runLotClose(params: {
	cwd: string
	argv: string[]
	now?: Date
	/** Starts the background removals (the tests stand in for it); default: a detached process. */
	spawner?: BackgroundSpawner
	/** Lists the processes and their working folders (the tests stand in for it); a throw is "not known". */
	listProcesses?: () => ProcessFolder[] | string
	/**
	 * Where rehearsal clones are made, and were made by earlier cli versions: a link there may reach a worktree.
	 * Default: this machine's (`machineScratchRoots`).
	 */
	scratchRoots?: readonly string[]
	/** Called once every target is decided, before anything is written or moved (the tests change files there). */
	afterDecisions?: () => void
	/** Where lots land through change requests; default: the repository's host, asked for each lot the close reaches. */
	host?: HostAdapter
	/** Reads a pid's start time (a rehearsal marker's owner, `--feature` only); default `processStartTime`. */
	readStartTime?: (pid: number) => string | undefined
}): CommandResult {
	// a feature's close is its own run: the feature's lots, never named ones
	if (params.argv.some((word) => word === FEATURE_FLAG || word.startsWith(`${FEATURE_FLAG}=`)))
		return runLotCloseFeature(params)
	const names = positionalArguments({ argv: params.argv, valueOptions: [] })
	if (names.length === 0) return { exitCode: 2, output: renderLotUsage() }
	let main: string
	try {
		main = mainCheckoutOf(params.cwd)
	} catch {
		return resultOf({ exitCode: 2, lines: [`lot close: ${params.cwd} is in no git repository`] })
	}
	// the base branch is the host's first (a queue merges there): the landed reading and the main checkout follow it
	const synced = syncBaseBranch({ root: main })
	// what each argument names, then the landing of every lot the arguments reach, read once with the host before any
	// decision: a merged lot is committed; a worktree in the trash or the pool is on its way out, never a target again
	const now = params.now ?? new Date()
	const worktrees = listWorktrees(main).filter(
		(worktree) => !isParked({ path: worktree.path, main }),
	)
	const targets = closeTargetsOf({ main, names, worktrees })
	const host = params.host ?? createHost()
	const spawner = params.spawner ?? spawnDetached
	const scratchRoots = params.scratchRoots ?? Object.values(machineScratchRoots())
	const settled = settleCloseTargets({
		main,
		targets,
		host,
		now,
	})
	const closed = closeHandovers({
		cwd: main,
		runFrom: params.cwd,
		settled,
		now,
		spawner,
		listProcesses: params.listProcesses,
		scratchRoots,
		afterDecisions: params.afterDecisions,
	})
	// each outcome with the lines of the lots it reached that landed
	const results = closed.map(function withLanded(result, index): CloseResult {
		const { landed } = settled[index]
		return landed.length === 0
			? result
			: { ...result, outcome: { ...result.outcome, landed: landed.join('; ') } }
	})
	const outcomes = results.map((result) => result.outcome)
	// an argument naming nothing is a usage error; the others still closed
	const exitCode = targets.some((target) => target.kind === 'unknown')
		? 2
		: outcomes.every((outcome) => 'closed' in outcome)
			? 0
			: 1
	// the other settled lots, once the named ones are done; a usage error sweeps nothing
	const sweep =
		exitCode === 2
			? undefined
			: sweepAfterClose({
					main,
					targets,
					now,
					host,
					runFrom: params.cwd,
					spawner,
					listProcesses: params.listProcesses ?? listProcessFolders,
					scratchRoots,
				})
	// a usage error counts nothing, as it sweeps nothing
	const outside: OutsideRead =
		exitCode === 2 ? { worktrees: [] } : readOutsideWorktrees({ repository: main, scratchRoots })
	if (hasFlag(params.argv, 'json')) return jsonCloseOf({ exitCode, outcomes, sweep, outside })
	// each line names what moved and where node_modules went; a landed lot's line under it, indented, then the
	// commits only its branch's reflog holds now
	const lines = results.flatMap(function closeLines(result) {
		const { outcome } = result
		const dropped = 'closed' in outcome ? outcome.dropped : undefined
		return [
			closeLineOf({ result }),
			...[outcome.landed, dropped].flatMap((line) =>
				line === undefined ? [] : [`${LOT_CLOSE_LANDED_INDENT}${line}`],
			),
		]
	})
	const trash = join(dirname(main), WORKTREES_FOLDER, TRASH_FOLDER)
	if (outcomes.some((outcome) => 'closed' in outcome && !outcome.already))
		lines.push(
			`the closed worktrees wait in ${trash}, removed in the background; their branches are kept`,
			`the deletion is git's own git worktree remove, without --force: git may refuse a worktree written into since the check, and a refused one stays registered in ${trash} for you to look at`,
		)
	const result = resultOf({ exitCode, lines: [...synced, ...lines] })
	return withSweepOutput({ result, sweep, outside, json: false })
}

/** The sweep of the store's settled lots but those the close named; none without a lot store. */
function sweepAfterClose(
	params: Pick<
		SweepParams,
		'now' | 'host' | 'runFrom' | 'spawner' | 'listProcesses' | 'scratchRoots'
	> & { main: string; targets: readonly CloseTarget[] },
): SweepResult | undefined {
	const { main, targets, ...seams } = params
	const store = locateStore({ from: main })?.store
	if (store === undefined) return undefined
	return sweepOf({
		...seams,
		store,
		repository: main,
		named: targets.flatMap(function namedLot(target) {
			return target.kind === 'unknown' || target.lotFolder === undefined
				? []
				: [basename(target.lotFolder)]
		}),
		deadline: Date.now() + SWEEP_TIME_BOX_MS,
	})
}

/** The `--json` answer: the array of the named targets alone, the sweep and the outside count on standard error. */
function jsonCloseOf(params: {
	exitCode: number
	outcomes: CloseResult['outcome'][]
	sweep: SweepResult | undefined
	outside: OutsideRead
}): CommandResult {
	const { exitCode, outcomes } = params
	const lines = sweepLinesOf(params)
	if (lines.length > 0) printLines({ stream: 'stderr', lines })
	return { exitCode, output: jsonOf(outcomes, 2) }
}

/** The line of one outcome: what moved and where node_modules went, or why it was kept. */
function closeLineOf(params: { result: CloseResult }): string {
	const { outcome, moved, nodeModules } = params.result
	if (!('closed' in outcome)) return `kept    ${outcome.handover}  (${outcome.kept})`
	if (outcome.already)
		return fillMessage({
			template: LOT_CLOSE_ALREADY_CLOSED,
			values: {
				handover: outcome.handover,
				also:
					outcome.also === undefined
						? ''
						: fillMessage({ template: LOT_CLOSE_ALSO, values: { also: outcome.also } }),
			},
		})
	return `closed  ${outcome.handover}: ${moved.join(', ')}${nodeModules ? `; node_modules ${nodeModules}` : ''}`
}
