/**
 * `runStation` when the turn does not end well, and when the agent asks for a permission: the end's verdict and exit
 * of each failure outcome (a lower bound said in the runner record), a request answered by the
 * station's rule, and a request held for a person on one escaped line. The lines are written out here,
 * never read from the constants under test.
 */
import { permissionAnswersOf } from '../factory/runner/__tests__/chat-kit.ts'
import { RUN_BUDGET } from '../factory/runner/run-budget.constants.ts'
import { pickOf, startAndEndOf, withStationCase } from './__tests__/station-case.ts'

import { describe, expect, it } from 'vitest'

import type { FakeTurn } from '../factory/runner/__tests__/fake-acp-script.types.ts'

const SESSION = 'session-claude'
const SEEN = {
	session: SESSION,
	agent: 'claude-agent-acp',
	processStarted: expect.any(String),
	outside: { prompts: 0, answers: 0, cancels: 0 },
	tokenExactness: 'atLeast',
}

const OPTIONS = [
	{ optionId: 'allow-always-id', name: 'Always', kind: 'allow_always' },
	{ optionId: 'allow-once-id', name: 'Once', kind: 'allow_once' },
	{ optionId: 'reject-always-id', name: 'Never', kind: 'reject_always' },
	{ optionId: 'reject-once-id', name: 'No', kind: 'reject_once' },
]

describe('runStation: a turn that does not end well -> the end verdict and exit of its outcome', () => {
	it.each<{ name: string; turn: FakeTurn; verdict: string; exit: number }>([
		{
			name: 'a -32003 answer to the prompt -> rate-limited: verdict limit, exit 5',
			turn: { steps: [], end: { kind: 'error', code: -32003, message: 'rate limited' } },
			verdict: 'limit',
			exit: 5,
		},
		{
			name: 'a -32000 answer to the prompt -> sign-in-needed: verdict failed, exit 7',
			turn: { steps: [], end: { kind: 'error', code: -32000, message: 'sign in again' } },
			verdict: 'failed',
			exit: 7,
		},
		{
			name: 'a usage update over the context bound -> budget: verdict limit, exit 4',
			turn: {
				steps: [{ kind: 'usage', used: 200_000, size: 300_000 }, { kind: 'wait-for-cancel' }],
				end: { kind: 'cancelled' },
			},
			verdict: 'limit',
			exit: 4,
		},
		{
			name: 'a -32603 answer to the prompt -> agent-error: verdict failed, exit 8',
			turn: {
				steps: [],
				end: {
					kind: 'error',
					code: -32603,
					message: 'link down',
					data: { errorKind: 'transport_lost' },
				},
			},
			verdict: 'failed',
			exit: 8,
		},
		{
			name: 'a mode update to plan mid-turn -> mode-escaped: verdict failed, exit 9',
			turn: {
				steps: [{ kind: 'mode-update', modeId: 'plan' }, { kind: 'wait-for-cancel' }],
				end: { kind: 'cancelled' },
			},
			verdict: 'failed',
			exit: 9,
		},
		{
			name: 'the agent exits with code 3 mid-turn -> exited: verdict failed, exit 14',
			turn: { steps: [], end: { kind: 'exit', code: 3 } },
			verdict: 'failed',
			exit: 14,
		},
		{
			name: 'a command completed mid-turn with no request -> unasked-call: verdict failed, exit 18',
			turn: {
				steps: [
					...['tool_call', 'tool_call_update'].map(function updateStepOf(sessionUpdate) {
						const status = sessionUpdate === 'tool_call' ? 'pending' : 'completed'
						const call = { toolCallId: 'call-a', kind: 'execute', title: 'pwd', status }
						return {
							kind: 'notification' as const,
							method: 'session/update',
							params: { sessionId: SESSION, update: { sessionUpdate, ...call } },
						}
					}),
					{ kind: 'wait-for-cancel' },
				],
				end: { kind: 'cancelled' },
			},
			verdict: 'failed',
			exit: 18,
		},
	])('$name, the observation partial, no verdict origin', async ({ turn, verdict, exit }) => {
		await withStationCase({
			station: 'test-writer',
			step: 1,
			script: { turns: [turn] },
			check: async (run) => {
				await run.running

				expect(
					pickOf({
						event: startAndEndOf(run.recorded()).end,
						keys: ['kind', 'verdict', 'exit', 'agent', 'runner'],
					}),
				).toEqual({
					kind: 'station.end',
					verdict,
					exit,
					runner: SEEN,
				})
			},
		})
	})
})

