/**
 * `runStation` on a real lot and the scripted Claude fake: the one start and its paired end with every observed fact
 * and the attestation, the verdict of the last line of the turn, what is refused before anything is recorded, a start
 * the lot refuses, and the marker of the agent's environment. The recorded lines are written out here, never read
 * from the constants under test.
 */
import { STATION_LOT } from '../../test/lot-station-workspace.constants.ts'
import { agentAliveOf, eventually, END_TURN } from '../factory/runner/__tests__/chat-kit.ts'
import {
	FAKE_ADAPTER_VERSION,
	FAKE_PROTOCOL_VERSION,
} from '../factory/runner/__tests__/fake-agent-row.ts'
import { pickOf, startAndEndOf, withStationCase } from './__tests__/station-case.ts'

import { describe, expect, it } from 'vitest'

import type { FakeAcpScript, FakeTurn } from '../factory/runner/__tests__/fake-acp-script.types.ts'
import type { PinnedAgent } from '../factory/runner/runner.types.ts'
import type { RunnerDeps, StationRunRefusal } from '../factory/runner/station/station-run.types.ts'

const SESSION = 'session-claude'
const AGENT_ROW = 'claude-agent-acp'
const AGENT_TEXT = `runner ${AGENT_ROW}@${FAKE_ADAPTER_VERSION}`

/** The attestation every call of a run holds: the run's session, the row id, and this process's start time. */
const ATTESTED = { session: SESSION, agent: AGENT_ROW, processStarted: expect.any(String) }

/** The attestation of an end nobody acted on, its turns reporting no usage. */
const NOBODY = { prompts: 0, answers: 0, cancels: 0 }
const SEEN = { ...ATTESTED, outside: NOBODY, tokenExactness: 'atLeast' }

/** A turn that says `text` and ends `end_turn`. */
function sayingTurn(text: string): FakeTurn {
	return { steps: [{ kind: 'chunk', text }], end: END_TURN }
}

const CLAUDE_SESSION: FakeAcpScript['session'] = {
	sessionId: SESSION,
	models: [{ value: 'haiku' }, { value: 'sonnet' }, { value: 'opus' }],
	model: 'opus',
	modes: ['default', 'acceptEdits', 'plan'],
	mode: 'default',
}

const CLAUDE_INITIALIZE: FakeAcpScript['initialize'] = {
	protocolVersion: FAKE_PROTOCOL_VERSION,
	agentInfo: { name: AGENT_ROW, version: FAKE_ADAPTER_VERSION },
	agentCapabilities: {
		loadSession: true,
		mcpCapabilities: { http: true, sse: false },
		sessionCapabilities: { resume: {}, close: {}, list: {} },
	},
	authMethods: [],
}

describe('runStation: a station the walk names, run on the pinned agent -> one start and one paired end', () => {
	it('a test-writer turn ending end_turn with usage, cost and a served model -> the start by the command executor, the end with every observed fact, both attested', async () => {
		await withStationCase({
			station: 'test-writer',
			step: 1,
			script: {
				turns: [
					{
						steps: [
							{ kind: 'chunk', text: 'The tests are written.' },
							{
								kind: 'usage',
								used: 1_000,
								size: 200_000,
								cost: { amount: 0.25, currency: 'USD' },
							},
						],
						end: {
							kind: 'result',
							stopReason: 'end_turn',
							usage: {
								inputTokens: 10,
								outputTokens: 20,
								cachedReadTokens: 30,
								cachedWriteTokens: 40,
								totalTokens: 100,
							},
							modelUsage: [{ model: 'claude-sonnet-5-5', token_count: 99_999 }],
						},
					},
				],
			},
			check: async (run) => {
				const report = await run.running
				const { start, end } = startAndEndOf(run.recorded())

				expect(report).toMatchObject({ sessionId: SESSION, result: { exit: 0 } })
				expect(run.recorded()).toHaveLength(2)
				expect(
					pickOf({
						event: start,
						keys: [
							'kind',
							'station',
							'step',
							'round',
							'executor',
							'tier',
							'model',
							'effort',
							'vendor',
							'session',
							'agent',
							'runner',
						],
					}),
				).toEqual({
					kind: 'station.start',
					station: 'test-writer',
					step: 1,
					executor: 'command',
					tier: 'standard',
					model: 'sonnet',
					vendor: 'anthropic',
					session: SESSION,
					agent: AGENT_TEXT,
					runner: ATTESTED,
				})
				// the end takes its start's key and its run; the duration is the real clock's
				expect(
					pickOf({
						event: end,
						keys: [
							'kind',
							'station',
							'step',
							'tier',
							'model',
							'effort',
							'session',
							'tokens',
							'money',
							'duration',
							'exit',
							'verdict',
							'agent',
							'runner',
						],
					}),
				).toEqual({
					kind: 'station.end',
					station: 'test-writer',
					step: 1,
					model: 'claude-sonnet-5-5',
					tokens: { input: 10, output: 20, cacheRead: 30, cacheWrite: 40, total: null },
					money: { amount: 0.25, currency: 'USD' },
					duration: expect.any(Number),
					exit: 0,
					runner: { ...SEEN, tokenExactness: 'exact' },
				})
				expect(end?.run).toBe(start?.id)
				expect(run.locks()).toEqual([])
				await expect(eventually({ check: () => !agentAliveOf(run.fake) })).resolves.toBe(true)
			},
		})
	})
})

