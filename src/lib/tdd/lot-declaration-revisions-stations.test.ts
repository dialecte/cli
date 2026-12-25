/**
 * `readRevisions` and the stations that run after a revision (STP-1 R-3): a revision verified by its own test-writer
 * run stays verified after a later station of each kind, after its own run's end recorded after the line, and after a
 * second end of that run (`pairRuns` keeps the first end).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { eventOf, stationRun, timeOf } from '../../../test/report-events.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { readRevisions } from './lot-declaration.ts'

import { describe, expect, it } from 'vitest'

import type { LotEvent } from '../events/event.types.ts'

const CASE = 'src/a.test.ts::add > one plus two → three'
const REASON = 'the assertion named the wrong total'
const OWN_RUN = 'run-test-writer-1'

/** The revision's own test-writer run: 09:00 to 09:30. */
const OWN_STATIONS = stationRun({
	run: OWN_RUN,
	station: 'test-writer',
	start: '09:00',
	end: '09:30',
	startFields: { step: 1 },
	endFields: { step: 1 },
})

/** What a row holds: the events after the own run, and the time the revision line was written at. */
type Row = { title: string; events: LotEvent[]; lineAt: string }

/** The run of `station` from `start` to `end` (the end left out when it is `null`), on step 1. */
function laterRun(params: {
	run: string
	station: string
	start: string
	end: string | null
}): LotEvent[] {
	return stationRun({
		run: params.run,
		station: params.station,
		start: params.start,
		end: params.end,
		startFields: { step: 1 },
		endFields: { step: 1 },
	})
}

/**
 * A lot folder and package root of a lot whose test-writer run made the revision line at `lineAt` and whose events file
 * holds `events`; the declaration names the case revised.
 */
function lotOf(params: { events: LotEvent[]; lineAt: string }): {
	root: string
	lotFolder: string
} {
	const root = temporaryFolder('dialecte-revisions-root-')
	const lotFolder = temporaryFolder('dialecte-revisions-lot-')
	mkdirSync(join(root, '.dialecte'), { recursive: true })
	writeFileSync(
		join(root, '.dialecte', 'lot.json'),
		JSON.stringify({ revised: [{ case: CASE, reason: REASON }] }),
	)
	const line = {
		entry: CASE,
		reason: REASON,
		at: timeOf(params.lineAt),
		station: { start: timeOf('09:00') },
	}
	writeFileSync(join(lotFolder, STORE_FILES.revisions), `${JSON.stringify(line)}\n`)
	writeFileSync(
		join(lotFolder, STORE_FILES.events),
		params.events.map((event) => `${JSON.stringify(event)}\n`).join(''),
	)
	return { root, lotFolder }
}

const ROWS: Row[] = [
	{
		title: 'R-3: no later station, the line inside its run → verified',
		events: [...OWN_STATIONS],
		lineAt: '09:10',
	},
	{
		title: 'R-3: a later reviewer run → still verified',
		events: [
			...OWN_STATIONS,
			...laterRun({ run: 'run-reviewer-1', station: 'reviewer', start: '10:00', end: '10:10' }),
		],
		lineAt: '09:10',
	},
	{
		title: 'R-3: a later test-reviewer run → still verified',
		events: [
			...OWN_STATIONS,
			...laterRun({
				run: 'run-test-reviewer-1',
				station: 'test-reviewer',
				start: '10:00',
				end: '10:10',
			}),
		],
		lineAt: '09:10',
	},
	{
		title: 'R-3: a later implementer run → still verified',
		events: [
			...OWN_STATIONS,
			...laterRun({
				run: 'run-implementer-1',
				station: 'implementer',
				start: '10:00',
				end: '10:10',
			}),
		],
		lineAt: '09:10',
	},
	{
		title: 'R-3: a later fixer run → still verified',
		events: [
			...OWN_STATIONS,
			...laterRun({ run: 'run-fixer-1', station: 'fixer', start: '10:00', end: '10:10' }),
		],
		lineAt: '09:10',
	},
	{
		title: 'R-3: a later test-writer run, still open → still verified',
		events: [
			...OWN_STATIONS,
			...laterRun({ run: 'run-test-writer-2', station: 'test-writer', start: '10:00', end: null }),
		],
		lineAt: '09:10',
	},
	{
		title: "R-3: its own run's end recorded after the line, an hour later → still verified",
		events: [
			...laterRun({ run: OWN_RUN, station: 'test-writer', start: '09:00', end: null }),
			eventOf({
				id: `ev-${OWN_RUN}-end`,
				at: timeOf('10:10'),
				kind: 'station.end',
				run: OWN_RUN,
				station: 'test-writer',
				step: 1,
			}),
		],
		lineAt: '09:10',
	},
	{
		title:
			'R-3: a second end of its own run, recorded later → still verified (the first end is kept)',
		events: [
			...OWN_STATIONS,
			eventOf({
				id: `ev-${OWN_RUN}-end-again`,
				at: timeOf('11:00'),
				kind: 'station.end',
				run: OWN_RUN,
				station: 'test-writer',
				step: 1,
			}),
		],
		lineAt: '09:10',
	},
]

describe('readRevisions after a revision, whatever station runs next', () => {
	// whole titles, written out: a `$title` template is cut by vitest (CID-1)
	for (const { title, events, lineAt } of ROWS)
		it(title, () => {
			const { root, lotFolder } = lotOf({ events, lineAt })

			expect(readRevisions({ root, lotFolder })).toEqual([{ case: CASE, reason: REASON }])
		})
})
