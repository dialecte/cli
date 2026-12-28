/** One judgement as one session of the fake agent: its answers and resends, its looks, failed runs, refusals. */
import { join } from 'node:path'

import { agentAliveOf, eventually, promptTextsOf } from '../runner/__tests__/chat-kit.ts'
import { requestsOf } from '../runner/__tests__/lifecycle-kit.ts'
import { FIRST_USAGE, SECOND_USAGE, SUMMED_TOKENS } from '../runner/__tests__/usage-kit.ts'
import { answerFaultsOf, claimOf } from './__tests__/judgement-kit.ts'
import {
	answerTextOf,
	asked,
	judgementRunOf,
	messageTurnOf,
	noFileDepsOf,
	noTierDepsOf,
	noTreeDepsOf,
	NOT_INSTALLED,
	brokenKindOf,
	OTHER_VERSION,
	ASKS_SIGN_IN,
	NO_SUCH_MODEL,
	FIRST_PROMPT_FAILURES,
	SECOND_PROMPT_FAILURES,
	SILENT_TURN,
	silentRunOf,
	TIER_LINE,
	UNKNOWN_KIND,
} from './__tests__/judgement-run-kit.ts'
import { judgementKindOf } from './judgement-kind.ts'
import { judgementPromptOf } from './judgement-prompt.ts'
import { ANSWER_FAULTS } from './judgement.constants.ts'

import { describe, expect, it } from 'vitest'

import type { RunCase } from './__tests__/judgement-run-kit.ts'
import type { JudgementKind } from './judgement.types.ts'

const SOUND = claimOf({ at: 'src/ended.ts:2' })
const SOUND_TURN = messageTurnOf({ text: answerTextOf([SOUND]) })
const NO_JSON_TURN = messageTurnOf({ text: 'All of it holds.' })
const ANSWERED = { state: 'answered', claims: [{ ...SOUND, settled: 'holds' }] }

describe('runJudgement: a sound answer -> answered, with the session tokens and served models', () => {
	it('one prompt in one session: the kind, file, tree, settled claims and what was observed', async () => {
		const { run, fake, subject, tree, bytes } = judgementRunOf({ turns: () => [SOUND_TURN] })
		const kind = judgementKindOf({ name: 'design-facts', bytes }) as JudgementKind

		await expect(run()).resolves.toEqual({
			kind,
			subject,
			tree,
			end: ANSWERED,
			refusedLooks: 0,
			observation: expect.objectContaining({
				askedTier: 'standard',
				setModel: 'sonnet',
				sessionId: 'session-claude',
				servedModels: ['model-s'],
				tokens: { input: 10, output: 20, cacheRead: 30, cacheWrite: 40, total: 100 },
				prompts: 1,
				partial: false,
			}),
		})
		expect(promptTextsOf(fake)).toEqual([
			judgementPromptOf({ kind, subject, repository: tree.root }),
		])
		await expect(eventually({ check: () => !agentAliveOf(fake) })).resolves.toBe(true)
	})

	it('the session is new, in the work tree root, with the reading tools only and no server, the agent marked as a runner one', async () => {
		const { run, fake, tree, started } = judgementRunOf({ turns: () => [SOUND_TURN] })

		await expect(run()).resolves.toMatchObject({ end: ANSWERED })

		const [opened] = requestsOf({ fake, method: 'session/new' })
		expect(opened?.params).toEqual({
			cwd: tree.root,
			mcpServers: [],
			_meta: {
				claudeCode: {
					options: expect.objectContaining({
						tools: ['Read', 'Glob', 'Grep', 'Skill'],
						allowedTools: [],
					}),
				},
			},
		})
		expect(JSON.stringify(opened?.params)).not.toContain('"sandbox"')
		expect(fake.log()[0]).toMatchObject({ env: { DIALECTE_RUNNER_AGENT: '1' } })
		expect(started).toEqual([
			{
				kind: expect.objectContaining({ name: 'design-facts' }),
				observation: expect.objectContaining({ setModel: 'sonnet', prompts: 0 }),
			},
		])
	})

	it('an answer longer than what a station keeps -> read whole', async () => {
		const long = { ...SOUND, note: 'n'.repeat(20_000) }
		const { run } = judgementRunOf({
			turns: () => [messageTurnOf({ text: answerTextOf([long]) })],
		})

		await expect(run()).resolves.toMatchObject({
			end: { state: 'answered', claims: [{ ...long, settled: 'holds' }] },
		})
	})
})

