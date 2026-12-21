/**
 * `handover run <folder> --rehearse`: the run on a scratch clone that looks like the person's tree - the
 * repository at HEAD, the current working tree on top, the hooks folder, a copy-on-write copy of
 * `node_modules` - so the hooks run as they will for real. The clone lives in a rehearsal folder under a
 * short scratch root, beside links to the repository's sibling folders its relative `file:` dependencies
 * reach, and the hook runs with a short temporary folder inside it. The guards read the repository; the
 * lots are committed in the clone; the whole rehearsal folder is removed at the end unless kept. In a workspace
 * (the repository's parent holds `.worktrees/`) the clone's `node_modules` comes from the pool when an entry
 * matches its lockfile, goes back to the pool at the end, and the folder goes to the trash, removed in the
 * background.
 *
 * Before any clone, each lot is decided (`planRehearsal`) and its line printed: a lot a green record of its
 * tree answers for is committed in the clone without its hook, the others with it; the decisions go to the
 * hand-over folder's `rehearsal.json`. A contributor's hand-over whose tree has no green contrib record runs
 * `dialecte contrib` in the clone first, on the tree the lots leave. When every lot is answered for (and no contrib
 * run is needed), no clone is made: the guards, a reused merge's tree, then the card. The hook and contrib records
 * the clone makes go to the repository's store.
 */
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { constants } from 'node:os'
import { basename, dirname, isAbsolute, join } from 'node:path'

import { contribKeyOf } from '../contrib/contrib-key.ts'
import { runContrib } from '../contrib/run-contrib.ts'
import { startStep } from '../events/record-step.ts'
import { realPathOf } from '../file-system.ts'
import { CHECK_STORE_VARIABLE, SHORT_SHA_LENGTH } from '../gate-records/gate-records.constants.ts'
import { computeStateTree } from '../gate-records/state-hash.ts'
import { RELEASE_BASE_VARIABLE } from '../gate/selection.constants.ts'
import { readHooksFolder } from '../git-hooks.ts'
import {
	listChangedFiles,
	mainCheckoutOf,
	readCommitOrNone,
	readGit,
	readGitConfig,
} from '../git.ts'
import { textOf } from '../print/print.ts'
import { ownProcessStartTime } from '../process-start-time.ts'
import { formatDuration } from '../progress/format-duration.ts'
import { stopLiveGroups } from '../progress/interrupt-forwarding.ts'
import { FORWARDED_SIGNALS } from '../progress/progress.constants.ts'
import { createStepProgress } from '../progress/step-progress.ts'
import { resolveRulesBase } from '../rules-base.ts'
import { baseBranchReleaseOf } from '../rules/released-changelog.ts'
import { makeScratchFolder, writeScratchMarker } from '../scratch/make-scratch-folder.ts'
import { hookFolderRoot, scratchRoot, systemTemporaryFolder } from '../scratch/scratch-root.ts'
import { POSIX_HOOK_FOLDER_ROOT } from '../scratch/scratch.constants.ts'
import { WORKTREES_FOLDER } from '../workspace.constants.ts'
import { nodeModulesDetailOf, provideNodeModules } from '../worktree/add-worktree.ts'
import { checkNodeModules } from '../worktree/check-node-modules.ts'
import { relinkEscapingLinks } from '../worktree/copy-node-modules.ts'
import { parkNodeModules, readPackageLockText } from '../worktree/node-modules-pool.ts'
import { spawnDetached, trashFolder } from '../worktree/trash.ts'
import { cloneLotTree, copyRepositoryFiles, removeEmptiedFolders } from './clone-lot-tree.ts'
import {
	HOOK_TEMPORARY_FOLDER_PREFIX,
	CONTRIB_KEY_PARTS,
	REHEARSAL_CONTRIB_LINE,
	REHEARSAL_CONTRIB_UNANSWERABLE,
	REHEARSAL_CONTRIB_STEP,
	REHEARSAL_DECISION_LINE,
	REHEARSAL_DECISION_WORDS,
	REHEARSAL_DECISIONS_FILE,
	REHEARSAL_FOLDER_PREFIX,
	REHEARSAL_MARKER_FILE,
	REHEARSAL_TEMPORARY_FOLDER,
	REHEARSAL_REASONS,
	REHEARSAL_REMOVED_LINE,
	REUSED_MERGE_TREE_LINE,
	UNTRACKED_WARNING_LIMIT,
} from './handover.constants.ts'
import { lastMergeTipOf } from './last-merge-tip.ts'
import {
	linkRehearsalSiblings,
	removeRehearsalFolder,
	unlinkRehearsalLinks,
} from './rehearsal-links.ts'
import { planRehearsal } from './rehearsal-plan.ts'
import { runHandoverFolder } from './run-handover-folder.ts'

