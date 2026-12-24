/** `lotState` of a lot reopened after its land (RW-1 design 3.1): the latest reopen or ready transition decides. */
import {
	REOPEN_TIME,
	SECOND_REOPEN_REASON,
	SECOND_TIME,
	START_TIME,
	THIRD_TIME,
} from '../../../test/reopen-lot.constants.ts'
import {
	reopenedReportOf,
	reopenTransitionOf,
	readyMarkTransitionOf,
	stateInputOf,
} from '../../../test/reopen-lot.ts'
import { questionTransitionOf, transitionOf } from '../../../test/store-records.ts'
import { lotState } from './lot-state.ts'

import { describe, expect, it } from 'vitest'

import type { LotStatusReopened } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { StoreEntry } from '../handover/handover.types.ts'
import type { LotStateName, Transition } from './store.types.ts'

const START = transitionOf({ seq: 1, kind: 'start', at: START_TIME })
const REOPEN = reopenTransitionOf({ seq: 2, at: REOPEN_TIME, round: 1 })
const READY_MARK = readyMarkTransitionOf({ seq: 3, at: SECOND_TIME })
const SECOND_REOPEN = reopenTransitionOf({
	seq: 4,
	at: THIRD_TIME,
	round: 2,
	reason: SECOND_REOPEN_REASON,
})
const BRIEF = transitionOf({ seq: 3, kind: 'brief', at: SECOND_TIME })
const STOP = transitionOf({
	seq: 3,
	state: 'canceled',
	kind: 'stop',
	at: SECOND_TIME,
})
const QUESTION = {
	...questionTransitionOf({ seq: 3, number: 1 }),
	at: SECOND_TIME,
}

type Row = {
	name: string
	transitions: Transition[]
	entry?: StoreEntry['state']
	landed?: { tip: string }
	state: LotStateName
	since: string
	/** The `reopened` key: the report; null when the key is absent; undefined when the row does not say. */
	reopened?: LotStatusReopened | null
}

const ROWS: Row[] = [
	{
		name: 'S1: entry pending, start then reopen -> working since the reopen, reopened reported',
		transitions: [START, REOPEN],
		entry: 'pending',
		state: 'working',
		since: REOPEN_TIME,
		reopened: reopenedReportOf(REOPEN),
	},
	{
		name: 'S2: entry pending, reopen then a brief -> working, reopened kept, since the brief',
		transitions: [START, REOPEN, BRIEF],
		entry: 'pending',
		state: 'working',
		since: SECOND_TIME,
		reopened: reopenedReportOf(REOPEN),
	},
	{
		name: 'S3: entry pending, reopen then a ready mark -> ready, no reopened key',
		transitions: [START, REOPEN, READY_MARK],
		entry: 'pending',
		state: 'ready',
		since: SECOND_TIME,
		reopened: null,
	},
	{
		name: 'S4: entry pending, reopen, ready mark, reopen -> working, the second reopen reported',
		transitions: [START, REOPEN, READY_MARK, SECOND_REOPEN],
		entry: 'pending',
		state: 'working',
		since: THIRD_TIME,
		reopened: reopenedReportOf(SECOND_REOPEN),
	},
	{
		name: 'S5: entry committed, reopen -> committed',
		transitions: [START, REOPEN],
		entry: 'committed',
		state: 'committed',
		since: REOPEN_TIME,
		reopened: null,
	},
	{
		name: 'S6: landed fact given, reopen -> committed',
		transitions: [START, REOPEN],
		landed: { tip: 'b'.repeat(40) },
		state: 'committed',
		since: REOPEN_TIME,
		reopened: null,
	},
	{
		name: 'S7: reopen then stop -> canceled',
		transitions: [START, REOPEN, STOP],
		state: 'canceled',
		since: SECOND_TIME,
		reopened: null,
	},
	{
		name: 'S8: entry pending, reopen then a question -> input-required',
		transitions: [START, REOPEN, QUESTION],
		entry: 'pending',
		state: 'input-required',
		since: SECOND_TIME,
		reopened: null,
	},
	{
		name: 'S9: entry pending, a start only -> ready, no reopened key',
		transitions: [START],
		entry: 'pending',
		state: 'ready',
		since: START_TIME,
		reopened: null,
	},
	{
		name: 'S10: no registry entry, start then reopen -> working, reopened reported',
		transitions: [START, REOPEN],
		state: 'working',
		since: REOPEN_TIME,
		reopened: reopenedReportOf(REOPEN),
	},
]

describe('lotState: a lot reopened after its land', () => {
	it.each(ROWS)('$name', ({ transitions, entry, landed, state, since, reopened }) => {
		const report = lotState(stateInputOf({ transitions, entry, landed }))

		expect({
			state: report.state,
			since: report.since,
			...(reopened !== undefined && { reopened: report.reopened ?? null }),
		}).toEqual({ state, since, ...(reopened !== undefined && { reopened }) })
	})
})
