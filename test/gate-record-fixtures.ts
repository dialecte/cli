/**
 * Gate records for tests, by the class of their write: a record written where a hold reads takes its number from that
 * repository's counter (`recordGateOf`, `writeRecordOf`, `storeRecordOf`); a row needing chosen numbers sets the
 * counter itself (`writeGateCounter`); a record no hold ever reads is numbered from its time (`gateRecordOf`).
 */
import { join } from 'node:path'

import { storeCheckRecord } from '../src/lib/gate-records/check-store.ts'
import {
	draftGateRecord,
	gateRecordPathsOf,
	writeGateRecord,
} from '../src/lib/gate-records/gate-records.ts'
import { GATE_SEQUENCE_FILE } from '../src/lib/gate-records/gate-sequence.constants.ts'
import {
	nextGateSeq,
	resolveGateStore,
	withGateSequence,
} from '../src/lib/gate-records/gate-sequence.ts'
import { runningJudge } from '../src/lib/judge/running-judge.ts'
import { replaceWhole } from '../src/lib/store/publish.ts'
import { DEFAULT_AT, TIME_LABEL } from './gate-record-fixtures.constants.ts'

import { expect } from 'vitest'

import type { GateRecord, RecordOrigin } from '../src/lib/gate-records/gate-records.types.ts'
import type {
	GateStore,
	HeldGateSequence,
	Synchronous,
} from '../src/lib/gate-records/gate-sequence.types.ts'
import type { Judge } from '../src/lib/judge/judge.types.ts'

/**
 * The number a record no hold reads takes from its time: `n` for a `T<n>` label, else the time in milliseconds.
 * Throws on a text that is neither (a fixture error).
 */
export function seqFromAt(at: string): number {
	const label = TIME_LABEL.exec(at)
	if (label) return Number(label[1])
	const milliseconds = Date.parse(at)
	if (!Number.isSafeInteger(milliseconds)) throw new Error(`no time to number: ${at}`)
	return milliseconds
}

/**
 * A gate record with defaults, numbered from its time unless `seq` is given: for record values handed to the fold and
 * reader units, and for files in plain folders no hold reads.
 */
export function gateRecordOf(overrides: Partial<GateRecord> = {}): GateRecord {
	const at = overrides.at ?? DEFAULT_AT
	return {
		mode: 'fast',
		at,
		head: 'a'.repeat(40),
		stateHash: 'h',
		steps: [],
		seq: seqFromAt(at),
		...overrides,
	}
}

/** The origin of a run of time `at` and HEAD `head`, numbered from its time. */
export function originOf(at: string, head: string): RecordOrigin {
	return { at, head, seq: seqFromAt(at) }
}

/** The origin of a record read from a run: its time, HEAD, number and the judge it names, if any. */
export function originOfRun(record: GateRecord): RecordOrigin {
	return {
		at: record.at,
		head: record.head,
		seq: record.seq,
		...('judge' in record && { judge: record.judge }),
	}
}

/** Any record origin: a time, a full or short sha, a number, and the running judge. */
export function anyRecordOrigin(): RecordOrigin & { judge: Judge } {
	return {
		judge: runningJudge(),
		at: expect.any(String),
		head: expect.stringMatching(/^[0-9a-f]+$/),
		seq: expect.any(Number),
	}
}

/**
 * Holds the gate sequence of the repository `root` is in (or of the given `checkStore`, or of a plain folder standing
 * as a common dir) and answers
 * `run(held)`; throws on a refusal (a fixture error).
 */
export function withHeldSequence<T extends Synchronous>(
	place: { root: string; checkStore?: string } | { commonDir: string },
	run: (held: HeldGateSequence) => T,
): T {
	const store = storeOf(place)
	const hold = withGateSequence({ store, run })
	if ('refused' in hold) throw new Error(`gate sequence refused: ${hold.refused}`)
	return hold.ran
}

/** The store of a place: the repository's own (or a given check store), or a plain folder's. */
function storeOf(place: { root: string; checkStore?: string } | { commonDir: string }): GateStore {
	if ('commonDir' in place) return { commonDir: place.commonDir, rehearsal: false }
	const store = resolveGateStore({ ...place, lotWorktree: false })
	if ('refused' in store) throw new Error(`gate store refused: ${store.refused}`)
	return store
}

/** A gate run's record, drafted then written under the repository's hold, as the gate writes one. */
export function recordGateOf(
	params: Parameters<typeof draftGateRecord>[0],
): GateRecord | undefined {
	const drafted = draftGateRecord(params)
	if (drafted === undefined) return undefined
	const paths = gateRecordPathsOf(params.root)
	return withHeldSequence({ root: params.root }, (held) =>
		writeGateRecord({ held, paths, ...drafted }),
	)
}

/**
 * `record` numbered by the repository's counter and written whole at its mode's record file of `root`, and into the
 * store when `stored`, in one hold; the fields not given take `gateRecordOf`'s defaults. Answers the record written.
 */
export function writeRecordOf(params: {
	root: string
	record: Partial<GateRecord>
	stored?: boolean
}): GateRecord {
	const paths = gateRecordPathsOf(params.root)
	return withHeldSequence({ root: params.root }, (held) => {
		const record = { ...gateRecordOf(params.record), seq: nextGateSeq(held) }
		replaceWhole({ path: paths[record.mode], text: `${JSON.stringify(record, null, 2)}\n` })
		if (params.stored) storeCheckRecord({ held, record })
		return record
	})
}

/**
 * `record` numbered by the counter of the store `resolveGateStore` names for `root` (and `checkStore`), and stored
 * there under its hold. Answers the record stored.
 */
export function storeRecordOf(params: {
	root: string
	/** A record of any number, or none: the counter's next replaces it. */
	record: Omit<GateRecord, 'seq'> & { seq?: number }
	checkStore?: string
}): GateRecord {
	const place = {
		root: params.root,
		...(params.checkStore !== undefined && { checkStore: params.checkStore }),
	}
	return withHeldSequence(place, (held) => {
		const record = { ...params.record, seq: nextGateSeq(held) }
		storeCheckRecord({ held, record })
		return record
	})
}

/** The counter of the store in `commonDir` set to `value`, as the cli writes it: for rows that choose their numbers. */
export function writeGateCounter(params: { commonDir: string; value: number }): void {
	replaceWhole({ path: join(params.commonDir, GATE_SEQUENCE_FILE), text: String(params.value) })
}
