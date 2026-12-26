/**
 * The tdd step of `gate --hook` (a package declaring `dialecte.gate.hook`): the receipts prove the commit, so the hook
 * runs no test. A first commit and a merge commit skip it. Otherwise it fails when the working files are not the
 * commit for a path tdd reads (the receipts were taken on the working files), when a case of the lot (measured from
 * the lot base, as `gate --full` measures it) lacks its red then green, or when a closed case (green, unchanged,
 * accepted, revised) is not proven passing at the production committed (`isProvenNow`): its last run at its test file
 * now refused it, none ran it there, or it ran at another production. A commit of production alone can make an earlier
 * commit's proof stale. It also fails when the running edit station wrote a file it may not write. When the frozen test code could not be fully checked against the lot's last station end, one
 * `!` line saying why goes under whatever the step then answers.
 */
import { basename, join } from 'node:path'

import { ownLotFolderOf } from '../design/design-gate.ts'
import { computeWorkingState } from '../gate-records/state-hash.ts'
import { readGit, tryReadGit } from '../git.ts'
import { JUDGE_ARGUMENTS } from '../hook-script.constants.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readPackagePrefix } from '../package-path.ts'
import { frozenEditRefusal, unreadFrozenLinesOf } from '../store/frozen-edit-refusal.ts'
import { readLotStateInput, registryOfLotFolder } from '../store/lot-records.ts'
import { STATION_CHECK_LINES } from '../store/station-check.constants.ts'
import { stationCheckOf } from '../store/station-check.ts'
import { runningStationCheck } from '../store/station-issues.ts'
import { acceptStandingNoteOf } from '../tdd/accept-standing.ts'
import { isProvenNow, lastRunOf } from '../tdd/case-status.ts'
import { checkTddReceipts } from '../tdd/check-tdd-receipts.ts'
import { countingReceipts } from '../tdd/counting-receipts.ts'
import {
	entryNamesCase,
	fileHashCurrentsOf,
	noBodyOf,
	readAcceptances,
	readDeclaredCases,
	readMovedEntries,
	readRevisions,
	verifiedEntriesOf,
} from '../tdd/lot-declaration.ts'
import { chainKnownOf } from '../tdd/moved-chain.ts'
import { readRetiredReds } from '../tdd/retired-reds.ts'
import {
	hashProduction,
	isPackageTestCode,
	isProductionPath,
	readLedger,
} from '../tdd/tdd-files.ts'
import { TDD_STEP } from '../tdd/tdd.constants.ts'
import { LOT_FILE } from '../worktree/worktree.constants.ts'
import {
	HOOK_TDD_FIRST_COMMIT_REASON,
	HOOK_TDD_FROZEN_EDIT_REASON,
	HOOK_TDD_FROZEN_UNREAD_REASON,
	HOOK_TDD_GREEN_AGAIN_LINE,
	HOOK_TDD_MERGE_REASON,
	HOOK_TDD_NOT_THE_COMMIT_HINT,
	HOOK_TDD_NOT_THE_COMMIT_REASON,
	HOOK_TDD_OTHER_VERSION_LINE,
	HOOK_TDD_PATH_SEPARATOR,
	HOOK_TDD_PROVEN_STATUSES,
	HOOK_TDD_REFUSED_LINE,
	HOOK_TDD_STALE_LINE,
	HOOK_TDD_STALE_REASON,
	HOOK_TDD_STATION_REASON,
	HOOK_TDD_UNPROVEN_LINE,
} from './hook-tdd.constants.ts'
import { tddStepResultOf } from './tdd-step.ts'

import type { WorkingState } from '../gate-records/gate-records.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type { StationCheck } from '../store/station-check.types.ts'
import type {
	DeclaredCaseEntry,
	JudgedCase,
	SyncOutputs,
	TddBase,
	TestCaseId,
} from '../tdd/tdd.types.ts'
import type { StepResult } from './gate.types.ts'
import type { FrozenEditStep, ReceiptsStepParams, StaleCase } from './hook-tdd.types.ts'

/**
 * The hook's tdd step for the commit of `tree` (the index git hands the hook) in the package at `cwd`.
 * @intent the hook refuses exactly when the commit's cases would need a test run
 */
