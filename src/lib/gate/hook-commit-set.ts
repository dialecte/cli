/**
 * The commit-set step of `gate --hook`: after the design step, a commit of a lot's branch is judged against the
 * brief's commit list (`declaredCommitOf`): whole, a commit the list declares, or refused.
 */

import { basename } from 'node:path'

import { computeStateTree } from '../gate-records/state-hash.ts'
import { listLotChangePaths } from '../git.ts'
import { readLiveHandoverRun, unconfirmedRefusalOf } from '../handover/live-handover-run.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { workTreeTopOf } from '../review-rounds/worktree-state.ts'
import { lotsOf } from '../store/brief.ts'
import { briefValueOf, lotScopeOf } from '../store/lot-records.ts'
import { isTerminalState, lotState } from '../store/lot-state.ts'
import { isCoveredBy } from '../store/scope-changes.ts'
import { heldPathsOf } from '../store/scope-guard.ts'
import { isSyncOutput } from '../tdd/tdd-files.ts'
import { TDD_STEP } from '../tdd/tdd.constants.ts'
import { packagePathsOf } from '../worktree/lot-files.ts'
import {
	COMMIT_SET_PATH_SEPARATOR,
	COMMIT_SET_REFUSAL_TEMPLATES,
	COMMIT_SET_STEP,
	COMMIT_SET_TDD_REASON,
	COMMIT_SET_TEXTS,
	COMMIT_SET_UNPLACED_SEPARATOR,
} from './hook-declared-commit.constants.ts'
import { declaredCommitOf } from './hook-declared-commit.ts'
import { hasHead, isMergeInProgress } from './hook-tdd.ts'

import type { BriefLot } from '../store/brief.types.ts'
import type { SyncOutputs, TddBase } from '../tdd/tdd.types.ts'
import type { StepResult } from './gate.types.ts'
import type {
	CommitSetRun,
	DeclaredPartial,
	JudgedCommit,
	SharedRefusal,
} from './hook-declared-commit.types.ts'
import type { HookLot } from './hook-design.types.ts'

/**
 * The hook's commit-set step for the commit of `tree` in the worktree `cwd`; undefined when no lot is being committed,
 * or when the lot's own damage was already refused by the scope step. The skips (a throwaway, a terminal or simulated
 * lot, a first commit, a merge in progress) are decided before anything is read.
 *
 * @intent stop a partial commit the brief's commit list does not declare
 * @internal
 */
export function runHookCommitSetStep(params: {
	cwd: string
	lot: HookLot | undefined
	base: TddBase | { failure: string } | undefined
	tree: string
	syncOutputs: SyncOutputs
}): CommitSetRun | undefined {
	const { cwd, lot, base } = params
	if (lot === undefined || base === undefined) return undefined
	if (lot.kind === 'throwaway') return skippedOf(COMMIT_SET_TEXTS.throwaway)
	// a live hand-over run commits its own reviewed list, not the brief's
	const live = readLiveHandoverRun({ root: cwd })
	if (live !== undefined && 'unconfirmed' in live)
		return {
			result: resultOf({
				status: 'failed',
				reason: unconfirmedRefusalOf({ unconfirmed: live.unconfirmed }),
			}),
			declared: undefined,
		}
	if (live !== undefined) return skippedOf(COMMIT_SET_TEXTS.handover)
	const { lotFolder, checked } = lot
	if (checked === undefined || !('input' in checked)) return undefined
	if (checked.input.identity.simulated) return skippedOf(COMMIT_SET_TEXTS.simulated)
	const { state } = lotState(checked.input)
	if (isTerminalState(state))
		return skippedOf(fillMessage({ template: COMMIT_SET_TEXTS.terminal, values: { state } }))
	if (!hasHead(cwd)) return skippedOf(COMMIT_SET_TEXTS.firstCommit)
	if (isMergeInProgress(cwd)) return skippedOf(COMMIT_SET_TEXTS.merge)
	// a base that cannot be read, a scope or a brief that does not read: the scope step failed these already
	if ('failure' in base) return undefined
	const lots = commitListOf(lotFolder)
	const effective = lotScopeOf({ lotFolder }).effective
	if (lots === undefined || effective === null) return undefined
	const scope = effective
	const packagePaths = packagePathsOf({ root: workTreeTopOf(cwd) ?? cwd })
	function heldOf(paths: string[]): string[] {
		return heldPathsOf({ paths, packagePaths }).filter(
			(path) =>
				scope.some((entry) => isCoveredBy({ path, entry })) &&
				!isSyncOutput({ file: path, syncOutputs: params.syncOutputs }),
		)
	}
	const workTree = computeStateTree(cwd)
	const work = heldOf(listLotChangePaths({ root: cwd, from: base.commit, to: workTree }))
	const done = heldOf(listLotChangePaths({ root: cwd, from: base.commit, to: params.tree }))
	const left = heldOf(listLotChangePaths({ root: cwd, from: params.tree, to: workTree }))
	const verdict = declaredCommitOf({
		lots,
		work,
		done,
		left,
		baseKind: base.kind === 'head' ? 'head' : 'fork',
	})
	if (verdict.kind === 'refused' && verdict.reason === 'unplaced')
		return unplacedRunOf({
			paths: verdict.paths,
			lot: basename(lotFolder),
			committed: listLotChangePaths({ root: cwd, from: base.commit, to: 'HEAD' }),
		})
	return runOf({ verdict, left })
}

