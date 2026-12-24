/**
 * Commits the lots not committed yet, one after the other: each lot announced before its work (`▶ lot
 * n/N` with its files and subject, or on a terminal a spinner naming it), the commit's hook output read
 * as steps (npm's script headers) while it runs: off a terminal a `▶ <step>` line per step and each
 * warning or error line behind a prefix, on a terminal the current step with its elapsed time and those
 * lines under the spinner; every byte goes to the hook's full log as it comes. Once the hook ended, one
 * summary line of its steps with their counts, then its warning lines (passed) or its error lines and the
 * failing step's last lines (failed), then the full log's path; then the commit's sha and stat. A
 * repository with no commit hook prints none of it. A hook that ended (passed or failed, not stalled) is
 * recorded as a gate record of the tree it ran on (`dialecte-gate-hook.json`, and the repository's store of
 * records by tree), which the card reads; when the hook runs `gate --hook` with a scoped step, keyed with the base the
 * hook printed it used (none printed: no key, never stored). A rehearsal may commit a lot without its hook
 * (`--no-verify`, in its scratch clone only) when a green record of the lot's tree answers for it. A lot
 * whose commit fails is unstaged again (a merge lot's merge aborted), so the same command resumes at it
 * once the cause is fixed. A merge lot merges its recorded tip with its resolutions, checked against what
 * was reviewed and rehearsed. Before any commit that stages a change of the lock, `node_modules` are
 * brought to it; then, for every lot, the install guard checks them against the lock the commit holds (the
 * index's) and refuses the lot when they differ, that lock cannot be read or the check cannot be made, its result
 * recorded in the hand-over folder's `install.json` (its refusal's exit code, 2, given to `onInstallRefusal`, as for a staged lock the sync cannot read or parse). A commit whose hook prints nothing and gains no CPU for the stall time is stopped: its
 * process tree is printed, then killed, and the lot is not committed.
 */
import { appendFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { computeCommitKey, foldHookBase, hashHookCommand } from '../gate-records/check-key.ts'
import {
	HOOK_REUSED_NOTE,
	HOOK_REUSED_NOTE_NO_MODE,
} from '../gate-records/gate-records.constants.ts'
import {
	draftHookRecord,
	gateRecordPathsOf,
	writeGateRecord,
} from '../gate-records/gate-records.ts'
import {
	notOnRecordLine,
	resolveGateStore,
	withGateSequence,
} from '../gate-records/gate-sequence.ts'
import { recordCommandOf } from '../gate-records/record-mode-commands.ts'
import { HANDOVER_BASE_VARIABLES } from '../gate/gate-base.constants.ts'
import { FLAKY_NOTE } from '../gate/gate-config.constants.ts'
import { hasCommitHook } from '../git-hooks.ts'
import { subjectOf } from '../git-subject.ts'
import { readGit } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { textOf } from '../print/print.ts'
import { formatDuration } from '../progress/format-duration.ts'
import { HEARTBEAT_INTERVAL_MILLISECONDS } from '../progress/progress.constants.ts'
import { stallReason } from '../progress/stall-reason.ts'
import { createStepProgress } from '../progress/step-progress.ts'
import { streamCommand } from '../progress/stream-command.ts'
import { makeScratchFolder } from '../scratch/make-scratch-folder.ts'
import {
	HOOK_HEARTBEAT_LABEL,
	HOOK_LOG_FOLDER_PREFIX,
	HOOK_OUTPUT_PREFIX,
	STILL_STAGED_INDEX_LOCK,
} from './handover.constants.ts'
import { createHookLiveView } from './hook-live-view.ts'
import {
	hookLandingLine,
	hookOutcomeLines,
	hookSummarySteps,
	readHookBase,
	readHookSteps,
} from './hook-output.ts'
import { INSTALL_REFUSAL_EXIT_CODE } from './install-guard.constants.ts'
import { guardInstall } from './install-guard.ts'
import { lotCommitMessageOf } from './lot-commit-message.ts'
import { removeMergeMarker, runMergeLot, undoMerge } from './merge-lot.ts'
import { syncNodeModules } from './sync-node-modules.ts'
import { unstageLot } from './unstage-lot.ts'

import type {
	CheckKey,
	DraftedGateRecord,
	GateRecord,
	RecordedStep,
	StepOrigin,
} from '../gate-records/gate-records.types.ts'
import type { HandoverBase } from '../gate/gate-base.types.ts'
import type { Clock } from '../progress/clock.types.ts'
import type { StepProgress } from '../progress/step-progress.types.ts'
import type { CloneLotTree } from './clone-lot-tree.types.ts'
import type { Installer, ResolvedLot, WriteLine } from './handover.types.ts'
import type { HookSummaryStep } from './hook-output.types.ts'

/** The commit of every lot committed, the first lot first; undefined when a commit failed (its lines written). */
export async function commitLots(params: {
	/** Where to commit: the repository, or a rehearsal clone of it. */
	root: string
	lots: readonly ResolvedLot[]
	/** The commits of the lots committed before this run. */
	commits: readonly string[]
	write: WriteLine
	clock: Clock
	/** Each commit runs in a process group of its own, its pid given here (a rehearsal stops it on an interrupt). */
	onProcessGroup?: (pid: number) => void
	/** Added to the environment the commit and its hook run in (a rehearsal's short `TMPDIR`). */
	hookEnvironment?: Record<string, string>
	/** Where each lot announces itself; default: start and running lines through `write`. */
	progress?: StepProgress
	/** The progress draws on a terminal: the hook's lines show live under the spinner. */
	tty?: boolean
	/** Brings `node_modules` to a staged lock that changed; default: `npm install`. */
	install?: Installer
	/** Where the install guard records its result (`install.json` in the hand-over folder); absent: no file. */
	installRecord?: string
	/** The repository's worktree the install guard's refusal names (a rehearsal's `root` is a clone); default `root`. */
	worktree?: string
	/** Wall-clock time of the install record's `at`; default `new Date()`. */
	now?: () => Date
	/** Called when the install guard refused a lot (the run then returns undefined): the run's exit code for it. */
	onInstallRefusal?: (refusal: { exitCode: number }) => void
	/** The lots (numbered from 1) committed without their hook: a rehearsal's lots a green record answers. */
	withoutHook?: ReadonlySet<number>
	/** The repository whose store holds the hook records, when `root` is a rehearsal clone of it. */
	storeRoot?: string
	/** A rehearsal clone's working tree around each lot (the real run passes none: its working tree never changes). */
	lotTree?: CloneLotTree
	/**
	 * The hook runs `gate --hook` with a scoped step (`foldsHookBase`): a hook record's command hash folds the base the
	 * hook printed, and a hook that printed none is recorded without a key.
	 */
	scoped?: boolean
	/** The hand-over base and folder each commit's hook gets (`DIALECTE_HANDOVER_BASE`, `DIALECTE_HANDOVER_FOLDER`). */
	handoverBase?: HandoverBase
}): Promise<string[] | undefined> {
	const { root, lots, write, clock } = params
	const tty = params.tty ?? false
	const scoped = params.scoped ?? false
	const hookEnvironment = params.handoverBase
		? {
				...params.hookEnvironment,
				[HANDOVER_BASE_VARIABLES.base]: params.handoverBase.commit,
				[HANDOVER_BASE_VARIABLES.folder]: params.handoverBase.folder,
			}
		: params.hookEnvironment
	const progress =
		params.progress ??
		createStepProgress({
			live: { tty: false, writeLine: write, rewriteLines: () => undefined },
			clock,
		})
	const commits = [...params.commits]
	for (const [index, lot] of lots.entries()) {
		if (index < commits.length) continue
		const number = index + 1
		const paths = [...lot.files, ...lot.deletedFiles].sort()
		const subject = subjectOf(lotCommitMessageOf(lot.message))
		// off a terminal the hook's lines, streamed under the start line, say what runs
		const running = progress.start({
			name: lot.merge
				? `lot ${number}/${lots.length}  merge ${lot.merge.branch} at ${lot.merge.tip.slice(0, 12)}  ${subject}`
				: `lot ${number}/${lots.length}  ${paths.length} file(s)  ${subject}`,
			...(tty && { detail: 'git commit and its hook' }),
			hintWhenSilent: true,
		})
		const startedAt = clock.now()
		/** Puts the repository back as before the lot: the merge aborted, or the lot's files unstaged. */
		function undo(): string {
			if (lot.merge) return textOf([undoMerge({ root, number })])
			const unstaged = unstageLot({ root, paths, clock })
			return textOf([
				unstaged.unstaged
					? `    its files are unstaged again, nothing else changed; fix the cause, then run the same command: it resumes at lot ${number}`
					: stillStaged({ unstaged, lot: number }),
			])
		}
		params.lotTree?.prepareLot({ number })
		if (lot.merge) {
			const prepared = runMergeLot({ root, merge: lot.merge })
			if ('refusal' in prepared) {
				running.finish(textOf([`✗ lot ${number} not committed: ${prepared.refusal}`]))
				for (const line of prepared.lines ?? []) write(`    ${line}`)
				write(undo())
				return undefined
			}
		} else
			try {
				readGit({ root, args: ['add', '--', ...paths] })
			} catch (error) {
				const unstaged = unstageLot({ root, paths, clock })
				const reason = (error instanceof Error ? error.message : String(error)).split('\n')[0]
				running.finish(textOf([`✗ lot ${number} not committed: git add failed: ${reason}`]))
				write(
					textOf([
						unstaged.unstaged
							? `    nothing of it stays staged; fix the cause, then run the same command: it resumes at lot ${number}`
							: stillStaged({ unstaged, lot: number }),
					]),
				)
				return undefined
			}
		const synced = await syncNodeModules({ root, clock, install: params.install })
		if ('refusal' in synced) {
			running.finish(textOf([`✗ lot ${number} not committed: ${synced.refusal}`]))
			write(undo())
			// a staged lock the sync cannot read or parse exits as the install guard's refusal
			if (synced.exitCode !== undefined) params.onInstallRefusal?.({ exitCode: synced.exitCode })
			return undefined
		}
		if (synced.note) write(textOf([`  ${synced.note}`]))
		const guarded = guardInstall({
			root,
			worktree: params.worktree,
			lot: number,
			record: params.installRecord,
			now: params.now,
		})
		if (guarded.warning) write(textOf([guarded.warning]))
		if ('refusal' in guarded) {
			running.finish(textOf([`✗ lot ${number} not committed: ${guarded.refusal}`]))
			if (guarded.lines.length > 0) write(textOf(guarded.lines.map((line) => `    ${line}`)))
			write(undo())
			params.onInstallRefusal?.({ exitCode: INSTALL_REFUSAL_EXIT_CODE })
			return undefined
		}
		const skipsHook = params.withoutHook?.has(number) ?? false
		// the record is of the tree the commit records: the index, the lot's files or the merge staged in it
		const hooked = !skipsHook && hasCommitHook(root)
		const key = hooked ? computeCommitKey({ root, commandHash: hashHookCommand(root) }) : undefined
		// the hook's log grows as it prints: a run killed midway still leaves it
		const hookLog = createHookLog({ lot: number })
		const hookView = createHookLiveView({ running, tty, write, clock })
		const commit = await streamCommand({
			command: 'git',
			args: ['commit', '-q', ...(skipsHook ? ['--no-verify'] : []), '-F', '-'],
			cwd: root,
			input: `${lotCommitMessageOf(lot.message)}\n`,
			prefix: HOOK_OUTPUT_PREFIX,
			heartbeatLabel: HOOK_HEARTBEAT_LABEL,
			write,
			clock,
			every: HEARTBEAT_INTERVAL_MILLISECONDS,
			onProcessGroup: params.onProcessGroup,
			environment: hookEnvironment,
			step: { running, tty },
			onText: (text) => appendFileSync(hookLog, text),
			onLine: hookView.read,
		})
		// off a terminal a run of repeats of the last flagged line ends with the hook: its count before the outcome
		hookView.end()
		// a repository with no commit hook stays silent
		const hookRan = commit.output !== '' || hooked
		if (!hookRan) rmSync(dirname(hookLog), { recursive: true, force: true })
		const hookOutcome = hookRan
			? hookOutcomeLines({
					output: commit.output,
					passed: commit.exitCode === 0,
					logPath: hookLog,
				}).map((line) => `${HOOK_OUTPUT_PREFIX}${line}`)
			: []
		// what the hook reused and ran, under its outcome (none for a hook that is not `gate --hook`)
		const landing = hookRan ? hookLandingLine({ output: commit.output }) : undefined
		// after a failed commit HEAD is still the base; a stalled hook proved nothing
		const notOnRecord =
			key !== undefined && !commit.stalled
				? recordHookRun({
						root,
						storeRoot: params.storeRoot,
						drafted: draftHookRecord({
							root,
							tree: key.tree,
							...(scoped ? scopedHookKey({ key, output: commit.output }) : { key }),
							steps: hookSummarySteps({
								steps: readHookSteps(commit.output),
								passed: commit.exitCode === 0,
							}).map(recordedHookStep),
						}),
					})
				: undefined
		const hookLines = [
			...hookOutcome,
			...(landing === undefined ? [] : [landing]),
			...(notOnRecord === undefined ? [] : [notOnRecord]),
		]
		if (commit.exitCode !== 0) {
			running.finish(...hookLines)
			// the commit's processes are gone by now (a stalled run settles once its tree is killed)
			const undone = undo()
			const elapsed = formatDuration(clock.now() - startedAt)
			if (commit.stalled) {
				write(
					`✗ lot ${number} not committed: git commit ${stallReason({ watchdog: undefined })} (after ${elapsed}); its processes, killed:`,
				)
				for (const line of commit.stalled.report.split('\n')) write(line)
			} else
				write(
					`✗ lot ${number} not committed: git commit exited ${commit.exitCode} after ${elapsed} (its output above)`,
				)
			write(undone)
			return undefined
		}
		const sha = readGit({ root, args: ['rev-parse', 'HEAD'] }).trim()
		commits.push(sha)
		params.lotTree?.afterLot({ number })
		running.finish(
			...hookLines,
			textOf([`✓ ${sha.slice(0, 12)} ${subject}  ${formatDuration(clock.now() - startedAt)}`]),
		)
		// a merge commit's own diff is empty: its stat is against its first parent
		for (const line of readGit({
			root,
			args: lot.merge
				? ['--no-pager', 'diff', '--stat', `${sha}^1`, sha]
				: ['--no-pager', 'show', '--stat', '--format=', sha],
		})
			.split('\n')
			.filter(Boolean))
			write(`  ${line}`)
		if (lot.merge) {
			removeMergeMarker(root)
			const tree = readGit({ root, args: ['rev-parse', `${sha}^{tree}`] }).trim()
			write(`  tree ${tree}`)
			// a hook may stage files of its own: the commit is checked again
			if (lot.merge.tree && tree !== lot.merge.tree) {
				write(
					`✗ lot ${number}: the merge commit ${sha.slice(0, 12)} holds another tree than recorded: ${tree.slice(0, 12)}, recorded ${lot.merge.tree.slice(0, 12)} (a hook staged files of its own?)`,
				)
				write(
					`    the commit stays: look at it (git show --stat ${sha.slice(0, 12)}), and reset it by hand when it is wrong; a rerun refuses it`,
				)
				return undefined
			}
		}
	}
	return commits
}

/**
 * The key and base of a scoped hook's record: the base the hook printed it used (never the one handed down: a hook
 * that refused it selected another diff), folded into the command hash; neither when it printed no base line (an
 * older cli's hook), so the record is never stored nor reused.
 */
function scopedHookKey(params: {
	key: CheckKey
	output: string
}): Pick<GateRecord, 'key' | 'base'> {
	const base = readHookBase(params.output)
	if (base === undefined) return {}
	return {
		key: {
			...params.key,
			commandHash: foldHookBase({ hook: params.key.commandHash, gateBase: base.commit }),
		},
		base,
	}
}

/**
 * Writes and stores a commit hook's record under one hold of the repository's gate sequence (or of `storeRoot`'s, a
 * rehearsal clone's). The not-on-record line when the store or the hold was refused; a commit already made is never
 * failed or undone by its record.
 */
function recordHookRun(params: {
	root: string
	storeRoot: string | undefined
	drafted: DraftedGateRecord
}): string | undefined {
	const { root, drafted } = params
	const store = resolveGateStore({
		root,
		...(params.storeRoot && { storeRoot: params.storeRoot }),
		lotWorktree: false,
	})
	if ('refused' in store) return notOnRecordLine(store.refused)
	const paths = gateRecordPathsOf(root)
	const hold = withGateSequence({
		store,
		run: (held) => writeGateRecord({ held, paths, ...drafted }),
	})
	return 'refused' in hold ? notOnRecordLine(hold.refused) : undefined
}

/** The note of a step answered from a record: names the command that wrote it, when the hook's line named its mode. */
function reuseNoteOf(origin: StepOrigin): string {
	const values = { at: origin.at, head: origin.head }
	if (origin.mode === undefined) {
		return fillMessage({ template: HOOK_REUSED_NOTE_NO_MODE, values })
	}
	const command = recordCommandOf({ mode: origin.mode })
	return fillMessage({ template: HOOK_REUSED_NOTE, values: { ...values, command } })
}

/** A step of the hook's summary as its gate record holds it. */
function recordedHookStep(step: HookSummaryStep): RecordedStep {
	return {
		name: step.name,
		status: step.failed ? 'failed' : 'passed',
		counts: step.counts,
		...(step.reused && {
			note: reuseNoteOf(step.reused),
			reused: step.reused,
		}),
		// a test step that passed on its serial rerun: flaky, as a gate record says it
		...(step.flaky && { note: FLAKY_NOTE, failing: step.flaky }),
	}
}

/** An empty file, in a folder of its own, for the hook's whole output, its bytes as they came. */
function createHookLog(params: { lot: number }): string {
	const path = join(makeScratchFolder({ purpose: HOOK_LOG_FOLDER_PREFIX }), `lot-${params.lot}.log`)
	writeFileSync(path, '')
	return path
}

/** The lot's files could not be unstaged: what is left and how to clear it. */
function stillStaged(params: { unstaged: { reason: string; lock?: string }; lot: number }): string {
	const { unstaged } = params
	const clear = unstaged.lock
		? STILL_STAGED_INDEX_LOCK.replace('{lock}', unstaged.lock)
		: 'fix the cause, then'
	return `    its files are still staged (git reset failed: ${unstaged.reason}); ${clear} run the same command: its index guard says how to unstage them, and it resumes at lot ${params.lot}`
}
