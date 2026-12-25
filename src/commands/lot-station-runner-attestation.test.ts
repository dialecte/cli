import { recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { caseEventsOf } from '../../test/lot-station-workspace.ts'
import { VERB_NOW } from '../../test/reopen-lot.constants.ts'
import { reopenableLot } from '../../test/reopen-lot.ts'
import { recordsOf, reopenWords } from '../../test/reopen-station.ts'
import {
	attestationOf,
	attestedStart,
	attestedStation,
	endCall,
	reviewEndWords,
	rawRunnerStart,
	rawStart,
	startCall,
	reviewLot,
} from '../../test/runner-attestation.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { STATION_WORD_LIMIT } from '../lib/events/station-event.constants.ts'
import { ownProcessStartTime } from '../lib/process-start-time.ts'
import { lotStation } from './lot-station.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { RunnerAttestation } from '../factory/runner/runner-attestation.types.ts'

const unreadable = vi.hoisted(() => ({ own: false }))

vi.mock('../lib/process-start-time.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../lib/process-start-time.ts')>()
	return {
		...actual,
		ownProcessStartTime: vi.fn((...args: Parameters<typeof actual.ownProcessStartTime>) =>
			unreadable.own ? undefined : actual.ownProcessStartTime(...args),
		),
	}
})

afterEach(function restoreEnvironment() {
	unreadable.own = false
})

const SESSION = 'session-r-1'
const OTHER_SESSION = 'session-r-2'

/** The attestation of the runner of `SESSION`, at a start or an end of an again word; and at an end of an own word. */
const PLAIN_RUNNER = attestationOf({ session: SESSION })
const OWN_WORD_RUNNER = attestationOf({ session: SESSION, verdictFrom: 'station' })

/** What an attested end of an own word is called with: the runner of `SESSION`, its words. */
const OWN_WORD_END = {
	runner: OWN_WORD_RUNNER,
	words: reviewEndWords({ session: SESSION, verdict: 'approve' }),
}

type RefusedRow = {
	name: string
	setup: (lot: StationLot) => void
	call: (lot: StationLot) => { exitCode: number; output: string }
	/** A text the refusal names, when the design fixes one. */
	names?: string
}