/**
 * The step's run for paths in no entry: refused, the paths the lot's branch has not committed routed to a move, an
 * append or a removal, the ones it has committed to the last entry (`lot brief`), each part naming its paths.
 */
function unplacedRunOf(params: {
	paths: string[]
	lot: string
	committed: string[]
}): CommitSetRun {
	const { paths, lot } = params
	const committed = new Set(params.committed)
	const open = paths.filter((path) => !committed.has(path))
	const placed = paths.filter((path) => committed.has(path))
	const parts = [
		{
			template: countedTemplateOf({
				paths: open,
				one: COMMIT_SET_TEXTS.unplaced,
				several: COMMIT_SET_TEXTS.unplacedEach,
			}),
			named: open,
		},
		{
			template: countedTemplateOf({
				paths: placed,
				one: COMMIT_SET_TEXTS.unplacedCommitted,
				several: COMMIT_SET_TEXTS.unplacedCommittedEach,
			}),
			named: placed,
		},
	]
	const reason = parts
		.filter((part) => part.named.length > 0)
		.map((part) =>
			fillMessage({
				template: part.template,
				values: { lot, paths: part.named.join(COMMIT_SET_PATH_SEPARATOR) },
			}),
		)
		.join(COMMIT_SET_UNPLACED_SEPARATOR)
	return {
		result: resultOf({ status: 'failed', reason, tail: COMMIT_SET_TEXTS.unplacedWayOut }),
		declared: undefined,
	}
}

/** The text of an unplaced part for its paths: `one` names a single path, `several` says each of them. */
function countedTemplateOf(params: { paths: string[]; one: string; several: string }): string {
	return params.paths.length > 1 ? params.several : params.one
}

/** The tdd step's result for a declared partial commit: skipped, the receipts prove the lot's last commit. */
export function declaredTddSkipOf(declared: DeclaredPartial): StepResult {
	return {
		step: TDD_STEP,
		status: 'skipped',
		counts: {},
		restored: [],
		reason: fillMessage({
			template: COMMIT_SET_TDD_REASON,
			values: { index: String(declared.index + 1), of: String(declared.of) },
		}),
	}
}

/** The step's run for a verdict other than `unplaced`: its result, and the declared commit when the verdict declares one. */
function runOf(params: { verdict: JudgedCommit; left: string[] }): CommitSetRun {
	const { verdict } = params
	if (verdict.kind === 'whole')
		return {
			result: resultOf({ status: 'passed', reason: COMMIT_SET_TEXTS.whole }),
			declared: undefined,
		}
	if (verdict.kind === 'declared')
		return {
			result: resultOf({
				status: 'passed',
				reason: fillMessage({
					template: COMMIT_SET_TEXTS.declared,
					values: {
						index: String(verdict.index + 1),
						of: String(verdict.of),
						message: verdict.message,
					},
				}),
			}),
			declared: {
				index: verdict.index,
				of: verdict.of,
				message: verdict.message,
				left: params.left,
			},
		}
	return {
		result: resultOf({
			status: 'failed',
			reason: refusalTextOf(verdict),
			tail: COMMIT_SET_TEXTS.wayOut,
		}),
		declared: undefined,
	}
}

/** The text of a refusal: which rule, the entry and the paths it names. */
function refusalTextOf(verdict: SharedRefusal): string {
	return fillMessage({
		template: COMMIT_SET_REFUSAL_TEMPLATES[verdict.reason],
		values: refusalValuesOf(verdict),
	})
}

/** The values a refusal's text names: the shared path and both entries (1-based), or the entry and its paths. */
function refusalValuesOf(verdict: SharedRefusal): Record<string, string> {
	if (verdict.reason === 'overlap')
		return {
			path: verdict.shared,
			earlier: String(verdict.earlier + 1),
			later: String(verdict.later + 1),
		}
	return {
		entry: String((verdict.entry ?? 0) + 1),
		paths: verdict.paths.join(COMMIT_SET_PATH_SEPARATOR),
	}
}

/** The brief's commit list, read from the lot folder's `brief.json`; undefined when it does not read. */
function commitListOf(lotFolder: string): BriefLot[] | undefined {
	return lotsOf(briefValueOf({ lotFolder, field: 'lots' })).lots
}

/** The step's run for a lot the step skips: passed over with the reason, no declared commit. */
function skippedOf(reason: string): CommitSetRun {
	return {
		result: resultOf({ status: 'skipped', reason }),
		declared: undefined,
	}
}

/** The step's result. */
function resultOf(params: {
	status: StepResult['status']
	reason: string
	tail?: string
}): StepResult {
	return { step: COMMIT_SET_STEP, counts: {}, restored: [], ...params }
}
