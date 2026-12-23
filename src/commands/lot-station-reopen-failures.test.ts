/**
 * `dialecte lot station <lot> start ... --reopen` refused or failed after the reopen was decided (RW-1 design 3.3,
 * 3.5, 3.7): ST-1's kind guard and the running edit station still come first (no transition written); a records
 * folder that cannot be written fails the reopen (exit 1, no event) or the start after it (the transition kept); the
 * host's refusal to take an approved head out of the queue refuses the reopen (exit 1), a change request merged on the
 * host refuses it (exit 2); nothing is written by either.
 */
import { appendFileSync, chmodSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { writeApproval } from '../../test/reopen-lot-rounds.ts'
import { LANDED_NUMBER, VERB_NOW } from '../../test/reopen-lot.constants.ts'
import { reopenHost, reopenableLot, startIn } from '../../test/reopen-lot.ts'
import {
	NEW_TEST_FILE,
	NEW_TEST_TEXT,
	OPEN_EDIT_AT,
	OPEN_EDIT_RUN,
	STATION_VERB_TEXT,
} from '../../test/reopen-station.constants.ts'
import {
	approvedQueuedHost,
	recordsOf,
	refusedCase,
	reopenWords,
	startRunOf,
} from '../../test/reopen-station.ts'
import { eventOf } from '../../test/report-events.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { STEP_EVENTS_CLI } from '../../test/station-records-workspace.constants.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { REOPEN_LINES } from '../lib/store/reopen-lot.constants.ts'
import { RUNNING_EDIT_REFUSAL } from '../lib/store/running-edit-refusal.constants.ts'
import {
	STATION_FILE_KIND_WORDS,
	STATION_KIND_LINES,
} from '../lib/store/station-kind-refusal.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ReadyLot } from '../../test/landed-status-lot.types.ts'
import type { OutputLine } from '../../test/reopen-station.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Case = { observed: unknown; expected: unknown }

type Row = { name: string; run: () => Case }

/** The lines of ST-1's refusal of a test-writer start after the test-reviewer end `lot` holds, for the new test file. */
function kindLinesOf(lot: ReadyLot): OutputLine[] {
	const end = recordsOf(lot)
		.events.filter((event) => event.kind === 'station.end')
		.at(-1) as unknown as { run: string; at: string; stateTree?: string }
	if (end.stateTree === undefined) throw new Error('the test-reviewer end recorded no stateTree')
	const values = { verb: STATION_VERB_TEXT, station: 'test-writer', lot: LOT_NAME }
	return [
		{ template: STATION_KIND_LINES.head, values: { ...values, run: end.run, at: end.at } },
		{
			template: STATION_KIND_LINES.file,
			values: { kind: STATION_FILE_KIND_WORDS.test, file: NEW_TEST_FILE },
		},
		{ template: STATION_KIND_LINES.route, values: { station: 'test-writer', tree: end.stateTree } },
	]
}

/** The first words of the error `write` throws (the system's `CODE: reason`, before its syscall and path). */
function errorTextOf(write: () => void): string {
	try {
		write()
	} catch (error) {
		return (error as Error).message.split(',')[0]
	}
	throw new Error('the write into the read-only folder did not fail')
}

const ROWS: Row[] = [
	{
		name: "X11: a test-reviewer start and end, then a new src/b.test.ts, test-writer --reopen -> exit 2, ST-1's lines, no transition, the lot reads ready",
		run: function kindGuardComesFirst() {
			const lot = reopenableLot()
			return refusedCase({
				lot,
				words: reopenWords(),
				lines: () => kindLinesOf(lot),
				state: 'ready',
				host: { recording: approvedQueuedHost({ lot }), calls: [] },
				before: function anchorEndAndNewTestFile() {
					startIn({ lot, words: ['start', 'test-reviewer', '--step', '1'], now: VERB_NOW })
					const run = String(startRunOf(lot))
					startIn({
						lot,
						words: ['end', 'test-reviewer', '--run', run, '--verdict', 'approve'],
						now: VERB_NOW,
					})
					writeFiles({ root: lot.worktree, files: { [NEW_TEST_FILE]: NEW_TEST_TEXT } })
				},
			})
		},
	},
	{
		name: 'X12: an open test-writer start (the 0686 shape), implementer --reopen -> exit 2, the running-edit line, no transition',
		run: function runningEditComesFirst() {
			const lot = reopenableLot()
			return refusedCase({
				lot,
				words: reopenWords({ station: 'implementer' }),
				lines: [
					{
						template: RUNNING_EDIT_REFUSAL,
						values: {
							verb: STATION_VERB_TEXT,
							station: 'test-writer',
							lot: LOT_NAME,
							run: OPEN_EDIT_RUN,
							at: OPEN_EDIT_AT,
						},
					},
				],
				state: 'ready',
				host: { recording: approvedQueuedHost({ lot }), calls: [] },
				before: function openTestWriterStart() {
					appendFileSync(
						join(lot.lotFolder, STORE_FILES.events),
						`${JSON.stringify(
							eventOf({
								id: OPEN_EDIT_RUN,
								at: OPEN_EDIT_AT,
								kind: 'station.start',
								lot: LOT_NAME,
								run: OPEN_EDIT_RUN,
								station: 'test-writer',
								step: 1,
								worktreeCli: STEP_EVENTS_CLI,
							}),
						)}\n`,
					)
				},
			})
		},
	},
	{
		name: "X16: the landed head approved, change request #7 queued, the host refuses the draft call, O1's start -> exit 1, the queueRefused line naming the reason, no event, no transition",
		run: function hostRefusesTheDequeue() {
			const lot = reopenableLot()
			return refusedCase({
				lot,
				words: reopenWords(),
				exitCode: 1,
				lines: [
					{
						template: REOPEN_LINES.queueRefused,
						values: { number: String(LANDED_NUMBER), reason: 'denied' },
					},
				],
				state: 'ready',
				host: {
					recording: approvedQueuedHost({ lot, refusals: { draftChangeRequest: 'denied' } }),
					calls: [`read ${LANDED_NUMBER}`, 'draftChangeRequest refused'],
				},
			})
		},
	},
	{
		name: "X16b: the landed head approved, the host refuses the read of change request #7, O1's start -> exit 1, the queueRefused line naming the reason, no draft call, no event, no transition",
		run: function hostRefusesTheRead() {
			const lot = reopenableLot()
			return refusedCase({
				lot,
				words: reopenWords(),
				exitCode: 1,
				lines: [
					{
						template: REOPEN_LINES.queueRefused,
						values: { number: String(LANDED_NUMBER), reason: 'unreadable' },
					},
				],
				state: 'ready',
				host: {
					recording: approvedQueuedHost({ lot, refusals: { readChangeRequest: 'unreadable' } }),
					calls: ['readChangeRequest refused'],
				},
			})
		},
	},
	{
		name: "X17: the landed head approved, change request #7 merged on the host, O1's start -> exit 2, the merged line, the read made and no draft call, no event, no transition",
		run: function hostReadsItMerged() {
			const lot = reopenableLot()
			writeApproval({ lot, head: lot.head })
			return refusedCase({
				lot,
				words: reopenWords(),
				lines: [{ template: REOPEN_LINES.merged, values: { lot: LOT_NAME } }],
				state: 'ready',
				host: {
					recording: reopenHost({ head: lot.head, state: 'merged' }),
					calls: [`read ${LANDED_NUMBER}`],
				},
			})
		},
	},
]

/** The rows that make a folder read-only first (Windows has no read-only folder mode for the owner; root writes into one). */
const READ_ONLY_ROWS: Row[] = [
	{
		name: "X13b: the transitions folder read-only, O1's start -> exit 1, the reopenFailed line with the write error text, no event, no transition",
		run: function reopenNotWritten() {
			const lot = reopenableLot()
			const folder = join(lot.lotFolder, STORE_FILES.transitions)
			let underlying = ''
			return refusedCase({
				lot,
				words: reopenWords(),
				exitCode: 1,
				// the printed line names the reopen, and carries the text of the error the write met (the first words of the
				// operating system's message, read off a probe write into the same read-only folder)
				lines: (): OutputLine[] => [
					{ template: REOPEN_LINES.reopenFailed, values: { lot: LOT_NAME } },
					{
						template: 'lot station: the reopen of {lot} could not be recorded in {folder}{message}',
						values: { lot: LOT_NAME, message: underlying },
					},
				],
				state: 'ready',
				before: function makeReadOnly() {
					chmodSync(folder, 0o555)
					underlying = errorTextOf(() => writeFileSync(join(folder, 'probe'), ''))
				},
				cleanup: () => chmodSync(folder, 0o755),
			})
		},
	},
	{
		name: "X14: events.jsonl empty and read-only, O1's start -> exit 1, the write failure and the reopenedNoStart line, the transition written, no event",
		run: function startNotWritten() {
			const lot = reopenableLot()
			const file = join(lot.lotFolder, STORE_FILES.events)
			return refusedCase({
				lot,
				words: reopenWords(),
				exitCode: 1,
				lines: [
					{
						template: 'lot station: the event could not be written in {file}: {message}',
						values: {},
					},
					{ template: REOPEN_LINES.reopenedNoStart, values: {} },
				],
				state: 'working',
				written: { events: 0, transitions: 1 },
				before: function emptyReadOnlyEvents() {
					writeFileSync(file, '')
					chmodSync(file, 0o444)
				},
				cleanup: () => chmodSync(file, 0o644),
			})
		},
	},
]

describe('dialecte lot station: a --reopen that fails', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$name', ({ run }) => {
		const { observed, expected } = run()

		expect(observed).toEqual(expected)
	})

	// Windows has no read-only folder mode for the owner, and root writes into a read-only folder or file
	it.skipIf(process.platform === 'win32' || process.getuid?.() === 0).each(READ_ONLY_ROWS)(
		'$name',
		({ run }) => {
			const { observed, expected } = run()

			expect(observed).toEqual(expected)
		},
	)
})