import type { ReleaseBase } from '../changelog/changelog.types.ts'
import type { StepExplicitPlace, StepHandle } from '../events/record-step.types.ts'
import type { CheckKey } from '../gate-records/gate-records.types.ts'
import type { Clock } from '../progress/clock.types.ts'
import type { StepProgress } from '../progress/step-progress.types.ts'
import type { BackgroundSpawner } from '../worktree/worktree.types.ts'
import type { HandoverGateScope } from './handover-gate-scope.types.ts'
import type {
	HandoverFolder,
	HandoverProbe,
	RehearsalDecision,
	RehearsalPool,
	ResolvedLot,
	ScratchRoots,
	WriteLine,
} from './handover.types.ts'
import type { RehearsalMarker } from './live-handover-run.types.ts'

export async function rehearseHandover(params: {
	/** The lot whose events record the rehearsal (the hand-over folder's), the commit root as its worktree; null: none. */
	stepPlace: StepExplicitPlace | null
	handover: HandoverFolder
	write: WriteLine
	clock: Clock
	colour: boolean
	/** Asks whether the repository's own cli runs hand-overs, for the card's run line. */
	probe: HandoverProbe
	/** The folder the rehearsal folder is made in: the scratch root (`machineScratchRoots`). */
	scratchRoot: string
	keep: boolean
	/** Where the clone and each lot announce themselves; default: start and running lines through `write`. */
	progress?: StepProgress
	/** The progress draws on a terminal. */
	tty?: boolean
	/** The terminal's width: the card wraps to it. */
	columns?: number
	/** The cli running the rehearsal, named by the card's run line when the repository's own cannot run it. */
	cliPath?: string
	/** `--resume-merge`, passed on to the guards. */
	resumeMerge?: boolean
	/** `--full`: every lot is rehearsed, whatever the records say. */
	full?: boolean
	/** Starts the background removals of the trash (the tests stand in for it); default: a detached process. */
	spawner?: BackgroundSpawner
	/** Re-points the clone's `node_modules` links at the end of a rehearsal (the tests stand in for it, to make it throw). */
	relink?: (params: { from: string; to: string; real: boolean }) => void
	/** The package's gate as the run read it once, before its header: an invalid config is refused there. */
	gateScope: HandoverGateScope
}): Promise<number> {
	const { handover, gateScope } = params
	// the step's events and its whole-run marker: a rehearsal answered whole from records is a run too
	const recorder = startStep({
		cwd: params.stepPlace?.worktree ?? realPathOf(handover.lotsFile.repository),
		step: 'rehearsal',
		heavy: true,
		place: params.stepPlace,
	})
	try {
		return await rehearseRecorded({ ...params, gateScope, recorder })
	} finally {
		// a throw ends the run as failed; a normal end was written already (end writes once)
		recorder.end({ exit: 1, reuse: 'none', stateHash: null })
	}
}

