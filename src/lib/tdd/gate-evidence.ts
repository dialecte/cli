/**
 * What the lot's gate part says of its committed HEAD's tree, for `lot approve`: a part of another tree, or of this
 * tree that judged no test file of the change, or no part while the change holds test files, refuses with the route of
 * the first gate list that can fold it. It fails closed: a gate evidence that cannot be read, a config that does not
 * validate and a config no list of which can fold a part each refuse, naming the read and a route.
 */
import { headStateHashOf } from '../gate-records/state-hash.ts'
import { changedFromRunsOf } from '../gate/changed-from.ts'
import { GATE_LIST_NAMES } from '../gate/gate-config.constants.ts'
import { GateConfigError, resolveGateSteps } from '../gate/gate-config.ts'
import { isFileNarrowed, isNameNarrowed } from '../gate/step-projects.ts'
import { readStepSource } from '../gate/step-source.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import {
	CONFIG_FILES,
	GATE_EVIDENCE_CODES,
	GATE_EVIDENCE_READS,
	GATE_EVIDENCE_TEXTS,
	PROBE_COMMIT,
} from './gate-evidence.constants.ts'
import { resolveTddBase } from './tdd-base.ts'
import { listChangedTestFiles } from './tdd-files.ts'
import { changedTestCodeOf } from './test-code-presence.ts'
import { readTestsFile } from './tests-record.ts'

import type { GateListName, GateStep } from '../gate/gate-config.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type {
	EmptyRouteParams,
	FoldingMode,
	FoldingRead,
	GateEvidenceReasonParams,
	GateEvidenceRefusalParams,
	ReadResult,
	RouteKey,
} from './gate-evidence.types.ts'

