/**
 * What the lot's gate part says of its committed HEAD's tree, for `lot approve`: a part of another tree, or of this
 * tree that judged no test file of the change, or no part while the change holds test files, refuses with the route of
 * the first gate list that can fold it; no gate list that can fold a part gives no refusal.
 */
import { headStateHashOf } from '../gate-records/state-hash.ts'
import { changedFromRunsOf } from '../gate/changed-from.ts'
import { GATE_LIST_NAMES } from '../gate/gate-config.constants.ts'
import { resolveGateSteps } from '../gate/gate-config.ts'
import { isFileNarrowed, isNameNarrowed } from '../gate/step-projects.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { GATE_EVIDENCE_TEXTS, PROBE_COMMIT } from './gate-evidence.constants.ts'
import { resolveTddBase } from './tdd-base.ts'
import { listChangedTestFiles } from './tdd-files.ts'
import { changedTestCodeOf } from './test-code-presence.ts'
import { readTestsFile } from './tests-record.ts'

import type { GateListName, GateStep } from '../gate/gate-config.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type {
	EmptyRouteParams,
	FoldingMode,
	GateEvidenceReasonParams,
	GateEvidenceRefusalParams,
} from './gate-evidence.types.ts'

/** The gate lists that can fold a part for the lot, or undefined when none can or the config does not validate. */
export function foldingModeOf(params: { packageJson: PackageJson }): FoldingMode | undefined {
	const { packageJson } = params
	try {
		const listed = GATE_LIST_NAMES.map((name) => ({
			name,
			steps: resolveGateSteps({ packageJson, mode: name }),
		}))
		const folds = listed
			.filter(({ name, steps }) =>
				steps.some((step) => canFold({ name, step, steps, packageJson })),
			)
			.map(({ name }) => name)
		const [first] = folds
		if (first === undefined) return undefined
		const release = listed.find(({ name }) => name === 'release')?.steps ?? []
		return {
			first,
			folds,
			releaseWholeSuite: release.some(
				(step) =>
					isCounting(step) &&
					step.changedOnly !== true &&
					!isNameNarrowed({ step, packageJson }) &&
					!isFileNarrowed({ step, packageJson }),
			),
		}
	} catch {
		return undefined
	}
}

/** A step that runs and counts tests. */
function isCounting(step: GateStep): boolean {
	return step.counts === 'tests' && step.optedOut === undefined && step.unwired !== true
}

/** A counting step whose run records counts for the change: a changed-only one only when the lot rebases it. */
function canFold(params: {
	name: GateListName
	step: GateStep
	steps: readonly GateStep[]
	packageJson: PackageJson
}): boolean {
	const { name, step, steps, packageJson } = params
	if (!isCounting(step)) return false
	if (step.changedOnly !== true) return true
	if (name !== 'fast') return false
	const run = changedFromRunsOf({ steps, packageJson, commit: PROBE_COMMIT }).get(step)
	return run !== undefined && 'run' in run
}

/** The list whose run judges the test files an empty part of `mode` did not; undefined when no run can. */
export function emptyRouteOf(params: EmptyRouteParams): string | undefined {
	const { mode, folding } = params
	if (mode === 'fast')
		return folding.folds.find((list) => list === 'full' || list === 'release') ?? 'fast'
	if (mode === 'full')
		return folding.folds.includes('release') && folding.releaseWholeSuite ? 'release' : undefined
	return undefined
}

// dialecte-allow duplicate-read: judges the gate part by its tree and route; testEvidenceReasons judges the tests record
/** The reason the gate part refuses the lot, with its route; undefined when it does not. */
export function gateEvidenceReasonOf(params: GateEvidenceReasonParams): string | undefined {
	const { gate, treeHash, testFiles, folding, worktree, lot } = params
	if (folding === undefined) return undefined
	function routed(params: { reason: string; route: string }): string {
		return `${params.reason}${fillMessage({
			template: GATE_EVIDENCE_TEXTS.route,
			values: { route: params.route, worktree, lot },
		})}`
	}
	if (gate !== undefined && gate.stateHash !== treeHash)
		return routed({
			reason: fillMessage({
				template: GATE_EVIDENCE_TEXTS.gateStale,
				values: { mode: String(gate.mode), at: gate.at },
			}),
			route: folding.first,
		})
	if (testFiles === undefined || testFiles.length === 0) return undefined
	const count = String(testFiles.length)
	if (gate === undefined)
		return routed({
			reason: fillMessage({ template: GATE_EVIDENCE_TEXTS.gateMissing, values: { count } }),
			route: folding.first,
		})
	if ((gate.tests?.total ?? 0) > 0 || (gate.testFiles?.total ?? 0) > 0) return undefined
	const route = gate.mode === null ? undefined : emptyRouteOf({ mode: gate.mode, folding })
	return route === undefined
		? undefined
		: routed({
				reason: fillMessage({
					template: GATE_EVIDENCE_TEXTS.gateEmpty,
					values: { mode: String(gate.mode), count },
				}),
				route,
			})
}

// dialecte-allow duplicate-read: reads the gate part for approve only; testEvidenceRefusalOf and evidenceRefusalOf judge test failures of the tests record
/** The reason `lot approve` refuses on the lot's gate part, read from its record, git and package; undefined when none. */
export function gateEvidenceRefusalOf(params: GateEvidenceRefusalParams): string | undefined {
	const { lotFolder, worktree, lot, packageJson } = params
	const read = readTestsFile({ folder: lotFolder })
	if ('unreadable' in read) return undefined
	const gate = 'record' in read ? read.record.gate : undefined
	const folding = foldingModeOf({ packageJson })
	if (folding === undefined) return undefined
	try {
		return gateEvidenceReasonOf({
			gate,
			treeHash: gate === undefined ? '' : headStateHashOf({ root: worktree }),
			testFiles: changedTestFilesOf({ worktree, packageJson }),
			folding,
			worktree,
			lot,
		})
	} catch {
		return undefined
	}
}

/** The test files the change holds from its lot base; undefined when the base does not resolve or a read throws. */
function changedTestFilesOf(params: {
	worktree: string
	packageJson: PackageJson
}): string[] | undefined {
	try {
		const { worktree, packageJson } = params
		const base = resolveTddBase({ root: worktree, packageJson })
		if ('failure' in base) return undefined
		const presence = changedTestCodeOf({ root: worktree, base: base.commit })
		return listChangedTestFiles({ root: worktree, base: base.commit, presence }).map(
			(changed) => changed.file,
		)
	} catch {
		return undefined
	}
}