describe('runStation: the last line of the turn -> the end verdict, exit and verdict origin', () => {
	it.each<{
		name: string
		station: string
		step?: number
		round?: number
		text: string
		end: Record<string, unknown>
	}>([
		{
			name: 'reviewer round 1, the last line `verdict: fix-then-repass` -> the word, exit 0, the verdict read from the station',
			station: 'reviewer',
			round: 1,
			text: 'Two findings.\nverdict: fix-then-repass',
			end: {
				kind: 'station.end',
				station: 'reviewer',
				round: 1,
				verdict: 'fix-then-repass',
				exit: 0,
				runner: { ...SEEN, verdictFrom: 'station' },
			},
		},
		{
			name: 'reviewer round 1, no verdict line -> verdict failed, exit 3, no verdict origin',
			station: 'reviewer',
			round: 1,
			text: 'Two findings, and no word.',
			end: {
				kind: 'station.end',
				station: 'reviewer',
				round: 1,
				verdict: 'failed',
				exit: 3,
				runner: SEEN,
			},
		},
		{
			name: 'implementer step 1, the last line `verdict: back` -> the word back, exit 0, the verdict read from the station',
			station: 'implementer',
			step: 1,
			text: 'A test cannot pass as written.\nverdict: back',
			end: {
				kind: 'station.end',
				station: 'implementer',
				step: 1,
				verdict: 'back',
				exit: 0,
				runner: { ...SEEN, verdictFrom: 'station' },
			},
		},
		{
			name: 'implementer step 1, no verdict line -> no verdict word, exit 0, no verdict origin',
			station: 'implementer',
			step: 1,
			text: 'The code is written.',
			end: {
				kind: 'station.end',
				station: 'implementer',
				step: 1,
				exit: 0,
				runner: SEEN,
			},
		},
	])('$name', async ({ station, step, round, text, end }) => {
		await withStationCase({
			station,
			step,
			round,
			script: { turns: [sayingTurn(text)] },
			check: async (run) => {
				await run.running

				expect(
					pickOf({
						event: startAndEndOf(run.recorded()).end,
						keys: ['kind', 'station', 'step', 'round', 'verdict', 'exit', 'runner'],
					}),
				).toEqual(end)
			},
		})
	})
})

