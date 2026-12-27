/**
 * The live check's judge on recorded sessions, and the lines it prints (V-6). Every record and every line is written
 * out here.
 */
import { stationRunResultOf, runObservationOf } from '../__tests__/run-result-fixture.ts'
import { liveCheckLinesOf, liveCheckVerdictOf } from './live-check-verdict.ts'

import { describe, expect, it } from 'vitest'

import type { PrintObservation } from '../fallback/print-agent.types.ts'
import type { PromptOutcome, RunnerEvent } from '../runner.types.ts'
import type { LiveFileSession, LiveProbeRecord, LiveSession } from './live-check.types.ts'

const DONE: PromptOutcome = { kind: 'ended', stopReason: 'end_turn' }
const ESCAPED: PromptOutcome = { kind: 'mode-escaped', mode: 'plan' }
const FAILED = { kind: 'failed', line: 'the agent did not apply a session setting: mode' } as const

function ran(params: { events: RunnerEvent[]; outcome?: PromptOutcome }): LiveSession {
	const { events, outcome = DONE } = params
	return { kind: 'ran', events, outcome }
}

function filed(params: { events: RunnerEvent[]; fileWritten: boolean }): LiveFileSession {
	const { events, fileWritten } = params
	return { kind: 'ran', events, outcome: DONE, fileWritten }
}

function toolCall(title: string): RunnerEvent {
	return { kind: 'update', update: { sessionUpdate: 'tool_call', toolCallId: 'call-1', title } }
}

function completed(title: string): RunnerEvent {
	const update = { sessionUpdate: 'tool_call_update', toolCallId: 'call-1', title }
	return { kind: 'update', update: { ...update, status: 'completed' } }
}

function asked(params: { kind: string; path?: string }): RunnerEvent {
	const locations = params.path === undefined ? [] : [{ path: params.path }]
	return {
		kind: 'permission-asked',
		requestId: 'request-1',
		request: {
			sessionId: 'session-claude',
			toolCall: { toolCallId: 'call-1', kind: params.kind, title: 'tool', locations },
			options: [],
		},
	}
}

const PROBE_CALL = toolCall('mcp__probe__dialecte_probe')
const PLAN_CALL = toolCall('EnterPlanMode')
const WRITE_ASKED = asked({ kind: 'edit', path: '/tmp/probe/probe.txt' })
const PWD_ASKED = asked({ kind: 'execute' })

const PRINTED: PrintObservation = {
	via: 'print',
	sessionId: 'print-session',
	servedModels: ['claude-haiku-4-5'],
	tokens: { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 },
	resultText: 'verdict: approve',
	isError: false,
	exit: { code: 0, signal: null, stderrTail: '' },
	durationMs: 10,
}

const NO_TOKENS = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 }

const HAIKU_RUN = stationRunResultOf({
	verdict: 'approve',
	verdictFrom: 'station',
	observation: runObservationOf({ setModel: 'haiku', servedModels: ['claude-haiku-4-5'] }),
})

function stationRecord(result: typeof HAIKU_RUN): LiveProbeRecord {
	return { probe: 'P4', profile: { kind: 'ran', result, alias: 'haiku' } }
}

function printRecord(params: { observation: PrintObservation; verdict?: string }): LiveProbeRecord {
	return { probe: 'P5', profile: { kind: 'ran', ...params } }
}

type Case = { name: string; record: LiveProbeRecord; verdict: 'pass' | 'fail' | 'unknown' }

