/** A judgement of the fake agent and a tool call that ran without permission: it gives no answer. */
import { join } from 'node:path'

import { agentAliveOf, eventually, promptTextsOf } from '../runner/__tests__/chat-kit.ts'
import { claimOf } from './__tests__/judgement-kit.ts'
import {
	answerTextOf,
	asked,
	judgementRunOf,
	messageTurnOf,
} from './__tests__/judgement-run-kit.ts'
import { ANSWER_FAULTS } from './judgement.constants.ts'

import { describe, expect, it } from 'vitest'

import type { FakeTurn, FakeTurnStep } from '../runner/__tests__/fake-acp-script.types.ts'
import type { FakeAgent } from '../runner/__tests__/fake-agent-row.ts'
import type { JudgedFolders } from './__tests__/judgement-run-kit.ts'

const SOUND = claimOf({ at: 'src/ended.ts:2' })
const SOUND_TURN = messageTurnOf({ text: answerTextOf([SOUND]) })
const NO_JSON_TEXT = 'All of it holds.'
const ANSWERED = { state: 'answered', claims: [{ ...SOUND, settled: 'holds' }] }
const UNASKED = { state: 'failed', outcome: { kind: 'unasked-call', callKind: 'execute' } }

/** An update of the call `call-a`, as the adapter sends it. */
function updateStep(update: Record<string, unknown>): FakeTurnStep {
	const params = { sessionId: 'session-claude', update: { toolCallId: 'call-a', ...update } }
	return { kind: 'notification', method: 'session/update', params }
}

/** A command that completed, with no request of its own. */
const UNASKED_COMMAND = updateStep({
	sessionUpdate: 'tool_call',
	status: 'completed',
	title: 'pwd',
	kind: 'execute',
})

/** A command with no request of its own that ran and failed, as the adapter sends it. */
const UNASKED_FAILED_COMMAND: readonly FakeTurnStep[] = [
	updateStep({
		sessionUpdate: 'tool_call',
		status: 'pending',
		title: 'ls missing-folder',
		kind: 'execute',
		_meta: { claudeCode: { toolName: 'Bash' } },
	}),
	updateStep({
		sessionUpdate: 'tool_call_update',
		status: 'failed',
		rawOutput: 'Exit code 1\nls: missing-folder: No such file or directory',
		_meta: { claudeCode: { toolName: 'Bash' } },
	}),
]

/** A turn that goes on through the cancel and answers with `text`. */
function ignoringTurnOf(params: { steps?: readonly FakeTurnStep[]; text: string }): FakeTurn {
	return { ...messageTurnOf(params), ignoreCancel: true }
}

/** The methods the fake received that start or cancel a turn, in order. */
function turnMethodsOf(fake: FakeAgent) {
	return fake
		.received()
		.map((message) => message.method)
		.filter((method) => method === 'session/prompt' || method === 'session/cancel')
}

/** The answers the runner gave to the requests of the agent, by option. */
function answeredOptionsOf(fake: FakeAgent) {
	return fake.received().flatMap((message) => (message.result ? [message.result] : []))
}

describe('runJudgement: a call completed with no request of its own -> no answer', () => {
	it('the turn then waits -> cancelled, failed as unasked-call with its kind, recorded so, the agent gone', async () => {
		const { run, fake, kept } = judgementRunOf({
			turns: () => [
				{ steps: [UNASKED_COMMAND, { kind: 'wait-for-cancel' }], end: { kind: 'cancelled' } },
			],
		})

		const report = await run()

		expect(report).toMatchObject({ end: UNASKED })
		expect(turnMethodsOf(fake)).toEqual(['session/prompt', 'session/cancel'])
		expect(kept.at(-1)?.body.end).toMatchObject({
			state: 'failed',
			outcome: 'unasked-call',
			exactness: 'atLeast',
		})
		await expect(eventually({ check: () => !agentAliveOf(fake) })).resolves.toBe(true)
	})

	it.each<{
		name: string
		turns: readonly FakeTurn[]
		refused: readonly string[] | undefined
		prompts: number
	}>([
		{
			name: 'the agent ignores the cancel and gives a sound answer',
			turns: [ignoringTurnOf({ steps: [UNASKED_COMMAND], text: answerTextOf([SOUND]) })],
			refused: undefined,
			prompts: 1,
		},
		{
			name: 'the agent ignores the cancel and answers in a wrong form -> no second prompt',
			turns: [ignoringTurnOf({ steps: [UNASKED_COMMAND], text: NO_JSON_TEXT }), SOUND_TURN],
			refused: undefined,
			prompts: 1,
		},
		{
			name: 'the call is of the second prompt -> the faults of the first answer kept',
			turns: [
				messageTurnOf({ text: NO_JSON_TEXT }),
				ignoringTurnOf({ steps: [UNASKED_COMMAND], text: answerTextOf([SOUND]) }),
			],
			refused: [ANSWER_FAULTS.noJson],
			prompts: 2,
		},
	])('$name', async ({ turns, refused, prompts }) => {
		const { run, fake } = judgementRunOf({ turns: () => turns })

		const report = await run()

		expect({
			end: 'end' in report ? report.end : report,
			refused: 'refused' in report ? report.refused : undefined,
			prompts: promptTextsOf(fake).length,
		}).toEqual({ end: UNASKED, refused, prompts })
	})
})