export async function runHookTddStep(params: {
	cwd: string
	packageJson: PackageJson
	/** The tree the commit records. */
	tree: string
	/** The lot base the hook run resolved once (`resolveTddBase`), shared with its design step. */
	base: TddBase | { failure: string }
	/** The sync outputs the run read once (never production for any reader of the step). */
	syncOutputs: SyncOutputs
}): Promise<StepResult> {
	const { cwd, syncOutputs } = params
	if (!hasHead(cwd)) return skipped(HOOK_TDD_FIRST_COMMIT_REASON)
	if (isMergeInProgress(cwd)) return skipped(HOOK_TDD_MERGE_REASON)
	const { differing, working } = listDifferingTddPaths({ ...params, syncOutputs })
	if (differing.length > 0)
		return failed({
			reason: HOOK_TDD_NOT_THE_COMMIT_REASON.replace('{paths}', () =>
				differing.join(HOOK_TDD_PATH_SEPARATOR),
			),
			tail: HOOK_TDD_NOT_THE_COMMIT_HINT,
		})
	const frozen = frozenEditStepOf({ cwd })
	if ('step' in frozen) return frozen.step
	const station = runningStationCheck({ cwd, verb: JUDGE_ARGUMENTS, toTree: params.tree })
	if (station.kind === 'refused') {
		const refused = failed({ reason: HOOK_TDD_STATION_REASON, tail: station.lines.join('\n') })
		return withUncheckedLine({ result: refused, unchecked: frozen.unchecked })
	}
	const judged = await judgeReceipts({ ...params, working })
	const result =
		station.kind === 'unchecked'
			? { ...judged, details: [station.line, ...(judged.details ?? [])] }
			: judged
	return withUncheckedLine({ result, unchecked: frozen.unchecked })
}

/** The step as the lot's receipts answer it, once the working files are the commit. */
async function judgeReceipts(params: ReceiptsStepParams): Promise<StepResult> {
	const { cwd, packageJson, syncOutputs, working } = params
	// the whole lot: a commit of production alone can make an earlier commit's proof stale
	const { base } = params
	if ('failure' in base) return failed({ reason: base.failure })
	// the base as resolved, never again as a ref: a joined base and HEAD have two best common ancestors, git would pick
	// one; the hook prints no base line, so the note is dropped
	const { baseNote: _baseNote, ...check } = await checkTddReceipts({
		root: cwd,
		packageJson,
		base,
		measureLot: true,
		syncOutputs,
	})
	const result = tddStepResultOf(check)
	if (result.status !== 'passed') return result
	const unproven = listStaleCases({
		cwd,
		packageJson,
		syncOutputs,
		working,
		cases: check.cases ?? [],
	})
	// a folder among the production paths: no production hash, so no case is proven now
	if ('refusal' in unproven) return failed({ reason: unproven.refusal })
	if (unproven.length === 0) return result
	// the passing count and its evidence no longer stand: the reason and the tail say what is not proven instead
	const { note: _passedNote, details: _passedDetails, ...judged } = result
	// a green clears a stale or refused case; an unproven one needs its red first, an other-version accept its route
	const greenAgain = unproven.some((stale) => !stale.needsRed && !stale.needsAccept)
	return {
		...judged,
		status: 'failed',
		reason: HOOK_TDD_STALE_REASON.replace('{count}', () => String(unproven.length)),
		tail: [
			...unproven.map((stale) => stale.line),
			...(greenAgain ? [HOOK_TDD_GREEN_AGAIN_LINE] : []),
		].join('\n'),
	}
}

/**
 * The frozen test code since the lot's last station end (FRZ-W: the stretch no station end checked), for a commit of
 * the lot's own worktree that is neither a first commit nor a merge (the caller skipped those): the tdd step failed when
 * a test-code file was edited or a read the check needs failed; else why it could not be fully checked, when it could
 * not.
 */
export function frozenEditStepOf(params: { cwd: string }): FrozenEditStep {
	const check = frozenEditCheckOf(params)
	if (check.kind === 'clear') return {}
	if (check.kind === 'unchecked') return { unchecked: check.reason }
	const reason =
		check.kind === 'unread' ? HOOK_TDD_FROZEN_UNREAD_REASON : HOOK_TDD_FROZEN_EDIT_REASON
	return { step: failed({ reason, tail: check.lines.join('\n') }) }
}