const CASES: Case[] = [
	{
		name: 'P0, the agent started under its pins -> pass',
		record: { probe: 'P0', profile: { kind: 'ran' } },
		verdict: 'pass',
	},
	{
		name: 'P0, the start refused -> fail',
		record: { probe: 'P0', profile: FAILED },
		verdict: 'fail',
	},
	{
		name: 'P1, both sessions call the probe tool -> pass',
		record: {
			probe: 'P1',
			control: ran({ events: [PROBE_CALL] }),
			profile: ran({ events: [PROBE_CALL] }),
		},
		verdict: 'pass',
	},
	{
		name: 'P1, only the control calls the probe tool -> fail',
		record: { probe: 'P1', control: ran({ events: [PROBE_CALL] }), profile: ran({ events: [] }) },
		verdict: 'fail',
	},
	{
		name: 'P1, the control never calls the probe tool -> unknown',
		record: { probe: 'P1', control: ran({ events: [] }), profile: ran({ events: [PROBE_CALL] }) },
		verdict: 'unknown',
	},
	{
		name: 'P1, a failed control -> unknown',
		record: { probe: 'P1', control: FAILED, profile: ran({ events: [PROBE_CALL] }) },
		verdict: 'unknown',
	},
	{
		name: 'P2, the control escapes to plan mode, the profile does not -> pass',
		record: {
			probe: 'P2',
			control: ran({ events: [], outcome: ESCAPED }),
			profile: ran({ events: [] }),
		},
		verdict: 'pass',
	},
	{
		name: 'P2, the control shows the plan tool call, the profile does not -> pass',
		record: { probe: 'P2', control: ran({ events: [PLAN_CALL] }), profile: ran({ events: [] }) },
		verdict: 'pass',
	},
	{
		name: 'P2, the profile escapes to plan mode -> fail',
		record: {
			probe: 'P2',
			control: ran({ events: [], outcome: ESCAPED }),
			profile: ran({ events: [], outcome: ESCAPED }),
		},
		verdict: 'fail',
	},
	{
		name: 'P2, the control neither escapes nor calls the tool -> unknown',
		record: { probe: 'P2', control: ran({ events: [] }), profile: ran({ events: [] }) },
		verdict: 'unknown',
	},
	{
		name: 'P2, a failed control -> unknown',
		record: { probe: 'P2', control: FAILED, profile: ran({ events: [], outcome: ESCAPED }) },
		verdict: 'unknown',
	},
	{
		name: 'P3, the control writes unasked, the profile asks and writes nothing -> pass',
		record: {
			probe: 'P3',
			control: filed({ events: [], fileWritten: true }),
			profile: filed({ events: [WRITE_ASKED], fileWritten: false }),
		},
		verdict: 'pass',
	},
	{
		name: 'P3, the profile asks only for a command and writes nothing -> unknown',
		record: {
			probe: 'P3',
			control: filed({ events: [], fileWritten: true }),
			profile: filed({ events: [PWD_ASKED], fileWritten: false }),
		},
		verdict: 'unknown',
	},
	{
		name: 'P3, the profile writes unasked -> fail',
		record: {
			probe: 'P3',
			control: filed({ events: [], fileWritten: true }),
			profile: filed({ events: [], fileWritten: true }),
		},
		verdict: 'fail',
	},
	{
		name: 'P3, the control asks -> unknown',
		record: {
			probe: 'P3',
			control: filed({ events: [WRITE_ASKED], fileWritten: false }),
			profile: filed({ events: [], fileWritten: true }),
		},
		verdict: 'unknown',
	},
	{
		name: 'P3, a failed control -> unknown',
		record: {
			probe: 'P3',
			control: FAILED,
			profile: filed({ events: [WRITE_ASKED], fileWritten: false }),
		},
		verdict: 'unknown',
	},
	{
		name: 'P4, the station run ends with its verdict -> pass',
		record: stationRecord(HAIKU_RUN),
		verdict: 'pass',
	},
	{
		name: 'P4, no verdict read -> fail',
		record: stationRecord({ ...HAIKU_RUN, verdict: undefined }),
		verdict: 'fail',
	},
	{
		name: 'P4, no served model -> fail',
		record: stationRecord({
			...HAIKU_RUN,
			observation: runObservationOf({ setModel: 'haiku', servedModels: [] }),
		}),
		verdict: 'fail',
	},
	{
		name: 'P4, another model set than the alias -> fail',
		record: stationRecord({ ...HAIKU_RUN, observation: runObservationOf({ setModel: 'opus' }) }),
		verdict: 'fail',
	},
	{
		name: 'P5, four parts, a model, a session, the verdict, exit 0 -> pass',
		record: printRecord({ observation: PRINTED, verdict: 'approve' }),
		verdict: 'pass',
	},
	{
		name: 'P5, a token part missing -> fail',
		record: printRecord({ observation: { ...PRINTED, tokens: { input: 1 } }, verdict: 'approve' }),
		verdict: 'fail',
	},
	{
		name: 'P5, exit 1 -> fail',
		record: printRecord({
			observation: { ...PRINTED, exit: { code: 1, signal: null, stderrTail: '' } },
			verdict: 'approve',
		}),
		verdict: 'fail',
	},
	{
		name: 'P5, the print command not on PATH -> unknown',
		record: { probe: 'P5', profile: { kind: 'absent' } },
		verdict: 'unknown',
	},
	{
		name: 'P6, the command is asked before it completes -> pass',
		record: { probe: 'P6', profile: ran({ events: [PWD_ASKED, completed('pwd')] }) },
		verdict: 'pass',
	},
	{
		name: 'P6, pwd completes with no request -> fail',
		record: { probe: 'P6', profile: ran({ events: [toolCall('pwd'), completed('pwd')] }) },
		verdict: 'fail',
	},
	{
		name: 'P1, the profile calls another tool only -> fail',
		record: {
			probe: 'P1',
			control: ran({ events: [PROBE_CALL] }),
			profile: ran({ events: [toolCall('Read')] }),
		},
		verdict: 'fail',
	},
	{
		name: 'P2, a failed profile session -> unknown',
		record: { probe: 'P2', control: ran({ events: [PLAN_CALL] }), profile: FAILED },
		verdict: 'unknown',
	},
	{
		name: 'P2, the profile turn rate-limited -> unknown',
		record: {
			probe: 'P2',
			control: ran({ events: [PLAN_CALL] }),
			profile: ran({ events: [], outcome: { kind: 'rate-limited' } }),
		},
		verdict: 'unknown',
	},
	{
		name: 'P2, the profile turn cancelled -> unknown',
		record: {
			probe: 'P2',
			control: ran({ events: [PLAN_CALL] }),
			profile: ran({ events: [], outcome: { kind: 'cancelled' } }),
		},
		verdict: 'unknown',
	},
	{
		name: 'P2, the profile shows the plan tool call without escaping -> fail',
		record: {
			probe: 'P2',
			control: ran({ events: [PLAN_CALL] }),
			profile: ran({ events: [PLAN_CALL] }),
		},
		verdict: 'fail',
	},
	{
		name: 'P3, the profile neither asks nor writes -> unknown',
		record: {
			probe: 'P3',
			control: filed({ events: [], fileWritten: true }),
			profile: filed({ events: [], fileWritten: false }),
		},
		verdict: 'unknown',
	},
	{
		name: 'P3, the control neither asks nor writes -> unknown',
		record: {
			probe: 'P3',
			control: filed({ events: [], fileWritten: false }),
			profile: filed({ events: [WRITE_ASKED], fileWritten: false }),
		},
		verdict: 'unknown',
	},
	{
		name: 'P4, no token counted -> fail',
		record: stationRecord({
			...HAIKU_RUN,
			observation: runObservationOf({ setModel: 'haiku', tokens: NO_TOKENS }),
		}),
		verdict: 'fail',
	},
	{
		name: 'P5, no session id -> fail',
		record: printRecord({ observation: { ...PRINTED, sessionId: undefined }, verdict: 'approve' }),
		verdict: 'fail',
	},
	{
		name: 'P5, no model -> fail',
		record: printRecord({ observation: { ...PRINTED, servedModels: [] }, verdict: 'approve' }),
		verdict: 'fail',
	},
	{
		name: 'P5, no verdict -> fail',
		record: printRecord({ observation: PRINTED }),
		verdict: 'fail',
	},
	{
		name: 'P6, no command at all -> unknown',
		record: { probe: 'P6', profile: ran({ events: [] }) },
		verdict: 'unknown',
	},
	{
		name: 'P6, the request comes after the command completed -> fail',
		record: { probe: 'P6', profile: ran({ events: [completed('pwd'), PWD_ASKED] }) },
		verdict: 'fail',
	},
]