describe('runJudgement: a command never asked for that ran and failed -> no answer', () => {
	it('the agent ignores the cancel and gives a sound answer -> failed as unasked-call, execute, one prompt', async () => {
		const { run, fake } = judgementRunOf({
			turns: () => [ignoringTurnOf({ steps: UNASKED_FAILED_COMMAND, text: answerTextOf([SOUND]) })],
		})

		const report = await run()

		expect({
			end: 'end' in report ? report.end : report,
			prompts: promptTextsOf(fake).length,
		}).toEqual({ end: UNASKED, prompts: 1 })
	})
})

describe('runJudgement: a refused look that completes all the same -> no answer', () => {
	it('the agent ignores the cancel and gives a sound answer -> failed as unasked-call, read, one prompt', async () => {
		const { run, fake } = judgementRunOf({
			turns: ({ repository }) => [
				ignoringTurnOf({
					steps: [
						updateStep({
							sessionUpdate: 'tool_call',
							status: 'pending',
							title: 'a read',
							kind: 'read',
						}),
						asked({ kind: 'read', path: join(repository, '..', 'elsewhere.ts') }),
						updateStep({ sessionUpdate: 'tool_call_update', status: 'completed' }),
					],
					text: answerTextOf([SOUND]),
				}),
			],
		})

		const report = await run()

		expect({
			end: 'end' in report ? report.end : report,
			prompts: promptTextsOf(fake).length,
			answers: answeredOptionsOf(fake),
		}).toEqual({
			end: { state: 'failed', outcome: { kind: 'unasked-call', callKind: 'read' } },
			prompts: 1,
			answers: [{ outcome: { outcome: 'selected', optionId: 'no' } }],
		})
	})
})

describe('runJudgement: a look, a skill load or a refused command -> answered', () => {
	it.each<{
		name: string
		turns: (folders: JudgedFolders) => readonly FakeTurn[]
		refused: readonly string[] | undefined
		prompts: number
		answers: readonly unknown[]
	}>([
		{
			name: 'a read opened on the first prompt and completed on the second, with no kind stated',
			turns: ({ repository }) => [
				messageTurnOf({
					steps: [
						updateStep({
							sessionUpdate: 'tool_call',
							status: 'pending',
							title: 'a read',
							kind: 'read',
							locations: [{ path: join(repository, 'src', 'ended.ts') }],
						}),
					],
					text: NO_JSON_TEXT,
				}),
				messageTurnOf({
					steps: [updateStep({ sessionUpdate: 'tool_call_update', status: 'completed' })],
					text: answerTextOf([SOUND]),
				}),
			],
			refused: [ANSWER_FAULTS.noJson],
			prompts: 2,
			answers: [],
		},
		{
			name: 'a skill load completed with no request, the tool named on its opening update only',
			turns: () => [
				messageTurnOf({
					steps: [
						updateStep({
							sessionUpdate: 'tool_call',
							status: 'pending',
							title: 'a skill',
							kind: 'other',
							_meta: { claudeCode: { toolName: 'Skill' } },
						}),
						updateStep({ sessionUpdate: 'tool_call_update', status: 'completed' }),
					],
					text: answerTextOf([SOUND]),
				}),
			],
			refused: undefined,
			prompts: 1,
			answers: [],
		},
		{
			name: 'a command asked, refused by the rule, its call failed',
			turns: () => [
				messageTurnOf({
					steps: [
						asked({ kind: 'execute', rawInput: { command: 'touch x' } }),
						updateStep({ sessionUpdate: 'tool_call_update', status: 'failed' }),
					],
					text: answerTextOf([SOUND]),
				}),
			],
			refused: undefined,
			prompts: 1,
			answers: [{ outcome: { outcome: 'selected', optionId: 'no' } }],
		},
	])('$name', async ({ turns, refused, prompts, answers }) => {
		const { run, fake } = judgementRunOf({ turns })

		const report = await run()

		expect({
			end: 'end' in report ? report.end : report,
			refused: 'refused' in report ? report.refused : undefined,
			prompts: promptTextsOf(fake).length,
			answers: answeredOptionsOf(fake),
		}).toEqual({ end: ANSWERED, refused, prompts, answers })
	})
})