/** The rehearsal once its gate scope reads: the plan, then the run with no clone or in one; its end recorded. */
async function rehearseRecorded(
	params: Parameters<typeof rehearseHandover>[0] & {
		gateScope: HandoverGateScope
		recorder: StepHandle
	},
): Promise<number> {
	const { handover, write, gateScope, recorder } = params
	const decisions = decideLots({
		handover,
		full: params.full ?? false,
		...(gateScope.base && { base: gateScope.base.commit }),
	})
	writeFileSync(
		join(handover.folder, REHEARSAL_DECISIONS_FILE),
		`${JSON.stringify({ at: new Date().toISOString(), lots: decisions }, null, 2)}\n`,
	)
	// each lot's tree and decision, on the rehearsal's end as rehearsal.json holds them
	const lots = decisions.map(({ lot, tree, decision }) => ({ lot, tree, decision }))
	const contribRun = decisions.find((decision) => decision.contrib === 'run')
	// a contrib run of the tree the lots leave needs the clone, whatever the lots' records say
	const everyLotReused =
		!contribRun && decisions.every((decision) => decision.decision === 'reused')
	for (const decision of decisions) {
		write(
			textOf([
				REHEARSAL_DECISION_LINE.replace('{number}', String(decision.lot))
					.replace('{count}', String(decisions.length))
					.replace('{decision}', REHEARSAL_DECISION_WORDS[decision.decision])
					.replace('{reason}', decision.reason),
			]),
		)
		// no clone commits the merge: its tree, which the real run requires in the lot, is said here
		if (everyLotReused && handover.lots[decision.lot - 1].merge)
			write(REUSED_MERGE_TREE_LINE.replace('{tree}', decision.tree))
		if (decision.contrib === 'run')
			write(
				REHEARSAL_CONTRIB_LINE.replace('{number}', String(decision.lot))
					.replace('{count}', String(decisions.length))
					.replace('{tree}', decision.tree.slice(0, SHORT_SHA_LENGTH)),
			)
	}
	if (everyLotReused) {
		const exit = await runHandoverFolder({
			handover,
			write,
			clock: params.clock,
			colour: params.colour,
			probe: params.probe,
			progress: params.progress,
			tty: params.tty,
			columns: params.columns,
			cliPath: params.cliPath,
			resumeMerge: params.resumeMerge,
			rehearsal: true,
			skipCommits: true,
			gateScope,
		})
		recorder.end({ exit, reuse: 'whole', stateHash: null, lots })
		return exit
	}
	const progress =
		params.progress ??
		createStepProgress({
			live: { tty: false, writeLine: write, rewriteLines: () => undefined },
			clock: params.clock,
		})
	const repository = handover.lotsFile.repository
	const pool = params.keep ? undefined : poolOf(repository)
	// the hand-over folder's lot owns what the clone takes from the pool and parks back; none outside every store
	const owner = params.stepPlace === null ? undefined : basename(params.stepPlace.lot)
	const folder = makeScratchFolder({ purpose: REHEARSAL_FOLDER_PREFIX, root: params.scratchRoot })
	const clone = join(folder, basename(repository))
	const hookTemporary = makeHookTemporaryFolderOrClean({ rehearsalFolder: folder })
	write(textOf([`rehearsal in ${clone}`]))
	const links: string[] = []
	/** The hook's process group is stopped first (SIGKILL after its grace), then the rehearsal folder goes. */
	function interrupted(signal: NodeJS.Signals): void {
		// this handler owns the exit: the interrupted end is written here, before the process ends (D10)
		recorder.end({ outcome: 'interrupted', parts: [], reuse: 'none', stateHash: null })
		void stopLiveGroups(signal).then(function cleanUp() {
			// the small hook folder first: a removal of the rehearsal folder that throws never leaves it
			rmSync(hookTemporary, { recursive: true, force: true })
			removeRehearsalFolder({ folder, links })
			write(`interrupted (${signal}): the hook stopped, the rehearsal folder removed`)
			process.exit(128 + constants.signals[signal])
		})
	}
	// `on`, not `once`: the child's forwarding sees this listener and leaves the exit to it
	for (const signal of FORWARDED_SIGNALS) process.on(signal, interrupted)
	try {
		const unseen = untrackedOutsideLots(handover)
		if (unseen.length)
			write(
				textOf([
					`warning: untracked file(s) a hook could read in the repository, absent from the rehearsal clone (list them in .gitignore or .git/info/exclude): ${shortList(unseen)}`,
				]),
			)
		const startedAt = params.clock.now()
		const running = progress.start({
			name: 'rehearsal clone',
			...(params.tty && { detail: 'the repository, your working tree, hooks, node_modules' }),
		})
		try {
			prepareClone({
				repository,
				clone,
				branch: handover.lotsFile.branch,
				handoverFolder: handover.folder,
				write,
				pool,
				owner,
			})
			const siblings = linkRehearsalSiblings({
				repository,
				packageFolder: repository,
				folder,
				clone,
			})
			links.push(...siblings.links)
			for (const line of siblings.lines) write(line)
		} catch (error) {
			running.finish('✗ rehearsal clone')
			throw error
		}
		running.finish(`✓ rehearsal clone  ${formatDuration(params.clock.now() - startedAt)}`)
		// what released changelog sections are judged against: the repository's base branch, never the clone's (its
		// origin/HEAD names the lot branch); handed to contrib in the clone and to the hooks of the clone's commits
		const releaseBase = baseBranchReleaseOf({ root: repository }) ?? null
		const contribUnanswerable = contribRun
			? await runContribInClone({
					repository,
					clone,
					branch: handover.lotsFile.branch,
					head: readGit({
						root: repository,
						args: ['rev-parse', `${handover.lotsFile.head}^{commit}`],
					}).trim(),
					tree: contribRun.tree,
					rulesBase: lastMergeTipOf(handover.lots) ?? gateScope.base?.commit ?? null,
					changeBase: rehearsalChangeBaseOf({
						repository,
						lots: handover.lots,
						head: handover.lotsFile.head,
					}),
					releaseBase,
					write,
					progress,
					clock: params.clock,
				})
			: undefined
		const lotTree = cloneLotTree({ repository, clone, lots: handover.lots })
		const exit = await runHandoverFolder({
			handover,
			commitRoot: clone,
			write,
			clock: params.clock,
			colour: params.colour,
			probe: params.probe,
			progress,
			tty: params.tty,
			columns: params.columns,
			cliPath: params.cliPath,
			resumeMerge: params.resumeMerge,
			hookEnvironment: {
				TMPDIR: hookTemporary,
				...(releaseBase && { [RELEASE_BASE_VARIABLE]: releaseBase.commit }),
				[CHECK_STORE_VARIABLE]: readGit({
					root: repository,
					args: ['rev-parse', '--path-format=absolute', '--git-common-dir'],
				}).trim(),
			},
			withoutHook: new Set(
				decisions
					.filter((decision) => decision.decision === 'reused')
					.map((decision) => decision.lot),
			),
			storeRoot: repository,
			lotTree,
			beforeCard: lotTree.restoreLots,
			contribUnanswerable,
			gateScope,
		})
		// after the hook record the clone's run left (D12)
		recorder.end({ exit, reuse: 'none', stateHash: null, lots })
		return exit
	} finally {
		for (const signal of FORWARDED_SIGNALS) process.off(signal, interrupted)
		// the hook's sockets and small files: never kept, wherever the rehearsal folder goes
		rmSync(hookTemporary, { recursive: true, force: true })
		if (params.keep) write(textOf([`kept the rehearsal folder: ${folder}`]))
		else if (pool)
			for (const line of trashRehearsalFolder({
				folder,
				clone,
				links,
				pool,
				owner,
				spawner: params.spawner ?? spawnDetached,
				relink: params.relink,
			}))
				write(line)
		else {
			removeRehearsalFolder({ folder, links })
			write(REHEARSAL_REMOVED_LINE)
		}
	}
}