const REFUSED_ROWS: RefusedRow[] = [
	{
		name: 'A4: an attested start whose agent is empty -> exit 2, nothing written',
		setup: () => {},
		call: (lot) =>
			startCall({ lot, session: SESSION, runner: attestationOf({ session: SESSION, agent: '' }) }),
	},
	{
		name: 'A4: an attested start whose agent is over the word limit -> exit 2, nothing written',
		setup: () => {},
		call: (lot) =>
			startCall({
				lot,
				session: SESSION,
				runner: attestationOf({ session: SESSION, agent: 'x'.repeat(STATION_WORD_LIMIT + 1) }),
			}),
	},
	{
		name: 'A4: an attested start whose session is not a text -> exit 2, nothing written',
		setup: () => {},
		call: (lot) =>
			startCall({
				lot,
				session: SESSION,
				runner: { session: 5, agent: 'agent-a' } as unknown as RunnerAttestation,
			}),
	},
	{
		name: 'A4 and A5 together: an attested start with an empty agent and no --session -> exit 2 naming --session (the agent fault has no fixed text), nothing written',
		setup: () => {},
		call: (lot) =>
			startCall({ lot, session: null, runner: attestationOf({ session: SESSION, agent: '' }) }),
		names: '--session',
	},
	{
		name: 'A5: an attested start with no --session -> exit 2 naming --session, nothing written',
		setup: () => {},
		call: (lot) => startCall({ lot, session: null, runner: PLAIN_RUNNER }),
		names: '--session',
	},
	{
		name: 'A5: an attested start whose --session differs from the attestation -> exit 2 naming --session, nothing written',
		setup: () => {},
		call: (lot) => startCall({ lot, session: OTHER_SESSION, runner: PLAIN_RUNNER }),
		names: '--session',
	},
	{
		name: 'A5: an attested end with no --session -> exit 2 naming --session, nothing written',
		setup: (lot) => attestedStart({ lot, session: SESSION }),
		call: (lot) =>
			endCall({
				lot,
				words: { session: null, verdict: 'approve' },
				runner: OWN_WORD_RUNNER,
			}),
		names: '--session',
	},
	{
		name: 'A5: an attested end whose --session differs from the attestation -> exit 2 naming --session, nothing written',
		setup: (lot) => attestedStart({ lot, session: SESSION }),
		call: (lot) =>
			endCall({
				lot,
				words: { session: OTHER_SESSION, verdict: 'approve' },
				runner: OWN_WORD_RUNNER,
			}),
		names: '--session',
	},
	{
		name: 'A6: an attested end whose paired start is of another session -> exit 2, nothing written',
		setup: (lot) => rawRunnerStart({ lot, session: OTHER_SESSION }),
		call: (lot) => attestedStation({ lot, ...OWN_WORD_END }),
	},
	{
		name: 'A6: an attested end whose paired start has another process start time -> exit 2, nothing written',
		setup: (lot) => rawRunnerStart({ lot, fields: { processStarted: 'another start time' } }),
		call: (lot) => attestedStation({ lot, ...OWN_WORD_END }),
	},
	{
		name: 'A6: an attested end whose paired start was written by another process id -> exit 2, nothing written',
		setup: (lot) => rawRunnerStart({ lot, pid: process.pid + 1 }),
		call: (lot) => attestedStation({ lot, ...OWN_WORD_END }),
	},
	{
		name: 'A6: an attested end whose paired start is a hand start (no runner) -> exit 2, nothing written',
		setup: (lot) => rawStart({ lot, session: SESSION, pid: process.pid }),
		call: (lot) => attestedStation({ lot, ...OWN_WORD_END }),
	},
	{
		name: 'A7: an attested end with no --run -> exit 2 naming --run <run>, nothing written',
		setup: (lot) => attestedStart({ lot, session: SESSION }),
		call: (lot) =>
			attestedStation({
				lot,
				runner: OWN_WORD_RUNNER,
				words: reviewEndWords({ session: SESSION, verdict: 'approve', run: null }),
			}),
		names: '--run <run>',
	},
	{
		name: 'A7: an attested end naming a run that is no start of the lot -> exit 2 naming the run, nothing written',
		setup: (lot) => attestedStart({ lot, session: SESSION }),
		call: (lot) =>
			attestedStation({
				lot,
				runner: OWN_WORD_RUNNER,
				words: reviewEndWords({ session: SESSION, verdict: 'approve', run: 'nope' }),
			}),
		names: '--run nope names no start of the lot',
	},
	{
		name: 'A9: an attested start naming a verdict origin -> exit 2 naming verdictFrom, nothing written',
		setup: () => {},
		call: (lot) =>
			startCall({
				lot,
				session: SESSION,
				runner: OWN_WORD_RUNNER,
			}),
		names: 'verdictFrom',
	},
	{
		name: 'A9: an attested end of an own word with no verdict origin -> exit 2 naming verdictFrom, nothing written',
		setup: (lot) => attestedStart({ lot, session: SESSION }),
		call: (lot) =>
			endCall({
				lot,
				words: { session: SESSION, verdict: 'approve' },
				runner: PLAIN_RUNNER,
			}),
		names: 'verdictFrom',
	},
	{
		name: 'A9: an attested end of an again word naming a verdict origin -> exit 2 naming verdictFrom, nothing written',
		setup: (lot) => attestedStart({ lot, session: SESSION }),
		call: (lot) =>
			endCall({
				lot,
				words: { session: SESSION, verdict: 'failed', exit: 12 },
				runner: OWN_WORD_RUNNER,
			}),
		names: 'verdictFrom',
	},
	{
		name: 'A9: an attested end with --exit alone naming a verdict origin -> exit 2 naming verdictFrom, nothing written',
		setup: (lot) => attestedStart({ lot, session: SESSION }),
		call: (lot) =>
			endCall({
				lot,
				words: { session: SESSION, exit: 1 },
				runner: attestationOf({ session: SESSION, verdictFrom: 'outside' }),
			}),
		names: 'verdictFrom',
	},
	{
		name: 'A11: an attested start while this process start time is unreadable -> exit 2, nothing written',
		setup: () => {
			unreadable.own = true
		},
		call: (lot) => startCall({ lot, session: SESSION, runner: PLAIN_RUNNER }),
	},
	{
		name: 'A11: an attested end while this process start time is unreadable -> exit 2, nothing written',
		setup: (lot) => {
			attestedStart({ lot, session: SESSION })
			unreadable.own = true
		},
		call: (lot) => attestedStation({ lot, ...OWN_WORD_END }),
	},
]

describe('an attestation that fails a check', { timeout: STORE_CASE_TIMEOUT }, () => {
	for (const row of REFUSED_ROWS)
		it(row.name, () => {
			const lot = reviewLot()
			row.setup(lot)
			const before = caseEventsOf(lot).length

			const refused = row.call(lot)

			expect({
				exitCode: refused.exitCode,
				written: caseEventsOf(lot).length - before,
				...(row.names !== undefined && { names: refused.output.includes(row.names) }),
			}).toEqual({
				exitCode: 2,
				written: 0,
				...(row.names !== undefined && { names: true }),
			})
		})

	it('A4: an attested reopen start with no --session -> exit 2, no event and no transition written', () => {
		const lot = reopenableLot()
		const before = recordsOf(lot)

		const refused = lotStation({
			cwd: lot.worktree,
			argv: [LOT_NAME, ...reopenWords()],
			runner: PLAIN_RUNNER,
			now: VERB_NOW,
			host: recordingHost().host,
		})

		const after = recordsOf(lot)
		expect({
			exitCode: refused.exitCode,
			events: after.events.length - before.events.length,
			transitions: after.transitions.length - before.transitions.length,
		}).toEqual({ exitCode: 2, events: 0, transitions: 0 })
	})
})