/** The gate lists that can fold a part for the lot, or undefined when none can; throws a `GateConfigError` when the config does not validate. */
export function foldingModeOf(params: { packageJson: PackageJson }): FoldingMode | undefined {
	const { packageJson } = params
	const listed = GATE_LIST_NAMES.map((name) => ({
		name,
		steps: resolveGateSteps({ packageJson, mode: name }),
	}))
	const folds = listed
		.filter(({ name, steps }) => steps.some((step) => canFold({ name, step, steps, packageJson })))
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

/** The reason the gate part refuses the lot, with its route; undefined when it does not. */
export function gateEvidenceReasonOf(params: GateEvidenceReasonParams): string | undefined {
	const { gate, treeHash, testFiles, folding, worktree, lot } = params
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

/**
 * The reason `lot approve` refuses on the lot's gate part, read from its record, git and the step source; undefined
 * when the part stands. A read that fails never answers undefined: it refuses, naming the read and a route.
 */
export function gateEvidenceRefusalOf(params: GateEvidenceRefusalParams): string | undefined {
	const { lotFolder, worktree, lot } = params
	const readTests = readTestsFile({ folder: lotFolder })
	if ('unreadable' in readTests)
		return readFailedOf({
			worktree,
			lot,
			read: GATE_EVIDENCE_READS.testsRecord,
			code: GATE_EVIDENCE_CODES.unreadable,
			route: 'testsRoute',
		})
	const gate = 'record' in readTests ? readTests.record.gate : undefined
	const source = readOrRefusal({
		worktree,
		lot,
		read: GATE_EVIDENCE_READS.stepSource,
		route: 'stepSourceRoute',
		run: () => readStepSource(worktree),
	})
	if ('refusal' in source) return source.refusal
	if ('refusal' in source.value)
		return configInvalidOf({
			worktree,
			lot,
			finding: source.value.refusal,
			file: CONFIG_FILES['dialecte.json'],
		})
	const { packageJson, origin } = source.value
	const file = CONFIG_FILES[origin]
	const folding = foldingOrRefusal({ worktree, lot, packageJson, file })
	if ('refusal' in folding) return folding.refusal
	const treeHash = readOrRefusal({
		worktree,
		lot,
		read: GATE_EVIDENCE_READS.headTree,
		route: 'headTreeRoute',
		run: () => (gate === undefined ? '' : headStateHashOf({ root: worktree })),
	})
	if ('refusal' in treeHash) return treeHash.refusal
	const changed = readOrRefusal({
		worktree,
		lot,
		read: GATE_EVIDENCE_READS.testFiles,
		route: 'testFilesRoute',
		run: () => changedTestFilesOf({ worktree, packageJson }),
	})
	if ('refusal' in changed) return changed.refusal
	return gateEvidenceReasonOf({
		gate,
		treeHash: treeHash.value,
		testFiles: changed.value,
		folding: folding.value,
		worktree,
		lot,
	})
}

/** The refusal of gate lists that hold no counting step: no gate run can fold the tests, routed to the config file. */
function noFoldOf(params: { worktree: string; lot: string; file: string }): string {
	const { worktree, lot, file } = params
	return `${fillMessage({ template: GATE_EVIDENCE_TEXTS.noFold, values: { worktree } })}${fillMessage(
		{
			template: GATE_EVIDENCE_TEXTS.noFoldRoute,
			values: { file, lot },
		},
	)}`
}

/** Reads 3, 3b and 4: the gate config's folding mode, or the refusal of a config that does not validate, cannot be read or has no list that folds. */
function foldingOrRefusal(params: {
	worktree: string
	lot: string
	packageJson: PackageJson
	file: string
}): ReadResult<FoldingMode> {
	const { worktree, lot, packageJson, file } = params
	const config = readOrRefusal({
		worktree,
		lot,
		read: GATE_EVIDENCE_READS.gateConfig,
		route: 'configRoute',
		file,
		run: () => foldingOrInvalidOf(packageJson),
	})
	if ('refusal' in config) return config
	if ('invalid' in config.value)
		return { refusal: configInvalidOf({ worktree, lot, finding: config.value.invalid, file }) }
	const { folding } = config.value
	return folding === undefined ? { refusal: noFoldOf({ worktree, lot, file }) } : { value: folding }
}

/** The gate config's folding mode, or the finding of a config that does not validate; any other throw passes on (read 3b). */
function foldingOrInvalidOf(packageJson: PackageJson): FoldingRead {
	try {
		return { folding: foldingModeOf({ packageJson }) }
	} catch (error) {
		if (error instanceof GateConfigError) return { invalid: error.message }
		throw error
	}
}

/** Runs one read: its value, or the refusal naming `read` and its error code, with the route `route` (naming `file`). */
function readOrRefusal<Value>(params: {
	worktree: string
	lot: string
	read: string
	route: RouteKey
	file?: string
	run: () => Value
}): ReadResult<Value> {
	const { worktree, lot, read, route, file, run } = params
	try {
		return { value: run() }
	} catch (error) {
		return { refusal: readFailedOf({ worktree, lot, read, code: errorCodeOf(error), route, file }) }
	}
}

/** The refusal of a failed read: the read and its code, then the route. */
function readFailedOf(params: {
	worktree: string
	lot: string
	read: string
	code: string
	route: RouteKey
	file?: string
}): string {
	const { worktree, lot, read, code, route, file } = params
	return `${fillMessage({ template: GATE_EVIDENCE_TEXTS.readFailed, values: { read, code } })}${fillMessage(
		{
			template: GATE_EVIDENCE_TEXTS[route],
			values: { worktree, lot, file: file ?? '' },
		},
	)}`
}

/** The refusal of a gate config that does not validate, with the file to fix. */
function configInvalidOf(params: {
	worktree: string
	lot: string
	finding: string
	file: string
}): string {
	const { worktree, lot, finding, file } = params
	return `${fillMessage({ template: GATE_EVIDENCE_TEXTS.configInvalid, values: { worktree, finding } })}${fillMessage(
		{
			template: GATE_EVIDENCE_TEXTS.configRoute,
			values: { file, lot },
		},
	)}`
}

/** The error's string `code` (`ENOENT`), else its `name`; never its message. */
function errorCodeOf(error: unknown): string {
	if (typeof error === 'object' && error !== null) {
		const { code, name } = error as { code?: unknown; name?: unknown }
		if (typeof code === 'string') return code
		if (typeof name === 'string') return name
	}
	return GATE_EVIDENCE_CODES.unknown
}

/** The test files the change holds from its lot base; undefined when the base does not resolve; throws when a read fails. */
function changedTestFilesOf(params: {
	worktree: string
	packageJson: PackageJson
}): string[] | undefined {
	const { worktree, packageJson } = params
	const base = resolveTddBase({ root: worktree, packageJson })
	if ('failure' in base) return undefined
	const presence = changedTestCodeOf({ root: worktree, base: base.commit })
	return listChangedTestFiles({ root: worktree, base: base.commit, presence }).map(
		(changed) => changed.file,
	)
}