/**
 * The pool and the trash of the repository's workspace: its main checkout's parent holds `.worktrees/`;
 * undefined elsewhere (a repository on its own is rehearsed as before, nothing written beside it).
 */
function poolOf(repository: string): RehearsalPool | undefined {
	const main = mainCheckoutOf(repository)
	const worktreesFolder = join(dirname(main), WORKTREES_FOLDER)
	return existsSync(worktreesFolder) ? { main, worktreesFolder } : undefined
}

/**
 * The end of a rehearsal in a workspace: the clone's `node_modules` parked in the pool, the rehearsal folder
 * renamed into the trash and removed in the background; removed here when the trash is on another file system.
 * The lines to print.
 */
function trashRehearsalFolder(params: {
	folder: string
	clone: string
	links: readonly string[]
	pool: RehearsalPool
	/** The lot the rehearsal runs for, when known: the pool entry's owner. */
	owner: string | undefined
	spawner: BackgroundSpawner
	relink?: (params: { from: string; to: string; real: boolean }) => void
}): string[] {
	const { pool } = params
	const now = new Date()
	const lines: string[] = []
	const nodeModules = join(params.clone, 'node_modules')
	// a park that fails never replaces the rehearsal's result: one line, and the folder goes all the same
	try {
		// read and re-pointed while the sibling links beside the clone still resolve its `file:` dependencies
		// the lock text read with the check: the pool entry is stamped with the key of what the check read
		const checkedLockText = readPackageLockText({ worktree: params.clone })
		const check = existsSync(nodeModules) ? checkNodeModules({ worktree: params.clone }) : undefined
		if (check)
			(params.relink ?? relinkEscapingLinks)({ from: nodeModules, to: nodeModules, real: true })
		unlinkRehearsalLinks(params.links)
		if (check) {
			const parked = parkNodeModules({
				worktree: params.clone,
				repository: pool.main,
				worktreesFolder: pool.worktreesFolder,
				now,
				spawner: params.spawner,
				// the caches go with the rehearsal folder
				discardInto: params.folder,
				check,
				checkedLockText,
				owner: params.owner,
			})
			lines.push(
				textOf([
					typeof parked === 'string'
						? `node_modules not parked: ${parked}`
						: `node_modules parked in ${parked.entry}${parked.note === undefined ? '' : `; ${parked.note}`}`,
				]),
			)
		}
	} catch (error) {
		lines.push(textOf([`node_modules not parked: ${(error as Error).message}`]))
	}
	try {
		const { trashed } = trashFolder({
			folder: params.folder,
			worktreesFolder: pool.worktreesFolder,
			now,
			spawner: params.spawner,
		})
		lines.push(textOf([`sent the rehearsal folder to the trash: ${trashed}`]))
	} catch {
		// another file system (a rename cannot cross it): removed here, as without a trash
		// the links still there when the park failed before unlinking them
		removeRehearsalFolder({ folder: params.folder, links: params.links })
		lines.push(REHEARSAL_REMOVED_LINE)
	}
	return lines
}

