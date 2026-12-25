/**
 * What `dialecte gate` and `dialecte contrib` share around their records: the line naming the record that answers a
 * run, the steps that record holds as results, and the record of a run, drafted only for the tree its steps
 * judged.
 */

import { textOf } from '../print/print.ts'
import { treeMovedLineOf } from '../store/tree-moved.ts'
import { originOfRecord } from './check-store.ts'
import { RECORD_REUSED_LINE, SHORT_SHA_LENGTH } from './gate-records.constants.ts'
import { draftGateRecord } from './gate-records.ts'

import type { GateStep } from '../gate/gate-config.types.ts'
import type { StepResult } from '../gate/gate.types.ts'
import type {
	CheckKey,
	DraftedGateRecord,
	GateRecord,
	GateRecordMode,
	RecordedStep,
} from './gate-records.types.ts'

/**
 * `reused: <command> green on this tree at <time> (HEAD <short>)`, naming the run that checked: escaped here, it
 * quotes a record's values and a live output keeps colours.
 */
export function renderReuseLine(params: { command: string; record: GateRecord }): string {
	const { at, head } = originOfRecord(params.record)
	return textOf([
		RECORD_REUSED_LINE.replace('{command}', params.command)
			.replace('{at}', at)
			.replace('{head}', head.slice(0, SHORT_SHA_LENGTH)),
	])
}

/**
 * The steps of a reused record as results, but those named in `leftOut` (a step this run made its own): each with
 * its configured step when `steps` holds one of its name, else a step of that name with no command. A scoped
 * step's selection, a failed or flaky step's failing files, keys and cases, a test step's mark, selects and ran keys,
 * and the heavy mark are the record's (`heavy` stays
 * outside the key, so the record says it).
 */
export function reusedResults(params: {
	record: GateRecord
	steps: readonly GateStep[]
	leftOut?: readonly string[]
}): StepResult[] {
	const leftOut = params.leftOut ?? []
	return params.record.steps
		.filter((step) => !leftOut.includes(step.name))
		.map(function resultOf(recorded: RecordedStep): StepResult {
			const { heavy: _configuredHeavy, ...configured } = params.steps.find(
				(step) => step.name === recorded.name,
			) ?? { name: recorded.name, run: '' }
			return {
				step: { ...configured, ...(recorded.heavy && { heavy: true }) },
				status: recorded.status,
				counts: recorded.counts,
				restored: [],
				...(recorded.note && { note: recorded.note }),
				...(recorded.reason && { reason: recorded.reason }),
				...(recorded.unwired && { unwired: true as const }),
				...(recorded.optedOut !== undefined && { optedOut: recorded.optedOut }),
				...(recorded.selection && { selection: recorded.selection }),
				...(recorded.failing && { failing: recorded.failing }),
				...(recorded.failingKeys && { failingKeys: recorded.failingKeys }),
				...(recorded.failingCases && { failingCases: recorded.failingCases }),
				...(recorded.testStep && { testStep: true as const }),
				...(recorded.selects && { selects: recorded.selects }),
				...(recorded.skipsFiles && { skipsFiles: recorded.skipsFiles }),
				...(recorded.projects && { projects: recorded.projects }),
				...(recorded.ranFiles && { ranFiles: recorded.ranFiles }),
			}
		})
}

/**
 * Drafts the record of a run with the key of what it checked, before the sequence hold. A state changed while the
 * steps ran (a step edited a tracked or working file) was not the tree they checked: nothing is drafted for it, as for
 * the commit hook (which compares the tree only), and the answer carries the tree-moved line (the run exits 1). Another
 * part of the key moving (an install, a rebuilt dependency) leaves the tree where it was: the run is recorded. Answers
 * the draft (none for a run refused at the hygiene, or whose tree moved) and that line.
 */
export function draftCheckedRun(params: {
	root: string
	mode: Exclude<GateRecordMode, 'hook'>
	/** What ran, as the tree-moved line names it (`gate --fast`, `contrib`). */
	verb: string
	results: StepResult[]
	/** The key before the steps; undefined when the run stopped before them. */
	keyBefore: CheckKey | undefined
	keyAfter: CheckKey
	/** The record that answered the run instead of its steps. */
	reused?: GateRecord
	/** The gate base the run resolved for its scoped steps; absent without one. */
	base?: GateRecord['base']
	/** How long the machine slept during the run, when it did. */
	sleptMs?: number
	/** What each configured step ran as (`hashGateStep`), by name; a reused run keeps the answering record's instead. */
	stepHashes?: ReadonlyMap<string, string>
}): { drafted: DraftedGateRecord | undefined; movedLine: string | undefined } {
	const { keyBefore, keyAfter } = params
	if (keyBefore !== undefined && keyBefore.tree !== keyAfter.tree)
		return {
			drafted: undefined,
			movedLine: treeMovedLineOf({ verb: params.verb, start: keyBefore.tree, now: keyAfter.tree }),
		}
	const stepHashes = params.reused ? stepHashesOf(params.reused) : params.stepHashes
	const drafted = draftGateRecord({
		root: params.root,
		mode: params.mode,
		results: params.results,
		key: keyAfter,
		...(params.reused && { reused: originOfRecord(params.reused) }),
		...(params.base && { base: params.base }),
		...(params.sleptMs !== undefined && { sleptMs: params.sleptMs }),
		...(stepHashes && { stepHashes }),
	})
	return { drafted, movedLine: undefined }
}

/** The step hashes a record holds, by step name. */
function stepHashesOf(record: GateRecord): ReadonlyMap<string, string> {
	return new Map(
		record.steps.flatMap((step) => (step.stepHash ? [[step.name, step.stepHash] as const] : [])),
	)
}