describe('runStation: a permission request the station rule answers -> the option of its kind, the turn goes on', () => {
	it.each<{
		name: string
		station: string
		step?: number
		round?: number
		text: string
		optionId: string
	}>([
		{
			name: 'a review station asks an edit inside its worktree -> reject_once chosen',
			station: 'reviewer',
			round: 1,
			text: 'Nothing to change.\nverdict: approve',
			optionId: 'reject-once-id',
		},
		{
			name: 'an edit station asks an edit inside its worktree -> allow_once chosen',
			station: 'test-writer',
			step: 1,
			text: 'Edited.',
			optionId: 'allow-once-id',
		},
	])('$name', async ({ station, step, round, text, optionId }) => {
		await withStationCase({
			station,
			step,
			round,
			script: (lot) => ({
				turns: [
					{
						steps: [
							{
								kind: 'permission',
								options: OPTIONS,
								toolCall: {
									kind: 'edit',
									title: 'Edit a file',
									locations: [{ path: `${lot.worktree}/src/a.ts` }],
								},
							},
							{ kind: 'chunk', text },
						],
						end: { kind: 'result', stopReason: 'end_turn' },
					},
				],
			}),
			check: async (run) => {
				await expect(run.running).resolves.toMatchObject({ result: { exit: 0 } })

				expect(permissionAnswersOf(run.fake)).toEqual([{ outcome: 'selected', optionId }])
			},
		})
	})
})

describe('runStation: an execute request -> held for a person on one line, every control character shown escaped', () => {
	it.each<{ name: string; title: string; command: string; shown: string }>([
		{
			name: 'a command of 300 characters -> the line holds the command in full',
			title: 'Run the tests',
			command: `echo ${'a'.repeat(295)}`,
			shown: `Run the tests, command: echo ${'a'.repeat(295)} [not on this station's list]`,
		},
		{
			name: 'a title with a carriage return and ESC, a command with a line feed -> one line showing \\u{d}, \\u{1b} and \\u{a}',
			title: 'Run\r\u001b[2Jtests',
			command: 'echo one\necho two',
			shown: 'Run\\u{d}\\u{1b}[2Jtests, command: echo one\\u{a}echo two [not one plain command]',
		},
	])('$name, nobody answers, the run ends stalled', async ({ title, command, shown }) => {
		await withStationCase({
			station: 'test-writer',
			step: 1,
			bounds: { stallMs: 500, budget: RUN_BUDGET },
			script: {
				turns: [
					{
						steps: [
							{
								kind: 'permission',
								options: OPTIONS,
								toolCall: { kind: 'execute', title, rawInput: { command } },
							},
						],
						end: { kind: 'result', stopReason: 'end_turn' },
					},
				],
			},
			check: async (run) => {
				await run.running

				const asked = run.lines.filter((line) => line.startsWith('?'))
				const request = /^\? runner: permission (\S+) held /.exec(asked[0] ?? '')?.[1] ?? ''
				expect(asked).toEqual([
					`? runner: permission ${request} held (execute): ${shown}: answer with dialecte runner answer ${SESSION} ${request} allow|reject`,
				])
				expect(startAndEndOf(run.recorded()).end).toMatchObject({ exit: 11, verdict: 'failed' })
				expect(permissionAnswersOf(run.fake)).toEqual([{ outcome: 'cancelled' }])
			},
		})
	})
})