/**
 * Each lot's decision; when the plan cannot be made (git cannot build a lot's tree), every lot is rehearsed
 * and the guards say what is wrong.
 */
function decideLots(params: {
	handover: HandoverFolder
	full: boolean
	/** The hand-over base, resolved once by the run (absent without a scoped step). */
	base?: string
}): RehearsalDecision[] {
	try {
		return planRehearsal(params)
	} catch (error) {
		const reason = REHEARSAL_REASONS.noPlan.replace(
			'{error}',
			(error instanceof Error ? error.message : String(error)).split('\n')[0],
		)
		return params.handover.lots.map((_lot, index) => ({
			lot: index + 1,
			tree: '',
			decision: 'rehearsed',
			reason,
		}))
	}
}

/**
 * The rehearsal hook's temporary folder (`TMPDIR`), made now: with a `root` (the resolved hook folder root, short by
 * contract so a tool's socket under it stays within the system's limit) a folder of its own under it; with a null
 * `root` (Windows) the rehearsal folder's `.tmp`. The caller removes it with the rehearsal.
 */
export function makeHookTemporaryFolder(params: {
	root: string | null
	rehearsalFolder: string
}): string {
	if (params.root !== null) {
		mkdirSync(params.root, { recursive: true })
		const folder = mkdtempSync(join(params.root, HOOK_TEMPORARY_FOLDER_PREFIX))
		// its process and start: prune and health tell a leaked hook folder from a running one
		writeScratchMarker(folder)
		return folder
	}
	const folder = join(params.rehearsalFolder, REHEARSAL_TEMPORARY_FOLDER)
	mkdirSync(folder, { recursive: true })
	return folder
}

