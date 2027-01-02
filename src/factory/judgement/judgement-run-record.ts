/**
 * The record of one judgement run: its body as counts, hashes, model names and fixed words, and the write of one
 * record to the local stream of the month the run started in.
 */
import { randomBytes } from 'node:crypto'

import { appendRecord } from '../records/append-record.ts'
import { composeRecord } from '../records/compose-record.ts'
import { JUDGEMENT_RUN_KIND, RECORD_KINDS } from '../records/kinds/record-kinds.constants.ts'
import { streamOf } from '../records/read-stream.ts'
import { REFUSAL_WHYS } from '../records/records.constants.ts'
import { recordStampOf } from '../records/ulid.ts'
import {
	MODEL_NAME_PATTERN,
	RUN_RECORD_AUTHOR,
	RUN_RECORD_TEXT_LABEL,
	WITHHELD_MODEL,
} from './judgement.constants.ts'

import type { RecordFault } from '../records/records.types.ts'
import type { RunObservation } from '../runner/runner.types.ts'
import type {
	JudgementRunBody,
	KeepRunParams,
	KeepRunResult,
} from './judgement-run-record.types.ts'
import type {
	JudgementEnd,
	JudgementKind,
	JudgementSubject,
	JudgementTree,
} from './judgement.types.ts'

/** The body of a run: with its end once it has one, a model name of another form as `withheld`. Pure. */
export function judgementRunBodyOf(params: {
	kind: JudgementKind
	subject: JudgementSubject
	tree: JudgementTree
	observation: RunObservation
	end?: JudgementEnd
}): JudgementRunBody {
	const { kind, subject, tree, observation, end } = params
	const { setModel } = observation
	return {
		judgement: kind.name,
		kindHash: kind.hash,
		side: kind.side,
		inputs: [
			{ what: 'file', hash: subject.hash },
			{ what: 'head', hash: tree.head, ...(tree.changed && { changed: true }) },
		],
		askedTier: observation.askedTier,
		...(setModel !== undefined && { setModel: recordedModelOf(setModel) }),
		...(end !== undefined && { end: recordedEndOf({ end, observation }) }),
	}
}

/**
 * One record in the stream of the start's month, else of `now`; it replaces `start` when given. A write that fails
 * is tried once more under the same id: an interrupt of the terminal also ends the git child of the store.
 */
export function keepJudgementRun(params: KeepRunParams & { now?: Date }): KeepRunResult {
	const { root, body, start, now = new Date() } = params
	const month = start?.month ?? now.toISOString().slice(0, 'yyyy-mm'.length)
	const subject = { kind: 'runs', id: month } as const
	const stamp = recordStampOf({ at: now, random: randomBytes(10) })
	// a local record's texts are never asked about; were the kind ever shared, nothing would pass unseen
	const checks = { text: () => RUN_RECORD_TEXT_LABEL, path: () => RUN_RECORD_TEXT_LABEL }
	const repositories = { own: undefined, visibilityOf: () => undefined }
	function compose() {
		return composeRecord({
			draft: {
				stamp,
				kind: JUDGEMENT_RUN_KIND,
				subject,
				author: RUN_RECORD_AUTHOR,
				parents: [],
				supersedes: start === undefined ? [] : [start.id],
				body,
			},
			registry: RECORD_KINDS,
			checks,
			repositories,
		})
	}
	function append() {
		return appendRecord({
			root,
			stream: streamOf({ subject }),
			kind: JUDGEMENT_RUN_KIND,
			registry: RECORD_KINDS,
			checks,
			repositories,
			compose,
		})
	}
	let appended = append()
	if (!appended.ok) appended = append()
	if (appended.ok || isAlreadyKept(appended.faults)) return { id: stamp.id, month }
	return { faults: appended.faults.map(({ field, why }) => `${field}: ${why}`) }
}

/** Whether the store refuses the id as already in the stream: the first try did write. */
function isAlreadyKept(faults: readonly RecordFault[]): boolean {
	return faults.some(({ field, why }) => field === 'id' && why === REFUSAL_WHYS.alreadyInStream)
}

function recordedModelOf(name: string): string {
	return MODEL_NAME_PATTERN.test(name) ? name : WITHHELD_MODEL
}

function recordedEndOf(params: {
	end: JudgementEnd
	observation: RunObservation
}): NonNullable<JudgementRunBody['end']> {
	const { end, observation } = params
	const isCut = end.state === 'failed' && end.outcome.kind !== 'ended'
	return {
		state: end.state,
		...(end.state === 'failed' && { outcome: end.outcome.kind }),
		servedModels: [...new Set(observation.servedModels.map(recordedModelOf))],
		tokens: { ...observation.tokens },
		// a turn that did not end by itself was cut: what the agent reports for it, zeros included, is not its count
		exactness: observation.partial || isCut ? 'atLeast' : 'exact',
	}
}