describe('an attested reopen start', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('A1: an attested reopen start with its --session -> accepted, the written start carries runner', () => {
		const lot = reopenableLot()
		const before = recordsOf(lot)

		const accepted = lotStation({
			cwd: lot.worktree,
			argv: [LOT_NAME, ...reopenWords(), '--session', SESSION],
			runner: PLAIN_RUNNER,
			now: VERB_NOW,
			host: recordingHost().host,
		})

		const written = recordsOf(lot).events.slice(before.events.length)
		expect({ exitCode: accepted.exitCode, runners: written.map((event) => event.runner) }).toEqual({
			exitCode: 0,
			runners: [{ session: SESSION, agent: 'agent-a', processStarted: ownProcessStartTime() }],
		})
	})
})

type RecordedRow = {
	name: string
	setup: (lot: StationLot) => void
	call: (lot: StationLot) => { exitCode: number }
	kind: 'station.start' | 'station.end'
	/** The `runner` the written event carries, `processStarted` being this process's own start time. */
	runner: Record<string, unknown>
}

const RECORDED_ROWS: RecordedRow[] = [
	{
		name: 'A1: an attested start -> written with runner session, agent and this process start time',
		setup: () => {},
		call: (lot) => startCall({ lot, session: SESSION, runner: PLAIN_RUNNER }),
		kind: 'station.start',
		runner: { session: SESSION, agent: 'agent-a' },
	},
	{
		name: 'A6 control: an attested own-word end after a raw start of this process, session and start time -> written with runner',
		setup: (lot) => rawRunnerStart({ lot }),
		call: (lot) => attestedStation({ lot, ...OWN_WORD_END }),
		kind: 'station.end',
		runner: { session: SESSION, agent: 'agent-a', verdictFrom: 'station' },
	},
	{
		name: 'A2: an attested end of an own word -> written with runner and its verdict origin',
		setup: (lot) => attestedStart({ lot, session: SESSION }),
		call: (lot) => attestedStation({ lot, ...OWN_WORD_END }),
		kind: 'station.end',
		runner: { session: SESSION, agent: 'agent-a', verdictFrom: 'station' },
	},
	{
		name: 'A2: an attested end of an again word -> written with runner and no verdict origin',
		setup: (lot) => attestedStart({ lot, session: SESSION }),
		call: (lot) =>
			endCall({
				lot,
				words: { session: SESSION, verdict: 'failed', exit: 12 },
				runner: PLAIN_RUNNER,
			}),
		kind: 'station.end',
		runner: { session: SESSION, agent: 'agent-a' },
	},
	{
		name: 'A2: an attested end with --exit alone -> written with runner and no verdict origin',
		setup: (lot) => attestedStart({ lot, session: SESSION }),
		call: (lot) =>
			endCall({
				lot,
				words: { session: SESSION, exit: 1 },
				runner: PLAIN_RUNNER,
			}),
		kind: 'station.end',
		runner: { session: SESSION, agent: 'agent-a' },
	},
]

describe('an attestation that passes its checks', { timeout: STORE_CASE_TIMEOUT }, () => {
	for (const row of RECORDED_ROWS)
		it(row.name, () => {
			const lot = reviewLot()
			row.setup(lot)

			const accepted = row.call(lot)

			const written = caseEventsOf(lot)
				.filter((event) => event.kind === row.kind)
				.at(-1)
			expect({ exitCode: accepted.exitCode, runner: written?.runner, pid: written?.pid }).toEqual({
				exitCode: 0,
				runner: { ...row.runner, processStarted: ownProcessStartTime() },
				pid: process.pid,
			})
		})
})

type RepeatRow = { name: string; words: string[]; repeat: RunnerAttestation }

const REPEAT_ROWS: RepeatRow[] = [
	{
		name: 'A8: a repeated --event of an attested end -> already, nothing more written',
		words: [...reviewEndWords({ session: SESSION, verdict: 'approve' }), '--event', 'host-event-1'],
		repeat: OWN_WORD_RUNNER,
	},
	{
		name: 'A8: a repeated --event of an attested end naming another agent -> already, nothing more written',
		words: [...reviewEndWords({ session: SESSION, verdict: 'approve' }), '--event', 'host-event-1'],
		repeat: attestationOf({ session: SESSION, agent: 'agent-b', verdictFrom: 'station' }),
	},
	{
		name: 'A8: a retry of an attested end with its cost -> already, nothing more written',
		words: reviewEndWords({ session: SESSION, verdict: 'approve', exit: 0 }),
		repeat: OWN_WORD_RUNNER,
	},
]

describe('a repeat of an attested event', { timeout: STORE_CASE_TIMEOUT }, () => {
	for (const row of REPEAT_ROWS)
		it(row.name, () => {
			const lot = reviewLot()
			attestedStart({ lot, session: SESSION })
			const first = attestedStation({ lot, words: row.words, runner: OWN_WORD_RUNNER })
			const before = caseEventsOf(lot).length

			const repeated = attestedStation({ lot, words: row.words, runner: row.repeat })

			expect({
				first: first.exitCode,
				repeated: repeated.exitCode,
				written: caseEventsOf(lot).length - before,
				already: repeated.output.includes('already'),
			}).toEqual({ first: 0, repeated: 0, written: 0, already: true })
		})
})