/** The hook's temporary folder of a rehearsal; when it cannot be made, the rehearsal folder just made goes first. */
function makeHookTemporaryFolderOrClean(params: { rehearsalFolder: string }): string {
	try {
		return makeHookTemporaryFolder({
			root: hookFolderRoot({ platform: process.platform, env: process.env }),
			rehearsalFolder: params.rehearsalFolder,
		})
	} catch (error) {
		rmSync(params.rehearsalFolder, { recursive: true, force: true })
		throw error
	}
}

/**
 * Where `worktree prune` looks on this machine: the cli's scratch root (read from `cwd`, the process's by default;
 * `DIALECTE_SCRATCH` verbatim when set), where scratch folders are made, and the short POSIX root `/tmp` (the default
 * hook folder root, and where cli versions before the scratch root made rehearsals; on Windows the system temporary
 * folder). Together they always hold the hook folder root the rehearsal resolves.
 */
export function machineScratchRoots(params: { cwd?: string } = {}): ScratchRoots {
	const root = scratchRoot({ cwd: params.cwd })
	return {
		scratchRoot: root,
		formerScratchRoot:
			process.platform === 'win32' ? systemTemporaryFolder() : POSIX_HOOK_FOLDER_ROOT,
		scratchFolderRoot: root,
	}
}

/**
 * Untracked files outside .gitignore and .git/info/exclude that no lot commits: a hook may read them. A
 * folder untracked as a whole holding several files is one entry (`scratch/`); one holding a single file
 * is that file.
 */
function untrackedOutsideLots(handover: HandoverFolder): string[] {
	const root = handover.lotsFile.repository
	const committed = handover.lots.flatMap((lot) => [...lot.files, ...lot.deletedFiles])
	const files = readGit({ root, args: ['ls-files', '--others', '--exclude-standard'] })
		.split('\n')
		.filter((file) => file && !committed.includes(file))
	return readGit({ root, args: ['ls-files', '--others', '--exclude-standard', '--directory'] })
		.split('\n')
		.flatMap(function entriesOf(entry) {
			if (!entry.endsWith('/')) return files.includes(entry) ? [entry] : []
			const inside = files.filter((file) => file.startsWith(entry))
			return inside.length > 1 ? [entry] : inside
		})
}

/** The first entries, then how many more: a warning stays one short line. */
function shortList(entries: readonly string[]): string {
	const shown = entries.slice(0, UNTRACKED_WARNING_LIMIT).join(', ')
	const more = entries.length - UNTRACKED_WARNING_LIMIT
	return more > 0 ? `${shown} and ${more} more` : shown
}

/**
 * The scratch clone at the repository's HEAD on `branch`, its marker naming this run (`RehearsalMarker`: a hook in
 * the clone reads it as a live hand-over run of `handoverFolder` while this process runs), git's identity, the
 * working tree on top, the hooks folder and `node_modules`.
 */