/** `result` with the `!` line of a check not made as the first line under it; `result` itself when there is none. */
export function withUncheckedLine(params: {
	result: StepResult
	unchecked: string | undefined
}): StepResult {
	const { result, unchecked } = params
	if (unchecked === undefined) return result
	const line = fillMessage({
		template: STATION_CHECK_LINES.uncheckedCommit,
		values: { verb: JUDGE_ARGUMENTS, reason: unchecked },
	})
	return { ...result, details: [line, ...(result.details ?? [])] }
}

/**
 * The check of the commit in the lot's own worktree; clear outside a lot (the main checkout, a rehearsal clone) and for
 * a damaged lot, which the scope step refuses. A read of the lot's records that fails is `unread`, as every other.
 */
function frozenEditCheckOf(params: { cwd: string }): StationCheck {
	const lotFolder = ownLotFolderOf({ cwd: params.cwd })
	if (lotFolder === undefined) return { kind: 'clear' }
	const asked = { verb: JUDGE_ARGUMENTS, moment: 'commit' } as const
	return stationCheckOf<StationCheck>({
		make: () => {
			const input = readLotStateInput({ lotFolder, registry: registryOfLotFolder(lotFolder) })
			if (input === undefined) return { kind: 'clear' }
			return frozenEditRefusal({ ...asked, input, lotFolder })
		},
		unreadLinesOf: (problem) =>
			unreadFrozenLinesOf({
				...asked,
				lot: basename(lotFolder),
				problem,
				lotFolder,
				root: params.cwd,
			}),
	})
}

/** The step skipped for `reason`. */
function skipped(reason: string): StepResult {
	return { step: TDD_STEP, status: 'skipped', counts: {}, restored: [], reason }
}

/** The step failed for `reason`, with the lines under it. */
function failed(params: { reason: string; tail?: string }): StepResult {
	return { step: TDD_STEP, status: 'failed', counts: {}, restored: [], ...params }
}

/**
 * The repository has a commit: a first commit has no base to measure a lot from, and no receipt before it.
 *
 * @intent tell a hook step that the commit is the repository's first
 * @internal
 */
export function hasHead(cwd: string): boolean {
	return tryReadGit({ root: cwd, args: ['rev-parse', '-q', '--verify', 'HEAD'] }) !== undefined
}

/**
 * A merge is being committed: git keeps MERGE_HEAD until it is.
 *
 * @intent tell a hook step that the commit is a merge
 * @internal
 */
export function isMergeInProgress(cwd: string): boolean {
	return (
		tryReadGit({ root: cwd, args: ['rev-parse', '-q', '--verify', 'MERGE_HEAD'] }) !== undefined
	)
}

/**
 * The package's paths tdd reads (test code, production) where the working files differ from the commit's tree,
 * relative to the package, sorted: what is staged against what is on disk, untracked files included; with the
 * working state read for it, which the production hash then reuses.
 */
function listDifferingTddPaths(params: {
	cwd: string
	packageJson: PackageJson
	tree: string
	syncOutputs: SyncOutputs
}): { differing: string[]; working: WorkingState } {
	const { cwd, packageJson, syncOutputs } = params
	const working = computeWorkingState(cwd)
	const differing = readGit({
		root: cwd,
		args: [
			'diff-tree',
			'-r',
			'-z',
			'--name-only',
			'--no-renames',
			'--relative',
			params.tree,
			working.tree,
		],
	})
		.split('\0')
		.filter(
			(file) =>
				file !== '' &&
				(isPackageTestCode({ root: cwd, file, packageJson }) ||
					isProductionPath({ root: cwd, file, packageJson, syncOutputs })),
		)
		.sort()
	return { differing, working }
}

/**
 * The line of each closed case not proven passing at the production now (`isProvenNow`), in order: `unproven` when it
 * holds no proof receipt and its file is not moved with its bytes (a red gives it one), `refused` when its last run at
 * its test file now refused it, `stale` otherwise. A case skipped as written is never judged. A folder among the
 * production paths (`hashProduction`'s refusal) is that refusal. The lot store's retirements are read once, as
 * `tdd green` and the gate's tdd step read them.
 */
