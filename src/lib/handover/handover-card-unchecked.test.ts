/**
 * The card's rows for the stations whose check could not be made: one per station event holding `unchecked`, in event
 * order, under the usage and reviews rows, and `uncheckedStations` under --json.
 */
import { appendFileSync } from 'node:fs'

import { showArguments } from '../../../test/handover-usage.ts'
import { stationRun } from '../../../test/report-events.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../../test/scratch-checks.constants.ts'
import { createHandoverLot } from '../../../test/step-events-handover.ts'
import { runHandoverShow } from '../../commands/handover.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { HandoverLot } from '../../../test/step-events-handover.types.ts'
import type { LotEvent } from '../events/event.types.ts'

const WIDE_CARD = 400

const NO_TREE = 'the end of run run-before (2026-11-10T09:00:00.000Z) recorded no tree'
const OTHER_LEDGER =
	'the tdd ledger is not the one the end of run run-before (2026-11-10T09:00:00.000Z) read'
const NO_COUNT =
	'the end of run run-before (2026-11-10T09:00:00.000Z) recorded no ledger count; test code changed after it: src/a.test.ts, src/b.test.ts, src/c.test.ts, src/d.test.ts, src/e.test.ts, and 2 more'
const DAMAGED = '1 line(s) of events.jsonl cannot be read, one of them may be the last end'

/** An implementer run whose start and end both could not check. */
const BOTH_PHASES: LotEvent[] = stationRun({
	run: 'run-implement',
	station: 'implementer',
	start: '10:00',
	end: '10:10',
	startFields: { step: 1, unchecked: NO_TREE },
	endFields: { unchecked: OTHER_LEDGER },
})

const IMPLEMENTING = stationRun({
	run: 'run-implement',
	station: 'implementer',
	start: '10:00',
	end: '10:30',
	startFields: { step: 1, unchecked: NO_TREE },
	endFields: { unchecked: NO_COUNT },
})

const REVIEWING = stationRun({
	run: 'run-review',
	station: 'test-reviewer',
	start: '10:10',
	end: '10:20',
	startFields: { step: 1, unchecked: OTHER_LEDGER },
	endFields: { verdict: 'approve' },
})

/** Two runs, one inside the other, in the order their events are written; the review's end checked. */
const INTERLEAVED: LotEvent[] = [IMPLEMENTING[0], REVIEWING[0], REVIEWING[1], IMPLEMENTING[1]]

/** An end whose start line cannot be read: the run has its end alone. */
const END_ALONE: LotEvent[] = stationRun({
	run: 'run-writer',
	station: 'test-writer',
	start: null,
	end: '10:10',
	endFields: { unchecked: DAMAGED },
})

const ALL_CHECKED: LotEvent[] = stationRun({
	run: 'run-implement',
	station: 'implementer',
	start: '10:00',
	end: '10:10',
	startFields: { step: 1 },
})

/** A hand-over lot whose events are `events`, then the lines of `damaged` as they are. */
function lotRecording(params: { events: LotEvent[]; damaged?: string[] }): HandoverLot {
	const lot = createHandoverLot()
	const lines = params.events.map((event) => JSON.stringify({ ...event, lot: lot.lotName }))
	for (const line of [...(params.damaged ?? []), ...lines])
		appendFileSync(lot.eventsFile, `${line}\n`)
	return lot
}

/** The rows the card prints between its usage row and the next rule, as the text a person reads. */
function rowsUnderUsageOf(lot: HandoverLot): string[] {
	const shown = runHandoverShow({ ...showArguments({ lot }), columns: WIDE_CARD })
	const lines = shown.output.split('\n')
	const usage = lines.findIndex((line) => line.startsWith('│ usage'))
	if (usage === -1) return ['no usage row']
	const rest = lines.slice(usage + 1)
	const rule = rest.findIndex((line) => !line.startsWith('│'))
	return rest.slice(0, rule).map((line) => line.replace(/^│ /, '').replace(/\s*│$/, ''))
}

function cardDataOf(lot: HandoverLot): Record<string, unknown> {
	return JSON.parse(runHandoverShow(showArguments({ lot, json: true })).output)
}

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Row = {
	name: string
	events: LotEvent[]
	damaged?: string[]
	rows: string[]
	data: { station: string; phase: string; run: string; reason: string }[]
}

const rows: Row[] = [
	{
		name: 'a start and an end of one run recorded with `unchecked`',
		events: BOTH_PHASES,
		rows: [
			`not checked  implementer start, run run-implement: ${NO_TREE}`,
			`not checked  implementer end, run run-implement: ${OTHER_LEDGER}`,
		],
		data: [
			{ station: 'implementer', phase: 'start', run: 'run-implement', reason: NO_TREE },
			{ station: 'implementer', phase: 'end', run: 'run-implement', reason: OTHER_LEDGER },
		],
	},
	{
		name: 'a review run inside an implementer run, its end checked',
		events: INTERLEAVED,
		rows: [
			'reviews  1 judging end · 1 by hand, before the runner rule',
			`not checked  implementer start, run run-implement: ${NO_TREE}`,
			`not checked  test-reviewer start, run run-review: ${OTHER_LEDGER}`,
			`not checked  implementer end, run run-implement: ${NO_COUNT}`,
		],
		data: [
			{ station: 'implementer', phase: 'start', run: 'run-implement', reason: NO_TREE },
			{ station: 'test-reviewer', phase: 'start', run: 'run-review', reason: OTHER_LEDGER },
			{ station: 'implementer', phase: 'end', run: 'run-implement', reason: NO_COUNT },
		],
	},
	{
		name: 'an end alone beside a damaged line of events.jsonl',
		events: END_ALONE,
		damaged: ['not an event'],
		rows: [`not checked  test-writer end, run run-writer: ${DAMAGED}`],
		data: [{ station: 'test-writer', phase: 'end', run: 'run-writer', reason: DAMAGED }],
	},
]

describe('the card rows of stations not checked', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it.each(rows)('$name -> one row each, in event order, under usage and reviews', (row) => {
		const lot = lotRecording(row)

		expect(rowsUnderUsageOf(lot)).toEqual(row.rows)
	})

	it.each(rows)('$name, --json -> uncheckedStations holds station, phase, run, reason', (row) => {
		const lot = lotRecording(row)

		expect(cardDataOf(lot).uncheckedStations).toEqual(row.data)
	})

	// guard: green at the base too
	it('every station event checked -> no row under usage, no uncheckedStations key', () => {
		const lot = lotRecording({ events: ALL_CHECKED })

		expect({
			rows: rowsUnderUsageOf(lot),
			keys: Object.keys(cardDataOf(lot)),
		}).toEqual({ rows: [], keys: expect.not.arrayContaining(['uncheckedStations']) })
	})
})