describe('runStation: a start the run cannot make -> the refusal with its filled line, nothing recorded, the agent stopped, the lock released', () => {
	it.each<{
		name: string
		script: Partial<FakeAcpScript>
		row?: Partial<PinnedAgent>
		deps?: Partial<RunnerDeps>
		refused: StationRunRefusal
		methods: string[]
	}>([
		{
			name: 'the agent answers another adapter version -> agent-refused with the version line, only initialize sent',
			script: { turns: [] },
			row: { adapterVersion: '9.9.9' },
			refused: {
				refusal: 'agent-refused',
				line: 'the agent is not the pinned adapter version: expected 9.9.9, got 1.2.3',
			},
			methods: ['initialize'],
		},
		{
			name: 'the agent asks its own sign-in at session/new -> agent-sign-in-needed naming its methods, no fallback named',
			script: {
				initialize: {
					...CLAUDE_INITIALIZE,
					authMethods: [{ id: 'claude-login', name: 'Log in with Claude' }],
				},
				session: { ...CLAUDE_SESSION, authRequiredOnNew: 'sign in first' },
				turns: [],
			},
			refused: {
				refusal: 'agent-sign-in-needed',
				line: 'the agent asks for its own sign-in (Log in with Claude): sign in through the agent itself, then run again',
			},
			methods: ['initialize', 'session/new'],
		},
		{
			name: 'the row command is not on PATH -> agent-not-installed naming the pinned adapter, no agent started',
			script: { turns: [] },
			row: { command: 'claude-agent-acp-not-installed', adapterVersion: '0.118.1' },
			refused: {
				refusal: 'agent-not-installed',
				line: 'claude-agent-acp-not-installed is not on PATH: install the pinned adapter claude-agent-acp 0.118.1 yourself; the cli never installs it',
			},
			methods: [],
		},
		{
			name: 'the agent does not offer the resolved model -> session-not-opened with the runner line, the session closed',
			script: {
				session: { ...CLAUDE_SESSION, models: [{ value: 'haiku' }, { value: 'opus' }] },
				turns: [],
			},
			refused: {
				refusal: 'session-not-opened',
				line: 'the agent did not open the session: the agent does not offer the resolved model: sonnet',
			},
			methods: ['initialize', 'session/new', 'session/close'],
		},
		{
			name: 'lot prime answers a refusal -> that refusal, no agent started',
			script: { turns: [] },
			deps: {
				prime: () => ({
					refusal: 'prime-unreadable',
					line: `lot prime gave no reading of ${STATION_LOT}: the brief is missing`,
				}),
			},
			refused: {
				refusal: 'prime-unreadable',
				line: `lot prime gave no reading of ${STATION_LOT}: the brief is missing`,
			},
			methods: [],
		},
	])('$name', async ({ script, row, deps, refused, methods }) => {
		await withStationCase({
			station: 'test-writer',
			step: 1,
			script,
			row,
			deps: () => deps ?? {},
			check: async (run) => {
				await expect(run.running).resolves.toEqual(refused)

				expect(run.recorded()).toEqual([])
				expect(run.fake.received().map((message) => message.method)).toEqual(methods)
				expect(run.locks()).toEqual([])
				await expect(eventually({ check: () => !agentAliveOf(run.fake) })).resolves.toBe(true)
			},
		})
	})
})

describe('runStation: a station start the lot refuses', () => {
	it('a start open in the lot when the run starts its own -> station-start-refused with the verb lines, no new event, the session closed, the lock gone', async () => {
		let openRun = ''
		await withStationCase({
			station: 'test-writer',
			step: 1,
			script: { turns: [sayingTurn('never prompted')] },
			deps: ({ base, lot }) => {
				// the prime the run reads is the walk's before the open start: the lot refuses the run's own
				const stale = base.prime({ lot: lot.name, cwd: lot.worktree })
				const opened = base.station({
					cwd: lot.worktree,
					words: [lot.name, 'start', 'test-writer', '--step', '1'],
				})
				openRun = opened.run ?? ''
				return { prime: () => stale }
			},
			check: async (run) => {
				const answer = await run.running

				expect(openRun).not.toBe('')
				expect(answer).toMatchObject({ refusal: 'station-start-refused' })
				const openedAt = run.recorded()[0]?.at
				const refusedLine = (answer as StationRunRefusal).line
				// the lot's own refusal of a start while an edit station is open, its first line
				expect(
					refusedLine.startsWith(
						`the station start was refused: lot station: the test-writer station of ${STATION_LOT} is open (run ${openRun}, started ${openedAt}): end it first: dialecte lot station ${STATION_LOT} end test-writer --run ${openRun}`,
					),
				).toBe(true)
				expect(run.recorded().map((event) => event.kind)).toEqual(['station.start'])
				expect(run.fake.received().map((message) => message.method)).toEqual([
					'initialize',
					'session/new',
					'session/set_config_option',
					'session/set_config_option',
					'session/close',
				])
				expect(run.locks()).toEqual([])
			},
		})
	})
})

describe('runStation: the agent started by a run', () => {
	it('any run -> the fake logs DIALECTE_RUNNER_AGENT=1 in its environment', async () => {
		await withStationCase({
			station: 'test-writer',
			step: 1,
			script: { turns: [sayingTurn('done')] },
			check: async (run) => {
				await run.running

				expect(run.fake.log()[0]).toEqual({
					kind: 'start',
					pid: expect.any(Number),
					env: { DIALECTE_RUNNER_AGENT: '1' },
				})
			},
		})
	})
})