describe('runJudgement: a fault of form -> sent back once in the same session and kept in the report', () => {
	it.each<{ name: string; first: string; faults: readonly string[] }>([
		{ name: 'no JSON', first: 'All of it holds.', faults: [ANSWER_FAULTS.noJson] },
		{
			name: 'a message over 100 000 characters',
			first: answerTextOf([{ ...SOUND, note: 'n'.repeat(100_001) }]),
			faults: [ANSWER_FAULTS.cut],
		},
	])('$name, then a sound answer -> answered, the tokens of both prompts', async (given) => {
		const { run, fake } = judgementRunOf({
			turns: () => [
				messageTurnOf({ text: given.first, usage: FIRST_USAGE }),
				messageTurnOf({ text: answerTextOf([SOUND]), usage: SECOND_USAGE }),
			],
		})

		await expect(run()).resolves.toMatchObject({
			end: ANSWERED,
			refused: given.faults,
			observation: { tokens: SUMMED_TOKENS, prompts: 2 },
		})
		expect(requestsOf({ fake, method: 'session/new' })).toHaveLength(1)
		expect(promptTextsOf(fake)).toHaveLength(2)
		expect(promptTextsOf(fake)[1]).toContain(given.faults[0])
	})

	it('two faults of form -> invalid-answer with the second faults, no third prompt', async () => {
		const empty = answerTextOf([])
		const { run, fake } = judgementRunOf({
			turns: () => [NO_JSON_TURN, messageTurnOf({ text: empty }), SOUND_TURN],
		})

		await expect(run()).resolves.toMatchObject({
			end: { state: 'invalid-answer', faults: answerFaultsOf({ text: empty }) },
			refused: [ANSWER_FAULTS.noJson],
		})
		expect(promptTextsOf(fake)).toHaveLength(2)
	})

	it('an unproven claim -> answered and not sent back', async () => {
		const claim = claimOf({ at: 'src/none.ts:1' })
		const { run, fake } = judgementRunOf({
			turns: () => [messageTurnOf({ text: answerTextOf([claim]) }), SOUND_TURN],
		})

		const report = await run().catch(String)

		expect(report).toMatchObject({
			end: { state: 'answered', claims: [{ ...claim, settled: 'unproven' }] },
		})
		expect(report).not.toHaveProperty('refused')
		expect(promptTextsOf(fake)).toHaveLength(1)
	})
})

describe('runJudgement: a request the rule would hold for a person -> rejected, the run goes on', () => {
	it('a listed command, another one and a read outside are rejected, a read inside allowed, the refused look counted', async () => {
		const missing = claimOf({ result: 'not-found' })
		const { run, fake } = judgementRunOf({
			turns: ({ repository, elsewhere }) => [
				messageTurnOf({
					steps: [
						asked({ kind: 'execute', rawInput: { command: 'git status' } }),
						asked({ kind: 'execute', rawInput: { command: 'touch x' } }),
						asked({ kind: 'read', path: join(elsewhere, 'secret.txt') }),
						asked({ kind: 'read', path: join(repository, 'src', 'ended.ts') }),
					],
					text: answerTextOf([missing]),
				}),
			],
		})

		await expect(run()).resolves.toMatchObject({
			end: { state: 'answered', claims: [{ ...missing, settled: 'unproven' }] },
			refusedLooks: 1,
		})
		const answers = fake.received().flatMap((message) => (message.result ? [message.result] : []))
		expect(answers).toEqual(
			['no', 'no', 'no', 'yes'].map((optionId) => ({
				outcome: { outcome: 'selected', optionId },
			})),
		)
	})

	it('a look refused on the first prompt -> a not-found of the second answer is unproven', async () => {
		const missing = claimOf({ result: 'not-found' })
		const { run } = judgementRunOf({
			turns: ({ elsewhere }) => [
				messageTurnOf({
					steps: [asked({ kind: 'read', path: join(elsewhere, 'secret.txt') })],
					text: 'All of it holds.',
				}),
				messageTurnOf({ text: answerTextOf([missing]) }),
			],
		})

		await expect(run()).resolves.toMatchObject({
			end: { state: 'answered', claims: [{ ...missing, settled: 'unproven' }] },
			refused: [ANSWER_FAULTS.noJson],
			refusedLooks: 1,
		})
	})
})