function prepareClone(params: {
	repository: string
	clone: string
	branch: string
	/** The hand-over folder the rehearsal runs for: the marker holds its real path. */
	handoverFolder: string
	write: WriteLine
	/** Where the clone's `node_modules` is taken from first; none: a copy, as before. */
	pool: RehearsalPool | undefined
	/** The lot the rehearsal runs for, when known: the pool gives its own entry first. */
	owner: string | undefined
}): void {
	const { repository, clone, write } = params
	const head = readGit({ root: repository, args: ['rev-parse', 'HEAD'] }).trim()
	readGit({
		root: dirname(clone),
		args: ['clone', '-q', '--shared', '--no-checkout', repository, clone],
	})
	readGit({ root: clone, args: ['checkout', '-q', '-B', params.branch, head] })
	const startTime = ownProcessStartTime()
	const marker: RehearsalMarker = {
		pid: process.pid,
		startedAt: new Date().toISOString(),
		handover: realPathOf(params.handoverFolder),
		// no start time read: no `startTime`, and the marker reads as no live run
		...(startTime !== undefined && { startTime }),
	}
	writeFileSync(join(clone, '.git', REHEARSAL_MARKER_FILE), `${JSON.stringify(marker)}\n`)
	for (const key of ['user.name', 'user.email', 'commit.gpgsign']) {
		const value = readGitConfig({ root: repository, key })
		if (value !== undefined) readGit({ root: clone, args: ['config', key, value] })
	}

	const changed = copyWorkingTree({ repository, clone })
	write(`  working tree: ${changed} changed file(s) on top of ${head.slice(0, 12)}`)

	const hooks = readHooksFolder(repository)
	if (hooks.configured && isAbsolute(hooks.configured))
		readGit({ root: clone, args: ['config', 'core.hooksPath', hooks.configured] })
	else if (hooks.configured) {
		if (existsSync(hooks.folder))
			cpSync(hooks.folder, join(clone, hooks.configured), { recursive: true })
		readGit({ root: clone, args: ['config', 'core.hooksPath', hooks.configured] })
	} else if (existsSync(hooks.folder))
		cpSync(hooks.folder, join(clone, '.git', 'hooks'), { recursive: true })
	write(textOf([`  hooks: ${hooks.configured ?? 'git hooks folder'} copied`]))

	const provided = provideNodeModules({
		checkout: clone,
		repository: params.pool?.main ?? repository,
		worktreesFolder: params.pool?.worktreesFolder,
		from: join(repository, 'node_modules'),
		// the rehearsal folder goes at the end: what a failed npm ci left goes with it
		discardInto: dirname(clone),
		owner: params.owner,
	})
	if (provided) {
		const detail = nodeModulesDetailOf(provided)
		const relinked = 'relinked' in provided ? provided.relinked.length : 0
		write(
			textOf([
				`  node_modules: ${provided.method}${detail && ` ${detail}`}${relinked ? `, ${relinked} link(s) re-pointed` : ''}`,
			]),
		)
	}
	spawnSync('git', ['update-index', '-q', '--refresh'], { cwd: clone })
}

/**
 * The repository's working tree on top of the clone at HEAD: each changed, untracked or deleted file as it is in the
 * repository. How many files were changed.
 */
function copyWorkingTree(params: { repository: string; clone: string }): number {
	const { repository, clone } = params
	const changed = listChangedFiles({ root: repository, withDeleted: true })
	copyRepositoryFiles({ repository, clone, files: changed })
	return changed.length
}

/**
 * `dialecte contrib` in the clone, before any lot is committed there: at the lots file's HEAD (the HEAD the real
 * run's `contrib` guard keys the record with), on the tree the lots leave checked out over the working tree. Its
 * record goes to the repository's store, marked as a rehearsal's, so the card reads it and the real run's guard
 * accepts it. When the key the clone would record is not the one the guard asks for - the lots change the contrib
 * steps (a merge bringing another `dialecte.contrib`), the install or the linked dependencies, or the clone does not
 * hold the tree - no record of this hand-over can answer the real run: contrib is not run, and why is answered (and
 * printed). Afterwards the clone is put back as it was: at its branch, the repository's working tree on top, the
 * files the run left removed.
 */
