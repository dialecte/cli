/** What the runner saw, checked and recorded by `lot station` (A1b O-1 to O-3): the end's `outside` counts and token exactness. */
import { caseEventsOf } from '../../test/lot-station-workspace.ts'
import {
	attestationOf,
	attestedStart,
	endCall,
	reviewLot,
	startCall,
} from '../../test/runner-attestation.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { ownProcessStartTime } from '../lib/process-start-time.ts'

import { describe, expect, it } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { RunnerAttestation } from '../factory/runner/runner-attestation.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

const SESSION = 'session-r-1'
const SHAPE_LINE = 'runner outside: whole numbers of prompts, answers and cancels, 0 or more'
const NO_OUTSIDE = { prompts: 0, answers: 0, cancels: 0 }

/** The attestation of an end of an own word, with the fields given, well formed or not. */
function ownWordRunner(fields: Record<string, unknown>): RunnerAttestation {
	return {
		...attestationOf({ session: SESSION, verdictFrom: 'station' }),
		...(fields as Pick<RunnerAttestation, 'outside' | 'tokenExactness'>),
	}
}

type RecordedRow = { name: string; fields: Pick<RunnerAttestation, 'outside' | 'tokenExactness'> }

const RECORDED_ROWS: RecordedRow[] = [
	{
		name: 'O-1: an attested end with outside 2 prompts, 3 answers, 1 cancel and atLeast -> written with both fields',
		fields: { outside: { prompts: 2, answers: 3, cancels: 1 }, tokenExactness: 'atLeast' },
	},
	{
		name: 'O-1: an attested end with outside all 0 and exact -> written with both fields',
		fields: { outside: NO_OUTSIDE, tokenExactness: 'exact' },
	},
]

describe('an attested end stating what the runner saw', { timeout: STORE_CASE_TIMEOUT }, () => {
	for (const row of RECORDED_ROWS)
		it(row.name, () => {
			const lot = reviewLot()
			attestedStart({ lot, session: SESSION })

			const accepted = endCall({
				lot,
				words: { session: SESSION, verdict: 'approve' },
				runner: ownWordRunner(row.fields),
			})

			const written = caseEventsOf(lot)
				.filter((event) => event.kind === 'station.end')
				.at(-1)
			expect({ exitCode: accepted.exitCode, runner: written?.runner }).toEqual({
				exitCode: 0,
				runner: {
					session: SESSION,
					agent: 'agent-a',
					processStarted: ownProcessStartTime(),
					verdictFrom: 'station',
					...row.fields,
				},
			})
		})
})

type RefusedRow = { name: string; fields: Record<string, unknown>; lines: string[] }

const REFUSED_START_ROWS: RefusedRow[] = [
	{
		name: 'O-2: at a start, outside -> exit 2, not at a start, nothing written',
		fields: { outside: NO_OUTSIDE },
		lines: ['runner outside: not at a start'],
	},
	{
		name: 'O-2: at a start, tokenExactness -> exit 2, not at a start, nothing written',
		fields: { tokenExactness: 'exact' },
		lines: ['runner tokenExactness: not at a start'],
	},
	{
		name: 'O-2: at a start, outside a number -> exit 2, the shape line and no other, nothing written',
		fields: { outside: 3 },
		lines: [SHAPE_LINE],
	},
	{
		name: 'O-2: at a start, tokenExactness unknown -> exit 2, the words and no other, nothing written',
		fields: { tokenExactness: 'unknown' },
		lines: ['runner tokenExactness unknown: exact|atLeast'],
	},
]

const REFUSED_END_ROWS: RefusedRow[] = [
	{
		name: 'O-2: at an end, outside with -1 prompts -> exit 2, the shape line, nothing written',
		fields: { outside: { prompts: -1, answers: 0, cancels: 0 } },
		lines: [SHAPE_LINE],
	},
	{
		name: 'O-2: at an end, outside with 1.5 prompts -> exit 2, the shape line, nothing written',
		fields: { outside: { prompts: 1.5, answers: 0, cancels: 0 } },
		lines: [SHAPE_LINE],
	},
	{
		name: 'O-2: at an end, outside with prompts alone -> exit 2, the shape line, nothing written',
		fields: { outside: { prompts: 1 } },
		lines: [SHAPE_LINE],
	},
	{
		name: 'O-2: at an end, outside with a fourth count -> exit 2, the shape line, nothing written',
		fields: { outside: { prompts: 0, answers: 0, cancels: 0, stops: 1 } },
		lines: [SHAPE_LINE],
	},
	{
		name: 'O-2: at an end, outside a number -> exit 2, the shape line, nothing written',
		fields: { outside: 3 },
		lines: [SHAPE_LINE],
	},
	{
		name: 'O-2: at an end, tokenExactness unknown -> exit 2, the words, nothing written',
		fields: { tokenExactness: 'unknown' },
		lines: ['runner tokenExactness unknown: exact|atLeast'],
	},
	{
		name: 'O-2: at an end, outside a number and tokenExactness unknown -> exit 2, both lines, nothing written',
		fields: { outside: 3, tokenExactness: 'unknown' },
		lines: [SHAPE_LINE, 'runner tokenExactness unknown: exact|atLeast'],
	},
]

/** What a call did: its exit, the fault lines it printed and how many events it wrote. */
function refusalOf(params: { lot: StationLot; call: () => CommandResult }) {
	const before = caseEventsOf(params.lot).length
	const refused = params.call()
	return {
		exitCode: refused.exitCode,
		lines: refused.output.split('\n').filter((line) => line.startsWith('runner')),
		written: caseEventsOf(params.lot).length - before,
	}
}

describe('what the runner saw, stated wrongly at a start', { timeout: STORE_CASE_TIMEOUT }, () => {
	for (const row of REFUSED_START_ROWS)
		it(row.name, () => {
			const lot = reviewLot()
			const runner = { ...attestationOf({ session: SESSION }), ...row.fields }

			const refusal = refusalOf({
				lot,
				call: () => startCall({ lot, session: SESSION, runner }),
			})

			expect(refusal).toEqual({ exitCode: 2, lines: row.lines, written: 0 })
		})
})

describe('what the runner saw, stated wrongly at an end', { timeout: STORE_CASE_TIMEOUT }, () => {
	for (const row of REFUSED_END_ROWS)
		it(row.name, () => {
			const lot = reviewLot()
			attestedStart({ lot, session: SESSION })
			const words = { session: SESSION, verdict: 'approve' }

			const refusal = refusalOf({
				lot,
				call: () => endCall({ lot, words, runner: ownWordRunner(row.fields) }),
			})

			expect(refusal).toEqual({ exitCode: 2, lines: row.lines, written: 0 })
		})
})

describe('an attested end with no --session', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('O-3: an attested end with no --session -> exit 0, the end carries runner and no session of its own', () => {
		const lot = reviewLot()
		attestedStart({ lot, session: SESSION })

		const accepted = endCall({
			lot,
			words: { session: null, verdict: 'approve' },
			runner: ownWordRunner({}),
		})

		const written = caseEventsOf(lot)
			.filter((event) => event.kind === 'station.end')
			.at(-1)
		expect({
			exitCode: accepted.exitCode,
			runner: written?.runner,
			session: written?.session,
		}).toEqual({
			exitCode: 0,
			runner: {
				session: SESSION,
				agent: 'agent-a',
				processStarted: ownProcessStartTime(),
				verdictFrom: 'station',
			},
			session: undefined,
		})
	})
})
