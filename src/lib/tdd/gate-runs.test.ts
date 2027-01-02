/** Which entries of `tests.json`'s `runs` a gate run on record answers. */
import { gateRecordOf } from '../../../test/gate-record-fixtures.ts'
import { endedRuns } from './gate-runs.ts'

import { describe, expect, it } from 'vitest'

import type { GateMode } from '../gate/gate.types.ts'
import type { GateRunEntry, GateRunKind } from './gate-runs.types.ts'

const HEAD = 'a'.repeat(40)
const TREE = '1'.repeat(64)
const OTHER_TREE = '2'.repeat(64)

/** A failed entry of the run numbered `seq`, on `TREE` unless another tree is given. */
function failedEntry(params: {
	packagePath?: string
	kind: GateRunKind
	seq: number
	stateHash?: string
}): GateRunEntry {
	return {
		package: params.packagePath ?? '',
		stateHash: params.stateHash ?? TREE,
		kind: params.kind,
		state: 'failed',
		step: 'suite',
		seq: params.seq,
		at: `T${params.seq}`,
		head: HEAD,
	}
}

/** A green run on `TREE`: its package, and the record it wrote (`replayOf`: the number of the run it replayed). */
function greenRun(params: {
	packagePath?: string
	mode: GateMode
	seq: number
	replayOf?: number
}) {
	const { mode, seq, replayOf } = params
	const record = gateRecordOf({
		mode,
		seq,
		at: `T${seq}`,
		head: HEAD,
		stateHash: TREE,
		steps: [{ name: 'suite', status: 'passed', counts: {} }],
		...(replayOf !== undefined && { reused: { seq: replayOf, at: `T${replayOf}`, head: HEAD } }),
	})
	const kind: GateRunKind = mode === 'fast' ? 'fast' : 'full'
	return {
		run: {
			package: params.packagePath ?? '',
			stateHash: TREE,
			kind,
			seq,
			at: record.at,
			head: HEAD,
		},
		record,
	}
}

const ENDED_CASES = {
	'`endedRuns`, a green fast run, or a replay of a full run older than the failure, after a failed full one -> the full entry stays':
		{
			runs: [failedEntry({ kind: 'full', seq: 5 })],
			greenRuns: [
				greenRun({ mode: 'fast', seq: 6 }),
				greenRun({ mode: 'full', seq: 7, replayOf: 4 }),
				// a failed step takes the last number given: the run replayed here bears the failure's own
				greenRun({ mode: 'full', seq: 7, replayOf: 5 }),
				// a replay of a run newer than the failure answers it
				greenRun({ mode: 'full', seq: 7, replayOf: 6 }),
			],
			expected: [
				[failedEntry({ kind: 'full', seq: 5 })],
				[failedEntry({ kind: 'full', seq: 5 })],
				[failedEntry({ kind: 'full', seq: 5 })],
				[],
			],
		},
	'`endedRuns`, a green full run (a release one too) -> the failed entries of its package and tree go, fast and full':
		{
			runs: [
				failedEntry({ kind: 'fast', seq: 3 }),
				failedEntry({ kind: 'full', seq: 5 }),
				failedEntry({ kind: 'full', seq: 2, stateHash: OTHER_TREE }),
			],
			greenRuns: [greenRun({ mode: 'full', seq: 6 }), greenRun({ mode: 'release', seq: 6 })],
			expected: [
				[failedEntry({ kind: 'full', seq: 2, stateHash: OTHER_TREE })],
				[failedEntry({ kind: 'full', seq: 2, stateHash: OTHER_TREE })],
			],
		},
	'`endedRuns`, `packages/a` failed, then `packages/b` green on the same tree -> the entry of `packages/a` stays':
		{
			runs: [
				failedEntry({ packagePath: 'packages/a', kind: 'full', seq: 5 }),
				failedEntry({ packagePath: 'packages/b', kind: 'full', seq: 6 }),
			],
			greenRuns: [greenRun({ packagePath: 'packages/b', mode: 'full', seq: 7 })],
			expected: [[failedEntry({ packagePath: 'packages/a', kind: 'full', seq: 5 })]],
		},
}

describe('endedRuns', () => {
	it.each(Object.entries(ENDED_CASES))('%s', (_title, { runs, greenRuns, expected }) => {
		expect(greenRuns.map((green) => endedRuns({ runs, ...green }))).toEqual(expected)
	})
})