describe('runJudgement: silence, a spent budget, a limit or an agent that exits -> failed, the agent stopped', () => {
	it.each([{ name: 'a turn silent past the stall bound' }])('$name', async () => {
		const { run, fake } = silentRunOf({ turns: [SILENT_TURN] })
		const outcome = { kind: 'stalled', silentMs: expect.any(Number) }

		await expect(run()).resolves.toMatchObject({ end: { state: 'failed', outcome } })
		expect(promptTextsOf(fake)).toHaveLength(1)
		await expect(eventually({ check: () => !agentAliveOf(fake) })).resolves.toBe(true)
	})

	it.each(FIRST_PROMPT_FAILURES)('$name', async ({ turns, bounds, outcome }) => {
		const { run, fake } = judgementRunOf({
			turns: () => turns,
			deps: (base) => ({ bounds: { ...base.bounds, ...bounds } }),
		})

		await expect(run()).resolves.toMatchObject({ end: { state: 'failed', outcome } })
		expect(promptTextsOf(fake)).toHaveLength(1)
		await expect(eventually({ check: () => !agentAliveOf(fake) })).resolves.toBe(true)
	})

	it.each([{ name: 'silence past the stall bound' }])(
		'on the second prompt, $name -> failed, the first faults kept',
		async () => {
			const { run } = silentRunOf({ turns: [NO_JSON_TURN, SILENT_TURN] })

			await expect(run()).resolves.toMatchObject({
				end: { state: 'failed', outcome: { kind: 'stalled' } },
				refused: [ANSWER_FAULTS.noJson],
			})
		},
	)

	it.each(SECOND_PROMPT_FAILURES)(
		'on the second prompt, $name -> failed, the first faults kept',
		async (given) => {
			const { run } = judgementRunOf({ turns: () => [NO_JSON_TURN, given.second] })

			await expect(run()).resolves.toMatchObject({
				end: { state: 'failed', outcome: given.outcome },
				refused: [ANSWER_FAULTS.noJson],
			})
		},
	)

	it('an interrupt mid-turn -> failed as stopped, the agent stopped, the hook removed once', async () => {
		let hook: (() => void) | undefined
		let interrupted = false
		let removed = 0
		const { run, fake } = judgementRunOf({
			turns: () => [{ steps: [{ kind: 'wait-for-cancel' }], end: { kind: 'cancelled' } }],
			deps: () => ({
				onInterrupt: (registered) => {
					hook = registered
					return () => void (removed += 1)
				},
				interrupted: () => interrupted,
			}),
		})

		const running = run().catch(String)
		const prompted = await eventually({
			check: () => requestsOf({ fake, method: 'session/prompt' }).length > 0,
		})
		interrupted = true
		hook?.()

		await expect(running).resolves.toMatchObject({
			end: { state: 'failed', outcome: { kind: 'stopped', by: 'interrupt' } },
		})
		expect({ prompted, removed }).toEqual({ prompted: true, removed: 1 })
		await expect(eventually({ check: () => !agentAliveOf(fake) })).resolves.toBe(true)
	})

	it('already interrupted when the session opens -> refused as interrupted before the start, no prompt', async () => {
		const { run, fake, started } = judgementRunOf({
			turns: () => [SOUND_TURN],
			deps: () => ({ interrupted: () => true }),
		})

		await expect(run()).resolves.toEqual({
			refusal: 'interrupted-before-start',
			line: 'the run was interrupted before its start was recorded: nothing recorded',
		})
		expect(promptTextsOf(fake)).toEqual([])
		expect(started).toEqual([])
		await expect(eventually({ check: () => !agentAliveOf(fake) })).resolves.toBe(true)
	})
})