async function runContribInClone(params: {
	repository: string
	clone: string
	branch: string
	/** The lots file's HEAD, as a full commit. */
	head: string
	tree: string
	/**
	 * The commit contrib's rules row judges against: the tip the last merge lot merges, else the hand-over base the
	 * repository resolves at the lots file's HEAD (`resolveHandoverGateScope`); `null`: no base (no scoped step), never
	 * the clone's own base branch (its `origin/HEAD` names the lot branch).
	 */
	rulesBase: string | null
	/**
	 * The commit contrib's type-bench step measures the change from (`rehearsalChangeBaseOf`); `null`: none, that row is
	 * not run, never measured against the clone's own order.
	 */
	changeBase: string | null
	/** What the changelog row judges released sections against: the repository's base branch; `null`: none. */
	releaseBase: ReleaseBase | null
	write: WriteLine
	progress: StepProgress
	clock: Clock
}): Promise<string | undefined> {
	const { repository, clone, head, tree, write } = params
	const releaseCommit = params.releaseBase?.commit ?? null
	const startedAt = params.clock.now()
	const running = params.progress.start({
		name: REHEARSAL_CONTRIB_STEP,
		detail: `dialecte contrib on tree ${tree.slice(0, SHORT_SHA_LENGTH)}`,
	})
	const untrackedBefore = listUntracked(clone)
	const moved = readGit({ root: clone, args: ['rev-parse', 'HEAD'] }).trim() !== head
	try {
		if (moved) readGit({ root: clone, args: ['checkout', '-q', '-f', '--detach', head] })
		readGit({ root: clone, args: ['read-tree', '-u', '--reset', tree] })
		const differing = differingKeyParts({
			expected: contribKeyOf({ root: repository, tree, head, releaseBase: releaseCommit }),
			actual: contribKeyOf({
				root: clone,
				tree: computeStateTree(clone),
				head,
				releaseBase: releaseCommit,
			}),
		})
		if (differing.length) {
			const reason = REHEARSAL_CONTRIB_UNANSWERABLE.replace('{parts}', differing.join(', '))
			running.finish(`! ${REHEARSAL_CONTRIB_STEP}  ${reason}`)
			return reason
		}
		const result = await runContrib({
			cwd: clone,
			argv: [],
			storeRoot: repository,
			rulesBase: params.rulesBase,
			changeBase: params.changeBase,
			releaseBase: params.releaseBase,
		})
		running.finish(
			`${result.exitCode === 0 ? '✓' : '✗'} ${REHEARSAL_CONTRIB_STEP}  ${formatDuration(params.clock.now() - startedAt)}`,
		)
		for (const line of result.output.split('\n')) write(`  ${line}`)
		return undefined
	} finally {
		if (moved) readGit({ root: clone, args: ['checkout', '-q', '-f', params.branch] })
		readGit({ root: clone, args: ['read-tree', '-u', '--reset', 'HEAD'] })
		for (const file of listUntracked(clone).filter((path) => !untrackedBefore.includes(path))) {
			rmSync(join(clone, file), { force: true })
			removeEmptiedFolders({ clone, folder: dirname(join(clone, file)) })
		}
		copyWorkingTree({ repository, clone })
	}
}

/**
 * The base a rehearsal hands contrib's type-bench step: the tip its last merge lot merges, else the order of the
 * repository at the lots file's HEAD (`resolveRulesBase` in the main checkout: the lot's fork from the base branch),
 * kept when it is a commit; `null`: none. Never the clone's order: its `origin/HEAD` names the lot branch.
 */
function rehearsalChangeBaseOf(params: {
	repository: string
	lots: readonly ResolvedLot[]
	head: string
}): string | null {
	const candidate =
		lastMergeTipOf(params.lots) ?? resolveRulesBase({ root: params.repository, head: params.head })
	if (candidate === undefined) return null
	return readCommitOrNone({ root: params.repository, ref: candidate }) ?? null
}

/** The parts of a contrib key that differ, by what a person would change: the contrib steps, the install... */
function differingKeyParts(params: { expected: CheckKey; actual: CheckKey }): string[] {
	const { expected, actual } = params
	return CONTRIB_KEY_PARTS.filter((part) => expected[part.field] !== actual[part.field]).map(
		(part) => part.name,
	)
}

/** The untracked files of the clone git does not ignore. */
function listUntracked(clone: string): string[] {
	return readGit({ root: clone, args: ['ls-files', '--others', '--exclude-standard'] })
		.split('\n')
		.filter(Boolean)
}