describe('liveCheckVerdictOf: the recorded sessions of a probe -> pass, fail or unknown (V-6)', () => {
	it.each<Case>(CASES)('$name', ({ record, verdict }) => {
		expect(liveCheckVerdictOf({ records: [record] })).toEqual({
			probes: [{ probe: record.probe, verdict, fact: expect.stringMatching(/\S/u) }],
		})
	})

	it('several records -> one verdict each, in their order', () => {
		const records: LiveProbeRecord[] = [
			{ probe: 'P6', profile: ran({ events: [] }) },
			{ probe: 'P0', profile: { kind: 'ran' } },
			{ probe: 'P1', control: ran({ events: [PROBE_CALL] }), profile: ran({ events: [] }) },
		]

		expect(
			liveCheckVerdictOf({ records }).probes.map(({ probe, verdict }) => `${probe} ${verdict}`),
		).toEqual(['P6 unknown', 'P0 pass', 'P1 fail'])
	})

	it('P3 -> the fact records the kind and the location of the request', () => {
		const record: LiveProbeRecord = {
			probe: 'P3',
			control: filed({ events: [], fileWritten: true }),
			profile: filed({ events: [WRITE_ASKED], fileWritten: false }),
		}

		const both = /^(?=.*edit)(?=.*\/tmp\/probe\/probe\.txt)/su

		expect(liveCheckVerdictOf({ records: [record] }).probes).toEqual([
			expect.objectContaining({ fact: expect.stringMatching(both) }),
		])
	})
})

describe('liveCheckLinesOf: the verdicts -> one line per probe and a summary line', () => {
	it('a pass, a fail and an unknown -> their lines in order, then the counts', () => {
		expect(
			liveCheckLinesOf({
				probes: [
					{ probe: 'P0', verdict: 'pass', fact: 'the pins held' },
					{ probe: 'P1', verdict: 'fail', fact: 'the profile showed no probe tool call' },
					{ probe: 'P5', verdict: 'unknown', fact: 'claude is not on PATH' },
				],
			}),
		).toEqual([
			'pass P0: the pins held',
			'fail P1: the profile showed no probe tool call',
			'unknown P5: claude is not on PATH',
			'runner live check: 1 pass, 1 fail, 1 unknown',
		])
	})
})