describe('runJudgement: a kind, file or work tree that cannot be used -> refused by its own line before any agent starts', () => {
	it.each<RunCase & { name: string; refusal: Record<string, unknown> }>([
		{
			name: 'an unknown kind, all else wrong too',
			kind: 'nope',
			deps: noFileDepsOf,
			refusal: UNKNOWN_KIND,
		},
		{
			name: 'a broken kind file, all else wrong too',
			deps: (base) => ({ ...noFileDepsOf(base), kindFile: brokenKindOf }),
			refusal: {
				refusal: 'judgement-kind-broken',
				line: 'the judgement kind design-facts cannot be read: tier: slow is none of fast, standard, strong, frontier',
			},
		},
		{
			name: 'a file that cannot be judged and no work tree, its name as given',
			file: 'plans/\nDESIGN-A.md',
			deps: noFileDepsOf,
			refusal: {
				refusal: 'judgement-file-refused',
				line: 'the file plans/\nDESIGN-A.md cannot be judged: it is empty',
			},
		},
		{
			name: 'no work tree and no tier',
			deps: noTreeDepsOf,
			refusal: {
				refusal: 'judgement-no-work-tree',
				line: expect.stringMatching(
					/\/repository\/src is in no git work tree: a judgement reads the code of one$/u,
				),
			},
		},
		{
			name: 'no tier and no agent',
			deps: noTierDepsOf,
			refusal: { refusal: 'tier-unresolved', line: TIER_LINE },
		},
		{
			name: 'settings that are refused',
			deps: () => ({ tiersAt: () => ({ refusal: 'settings-refused', line: 'a bad key' }) }),
			refusal: { refusal: 'settings-refused', line: 'a bad key' },
		},
		{
			name: 'an agent that is not installed -> no line about the print form',
			...NOT_INSTALLED,
			refusal: {
				refusal: 'agent-not-installed',
				line: expect.stringMatching(
					/ is not on PATH: install the pinned adapter claude-agent-acp 1\.2\.3 yourself; the cli never installs it$/u,
				),
			},
		},
	])('$name', async ({ refusal, ...given }) => {
		const { run, fake, started } = judgementRunOf({ ...given, turns: () => [SOUND_TURN] })

		await expect(run()).resolves.toEqual(refusal)
		expect(fake.log()).toEqual([])
		expect(started).toEqual([])
	})
})

describe('runJudgement: an agent that refuses the start or the session -> the station run refusals', () => {
	it.each<RunCase & { name: string; refusal: Record<string, unknown> }>([
		{
			name: 'another adapter version',
			script: OTHER_VERSION,
			refusal: { refusal: 'agent-refused', line: expect.stringContaining('expected 1.2.3, got 9') },
		},
		{
			name: 'the agent asks for its sign-in',
			script: ASKS_SIGN_IN,
			refusal: {
				refusal: 'agent-sign-in-needed',
				line: 'the agent asks for its own sign-in (no): sign in through the agent itself, then run again',
			},
		},
		{
			name: 'a session that does not offer the model',
			script: NO_SUCH_MODEL,
			refusal: {
				refusal: 'session-not-opened',
				line: 'the agent did not open the session: the agent does not offer the resolved model: sonnet',
			},
		},
	])('$name', async ({ refusal, ...given }) => {
		const { run, fake, started } = judgementRunOf(given)

		await expect(run()).resolves.toEqual(refusal)
		expect(promptTextsOf(fake)).toEqual([])
		expect(started).toEqual([])
		await expect(eventually({ check: () => !agentAliveOf(fake) })).resolves.toBe(true)
	})
})
