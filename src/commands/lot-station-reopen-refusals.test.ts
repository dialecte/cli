/**
 * `dialecte lot station <lot> start ... --reopen` refused before anything is written (RW-1 design 3.2, 3.3, 3.5): no
 * `--reopen` on a ready lot, no or a wrong `--step`, nothing to reopen, a closed lot, a station that reopens nothing, no
 * change request, a faulty reason, a lot merged by git, `--reopen` on an end. Each refusal is exit 2, with no event and
 * no transition written; the 0688 round form of a start is no way round it (design section 0).
 */
import { startedLotOf } from '../../test/landing-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { changeRequestLot } from '../../test/lot-describe.ts'
import { writeRound } from '../../test/reopen-lot-rounds.ts'
import { REOPEN_REASON } from '../../test/reopen-lot.constants.ts'
import { reopenableLot } from '../../test/reopen-lot.ts'
import {
	BROKEN_REASON,
	END_REOPEN_VALUE,
	REOPEN_FIELD,
	STATION_VERB_TEXT,
} from '../../test/reopen-station.constants.ts'
import {
	approvedQueuedHost,
	overlongReason,
	refusedCase,
	reopenWords,
	writeQuestion,
} from '../../test/reopen-station.ts'
import { git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { STATION_FAULTS } from '../lib/events/station-event.constants.ts'
import { SHORT_SHA_LENGTH } from '../lib/gate-records/gate-records.constants.ts'
import { escapeControlCharacters } from '../lib/print/print.ts'
import {
	REOPEN_LINES,
	REOPEN_REASON_LIMIT,
	REOPEN_STATIONS,
} from '../lib/store/reopen-lot.constants.ts'
import { STATION_REFUSALS } from './lot-station.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { OutputLine } from '../../test/reopen-station.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Case = { observed: unknown; expected: unknown }

type Row = { name: string; run: () => Case }

/** The reopen line `key` of the ready lot (the lot's name, a station). */
function missingOf(station: string): OutputLine {
	return { template: REOPEN_LINES.missing, values: { lot: LOT_NAME, station } }
}

/** A text fault of the `--reopen` reason. */
function faultOf(params: { template: string; values: Record<string, string> }): OutputLine {
	return { template: params.template, values: { what: REOPEN_FIELD, ...params.values } }
}

const ROWS: Row[] = [
	{
		name: 'X1: ready, test-writer --step 1 without --reopen -> exit 2, the missing line, nothing written',
		run: function missingForTestWriter() {
			return refusedCase({
				lot: reopenableLot(),
				words: reopenWords({ reason: null }),
				lines: [missingOf('test-writer')],
				state: 'ready',
			})
		},
	},
	{
		name: 'X2: ready, implementer --step 1 without --reopen -> as X1',
		run: function missingForImplementer() {
			return refusedCase({
				lot: reopenableLot(),
				words: reopenWords({ station: 'implementer', reason: null }),
				lines: [missingOf('implementer')],
				state: 'ready',
			})
		},
	},
	{
		name: 'X3: ready, --reopen without --step -> exit 2, the noStep line',
		run: function reopenWithoutStep() {
			const lot = reopenableLot()
			return refusedCase({
				lot,
				words: reopenWords({ step: null }),
				lines: [{ template: REOPEN_LINES.noStep, values: {} }],
				state: 'ready',
				host: { recording: approvedQueuedHost({ lot }), calls: [] },
			})
		},
	},
	{
		name: 'X4: ready, a one-step brief, --reopen --step 2 -> exit 2, the stepRange line',
		run: function reopenStepOutOfRange() {
			const lot = reopenableLot()
			return refusedCase({
				lot,
				words: reopenWords({ step: 2 }),
				lines: [{ template: REOPEN_LINES.stepRange, values: { step: '2', steps: '1' } }],
				state: 'ready',
				host: { recording: approvedQueuedHost({ lot }), calls: [] },
			})
		},
	},
	{
		name: 'X5: a working lot never reopened, --reopen -> exit 2, the nothingToReopen line',
		run: function nothingToReopenOnWorking() {
			const lot = startedLotOf()
			return refusedCase({
				lot,
				words: reopenWords(),
				lines: [
					{
						template: REOPEN_LINES.nothingToReopen,
						values: { lot: lot.name, state: 'working' },
					},
				],
				state: 'working',
			})
		},
	},
	{
		name: 'X6: a committed lot, --reopen -> exit 2, the closed-lot refusal of today',
		run: function closedLotRefused() {
			return refusedCase({
				lot: changeRequestLot({ registry: 'committed' }),
				words: reopenWords(),
				lines: [
					{
						template: STATION_REFUSALS.closedLot,
						values: { verb: STATION_VERB_TEXT, lot: LOT_NAME, state: 'committed' },
					},
				],
				state: 'committed',
			})
		},
	},
	{
		name: 'X7: ready, test-reviewer --step 1 --reopen -> exit 2, the notReopening line naming the reopening stations',
		run: function reopenOnAnotherStation() {
			const lot = reopenableLot()
			return refusedCase({
				lot,
				words: reopenWords({ station: 'test-reviewer' }),
				lines: [
					{
						template: REOPEN_LINES.notReopening,
						values: { station: 'test-reviewer', stations: REOPEN_STATIONS.join(' or ') },
					},
				],
				state: 'ready',
				host: { recording: approvedQueuedHost({ lot }), calls: [] },
			})
		},
	},
	{
		name: 'X8: a pending lot with no landing.json, --reopen -> exit 2, the noChangeRequest line',
		run: function noChangeRequestToReopen() {
			return refusedCase({
				lot: changeRequestLot({ registry: 'pending' }),
				words: reopenWords(),
				lines: [{ template: REOPEN_LINES.noChangeRequest, values: { lot: LOT_NAME } }],
				state: 'ready',
			})
		},
	},
	{
		name: `X9: ready, a reason of ${REOPEN_REASON_LIMIT + 1} characters -> exit 2, the too-long fault`,
		run: function reasonTooLong() {
			const reason = overlongReason()
			return refusedCase({
				lot: reopenableLot(),
				words: reopenWords({ reason }),
				lines: [
					faultOf({
						template: STATION_FAULTS.tooLong,
						values: { length: String(reason.length), limit: String(REOPEN_REASON_LIMIT) },
					}),
				],
				state: 'ready',
			})
		},
	},
	{
		name: 'X9: ready, a reason with a line break -> exit 2, the escaped-character fault',
		run: function reasonWithLineBreak() {
			return refusedCase({
				lot: reopenableLot(),
				words: reopenWords({ reason: BROKEN_REASON }),
				lines: [
					faultOf({
						template: STATION_FAULTS.escapedCharacter,
						values: { value: escapeControlCharacters({ text: BROKEN_REASON }) },
					}),
				],
				state: 'ready',
			})
		},
	},
	{
		name: 'X10: the lot merged by git (feat/x pushed to main, fetched), --reopen -> exit 2, the merged line with the tip, nothing written',
		run: function mergedByGit() {
			const lot = reopenableLot()
			const tip = lot.head.slice(0, SHORT_SHA_LENGTH)
			return refusedCase({
				lot,
				words: reopenWords(),
				lines: [{ template: REOPEN_LINES.merged, values: { lot: LOT_NAME, tip } }],
				state: 'ready',
				host: { recording: approvedQueuedHost({ lot }), calls: [] },
				before: function mergeOnOrigin() {
					git({ root: lot.worktree, args: ['push', '-q', 'origin', 'feat/x:main'] })
					git({ root: lot.worktree, args: ['fetch', '-q', 'origin'] })
				},
			})
		},
	},
	{
		name: 'X15: ready, end test-writer --reopen x -> exit 2, the start-only fault for reopen, nothing written',
		run: function reopenOnAnEnd() {
			return refusedCase({
				lot: reopenableLot(),
				words: ['end', 'test-writer', '--reopen', END_REOPEN_VALUE],
				lines: [{ template: STATION_FAULTS.startField, values: { name: REOPEN_FIELD } }],
				state: 'ready',
			})
		},
	},
	{
		name: 'X18: ready with a change request, test-writer --step 1 --round 2 without --reopen (the 0688 round form) -> exit 2, nothing written (design section 0, line 76)',
		run: function roundFormIsNoWayRoundForTestWriter() {
			const lot = reopenableLot()
			return refusedCase({
				lot,
				words: [...reopenWords({ reason: null }), '--round', '2'],
				lines: [missingOf('test-writer')],
				state: 'ready',
				before: function roundOne() {
					writeRound({ lot, round: 1, verdict: 'approve' })
				},
			})
		},
	},
	{
		name: 'X19: ready with a change request, implementer --step 1 --round 2 without --reopen -> exit 2, nothing written (design section 0, line 76)',
		run: function roundFormIsNoWayRoundForImplementer() {
			const lot = reopenableLot()
			return refusedCase({
				lot,
				words: [...reopenWords({ station: 'implementer', reason: null }), '--round', '2'],
				lines: [missingOf('implementer')],
				state: 'ready',
				before: function roundOne() {
					writeRound({ lot, round: 1, verdict: 'approve' })
				},
			})
		},
	},
	{
		name: 'X20: ready, a reviewer round 1 asking a fix, fixer --round 1 --reopen -> exit 2, the notReopening line naming the fixer, nothing written',
		run: function reopenOnAFixerStart() {
			const lot = reopenableLot()
			return refusedCase({
				lot,
				words: ['start', 'fixer', '--round', '1', '--reopen', REOPEN_REASON],
				lines: [
					{
						template: REOPEN_LINES.notReopening,
						values: { station: 'fixer', stations: REOPEN_STATIONS.join(' or ') },
					},
				],
				state: 'ready',
				before: function roundOneAsksAFix() {
					writeRound({ lot, round: 1, verdict: 'fix-then-repass' })
				},
			})
		},
	},
	{
		name: 'X21: a lot holding a question (input-required), --reopen -> exit 2, the nothingToReopen line with the state input-required, nothing written',
		run: function nothingToReopenOnInputRequired() {
			const lot = reopenableLot()
			return refusedCase({
				lot,
				words: reopenWords(),
				lines: [
					{
						template: REOPEN_LINES.nothingToReopen,
						values: { lot: LOT_NAME, state: 'input-required' },
					},
				],
				state: 'input-required',
				before: function askAQuestion() {
					writeQuestion({ lot })
				},
			})
		},
	},
]

describe('dialecte lot station: a refused --reopen', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$name', ({ run }) => {
		const { observed, expected } = run()

		expect(observed).toEqual(expected)
	})
})
