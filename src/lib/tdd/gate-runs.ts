/**
 * The gate runs of a lot that did not pass (`tests.json`'s `runs`): one entry per package, tree and kind of gate. A run
 * writes its start before its first step, a failed step the moment it is judged, and its end.
 */
import type { GateRecord } from '../gate-records/gate-records.types.ts'
import type { GateRunEntry, GateRunFacts, GateRunKey } from './gate-runs.types.ts'

/** The runs once `run` starts: unfinished, unless a failure of the same key stands (a start answers nothing). */
export function startedRuns(params: {
	runs: readonly GateRunEntry[]
	run: GateRunKey & GateRunFacts
}): GateRunEntry[] {
	const { runs, run } = params
	if (runs.some((entry) => isSameRun({ entry, run }) && entry.state === 'failed')) return [...runs]
	return [...withoutRun({ runs, run }), { ...run, state: 'unfinished' }]
}

/** The runs once `step` of `run` failed. */
export function failedRuns(params: {
	runs: readonly GateRunEntry[]
	run: GateRunKey & GateRunFacts
	step: string
}): GateRunEntry[] {
	const { runs, run, step } = params
	return [...withoutRun({ runs, run }), { ...run, state: 'failed', step }]
}

/**
 * The runs once the generators of `run` changed the tree to `stateHash`: its start stands for the tree its steps read.
 * `replaced`, the unfinished entry its start took the place of on the first tree, stands there again.
 */
export function movedRuns(params: {
	runs: readonly GateRunEntry[]
	run: GateRunKey & GateRunFacts
	stateHash: string
	replaced: GateRunEntry | undefined
}): GateRunEntry[] {
	const { runs, run, stateHash, replaced } = params
	const left = runs.filter((entry) => !(isSameRun({ entry, run }) && entry.state === 'unfinished'))
	const kept = replaced === undefined ? left : [...left, replaced]
	return startedRuns({ runs: kept, run: { ...run, stateHash } })
}

/**
 * The runs once `run` is on record with `record`. A run with a step failed or not run answers nothing. A green one
 * answers the runs of its own package and tree only: the unfinished ones whatever their kind, and the failed ones of
 * its kind (a full one the fast ones too) written before the run that ran its steps. A replay of a run that is not
 * newer than a failure never answers it.
 *
 * A green one that skipped a step of its list with no reason written did not run that step: it answers nothing, and
 * the entry of its own package, tree and kind says the run is unfinished, naming the step.
 */
export function endedRuns(params: {
	runs: readonly GateRunEntry[]
	run: GateRunKey & GateRunFacts
	record: GateRecord
}): GateRunEntry[] {
	const { runs, run, record } = params
	if (record.steps.some((step) => step.status === 'failed' || step.status === 'not-run'))
		return [...runs]
	const ranSeq = record.reused?.seq ?? record.seq
	const leftOut = record.steps.find(
		(step) => step.status === 'skipped' && step.unwired === true,
	)?.name
	if (leftOut !== undefined)
		return runs.map(function turned(entry): GateRunEntry {
			if (!isSameRun({ entry, run })) return entry
			// as below: a failure that is not older than the run that ran the steps stands
			if (entry.state === 'failed' && entry.seq >= ranSeq) return entry
			return { ...run, state: 'unfinished', leftOut }
		})
	return runs.filter(function stands(entry) {
		if (entry.package !== run.package || entry.stateHash !== run.stateHash) return true
		if (entry.state === 'unfinished') return false
		// a failed step takes the last number given, which the run before it holds: an equal number is not newer
		return (entry.kind === 'full' && run.kind === 'fast') || entry.seq >= ranSeq
	})
}

function withoutRun(params: { runs: readonly GateRunEntry[]; run: GateRunKey }): GateRunEntry[] {
	return params.runs.filter((entry) => !isSameRun({ entry, run: params.run }))
}

/** Whether `entry` is of the package, tree and kind of `run`. */
export function isSameRun(params: { entry: GateRunKey; run: GateRunKey }): boolean {
	const { entry, run } = params
	return (
		entry.package === run.package && entry.stateHash === run.stateHash && entry.kind === run.kind
	)
}