function listStaleCases(params: {
	cwd: string
	packageJson: PackageJson
	syncOutputs: SyncOutputs
	/** The working state the commit check already read. */
	working: WorkingState
	cases: readonly JudgedCase[]
}): StaleCase[] | { refusal: string } {
	const closed = params.cases.filter(
		(judged) => HOOK_TDD_PROVEN_STATUSES.includes(judged.status) && !judged.skippedAsWritten,
	)
	if (closed.length === 0) return []
	const { cwd } = params
	const ledger = readLedger(cwd)
	// the hook lists no case: an accept is checked at its test file's bytes now (nit N6)
	const declared = readDeclaredCases({ path: join(cwd, LOT_FILE), list: 'accept' })
	const lotFolder = ownLotFolderOf({ cwd })
	// the lot file's moves: a failing read is the step's own refusal, here none travels
	const readMoves = readMovedEntries(cwd)
	const moves = 'failure' in readMoves ? [] : readMoves
	// the judged cases are the change's listing: an accept travels only from a case absent from them
	const inChange = params.cases.map(idOfJudged)
	const known = 'failure' in ledger ? [] : chainKnownOf({ ledger, cases: inChange })
	const read = {
		acceptances:
			'failure' in declared
				? declared
				: readAcceptances({
						root: cwd,
						lotFolder,
						current: fileHashCurrentsOf({
							root: cwd,
							entries: declared,
							known,
							moves,
							inChange,
						}),
						known,
						moves,
						// the hook reads no test call: a carried accept is read at the file's bytes
						bodyOf: noBodyOf,
						inChange,
					}),
		revisions: readRevisions({ root: cwd, lotFolder }),
	}
	// the step passed: its ledger and lot file were read
	if ('failure' in ledger || 'failure' in read.acceptances || 'failure' in read.revisions) return []
	const declaredAcceptances = read.acceptances
	const acceptances = verifiedEntriesOf(declaredAcceptances)
	const lot = lotFolder === undefined ? undefined : basename(lotFolder)
	const revisions = verifiedEntriesOf(read.revisions)
	const retired = readRetiredReds({ lotFolder, package: readPackagePrefix({ root: cwd }) })
	const productionHash = hashProduction({
		root: cwd,
		packageJson: params.packageJson,
		syncOutputs: params.syncOutputs,
		working: params.working,
	})
	if (typeof productionHash !== 'string') return productionHash
	return closed.flatMap(function staleCaseOf(judged): StaleCase[] {
		const testCase = idOfJudged(judged)
		const asked = {
			ledger,
			testCase,
			testFileHash: judged.testFileHash ?? '',
			acceptances,
			revisions,
			retired,
		}
		if (isProvenNow({ ...asked, productionHash })) return []
		const holdsProof = countingReceipts(asked).counting.some(
			(receipt) => receipt.kind !== 'refused',
		)
		const needsRed = !holdsProof && !judged.movedFile
		// the case's own entry decides, never another entry of the lot
		if (needsRed && holdsOtherVersionAccept({ entries: declaredAcceptances, testCase }))
			return [
				{ line: otherVersionLineOf({ judged, testCase, lot }), needsRed: false, needsAccept: true },
			]
		const template = needsRed
			? HOOK_TDD_UNPROVEN_LINE
			: lastRunOf(asked)?.kind === 'refused'
				? HOOK_TDD_REFUSED_LINE
				: HOOK_TDD_STALE_LINE
		return [{ line: template.replace('{label}', () => judged.label), needsRed, needsAccept: false }]
	})
}

/** The identity of the judged case, empty parts where the record names none. */
function idOfJudged(judged: JudgedCase): TestCaseId {
	return { file: judged.file ?? '', name: judged.name ?? '', project: judged.project ?? '' }
}

/** The case's own accept entry stands at another version of the case. */
function holdsOtherVersionAccept(params: {
	entries: readonly DeclaredCaseEntry[]
	testCase: TestCaseId
}): boolean {
	const { testCase } = params
	return params.entries.some(
		(entry) =>
			entry.unverifiedKind === 'other-version' &&
			entryNamesCase({ entry: entry.case, testCase, list: 'accept' }),
	)
}

/** The line of a case whose accept stands at another version: the accept standing note names the route. */
function otherVersionLineOf(params: {
	judged: JudgedCase
	testCase: TestCaseId
	lot: string | undefined
}): string {
	const { judged, testCase, lot } = params
	const note = acceptStandingNoteOf({ standing: 'other-version', reader: 'hook', testCase, lot })
	return HOOK_TDD_OTHER_VERSION_LINE.replace('{label}', () => judged.label).replace(
		'{note}',
		() => note ?? '',
	)
}
