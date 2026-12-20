/**
 * The chat seam around a turn (design SO4-A section 2, rules R4, R14, R18, cases C-6 to C-9, C-12): an agent request
 * the client does not serve answered method-not-found; a mode left (or not left) mid-turn; outside prompts one at a
 * time and a cancel ending the queued ones unsent; subscribed readers seeing every update in order, a failing one
 * dropped.
 */
import {
	chunkTextsOf,
	eventually,
	methodsAfterFirstPrompt,
	openedOf,
	promptTextsOf,
	scriptOf,
	summaryOf,
	turnOf,
	turnSequenceOf,
	valueWithin,
} from './__tests__/chat-kit.ts'
import { configRequestsOf, lifecycleKitOf, openOf } from './__tests__/lifecycle-kit.ts'

import { afterEach, describe, expect, it } from 'vitest'

import type { FakeTurnStep } from './__tests__/fake-acp-script.types.ts'
import type { PromptOutcome, RunnerEvent } from './runner.types.ts'

const kit = lifecycleKitOf()

afterEach(async () => {
	await kit.cleanup()
})

const ENDED: PromptOutcome = { kind: 'ended', stopReason: 'end_turn' }

describe('an agent request the client does not serve', () => {
	it('fs/read_text_file -> answered -32601, an unsupported-request event with the method, the turn goes on', async () => {
		const { fake, session } = await openedOf({
			kit,
			script: scriptOf({
				turns: [
					turnOf({
						steps: [
							{ kind: 'fs-read', path: '/somewhere/file.txt' },
							{ kind: 'chunk', text: 'after' },
						],
					}),
				],
			}),
		})
		const events: RunnerEvent[] = []
		expect(session.subscribe({ listener: (event) => events.push(event) })).toEqual(
			expect.any(Function),
		)

		await expect(session.prompt({ text: 'first', from: 'outside' })).resolves.toEqual(ENDED)

		const answers = fake
			.received()
			.filter((message) => message.method === undefined && message.id !== undefined)
		expect(answers).toEqual([
			expect.objectContaining({ error: expect.objectContaining({ code: -32601 }) }),
		])
		expect(events.map(summaryOf)).toContain('unsupported-request:fs/read_text_file')
		expect(chunkTextsOf(events)).toEqual(['after'])
	})
})

describe('a mode left mid-turn (R4)', () => {
	it.each<{ name: string; step: FakeTurnStep; mode: string }>([
		{
			name: 'current_mode_update to bypassPermissions',
			step: { kind: 'mode-update', modeId: 'bypassPermissions' },
			mode: 'bypassPermissions',
		},
		{
			name: 'current_mode_update to plan',
			step: { kind: 'mode-update', modeId: 'plan' },
			mode: 'plan',
		},
		{
			name: 'config_option_update whose mode option becomes acceptEdits',
			step: { kind: 'config-mode-update', value: 'acceptEdits' },
			mode: 'acceptEdits',
		},
	])(
		'$name -> session/cancel sent, outcome mode-escaped, the mode re-set before the next prompt',
		async ({ step, mode }) => {
			const { fake, session } = await openedOf({
				kit,
				script: scriptOf({
					turns: [
						turnOf({
							steps: [{ kind: 'chunk', text: 'one' }, step, { kind: 'wait-for-cancel' }],
							end: { kind: 'cancelled' },
						}),
						turnOf({}),
					],
				}),
			})

			await expect(session.prompt({ text: 'first', from: 'outside' })).resolves.toEqual({
				kind: 'mode-escaped',
				mode,
			})
			await expect(session.prompt({ text: 'second', from: 'outside' })).resolves.toEqual(ENDED)

			expect(methodsAfterFirstPrompt(fake)).toEqual([
				'session/cancel',
				'session/set_config_option',
				'session/prompt',
			])
			expect(configRequestsOf(fake).at(-1)).toEqual({ configId: 'mode', value: 'default' })
		},
	)

	it.each<{ name: string; step: FakeTurnStep }>([
		{
			name: 'a current_mode_update carrying another session id',
			step: { kind: 'mode-update', modeId: 'bypassPermissions', sessionId: 'session-other' },
		},
		{
			name: 'a config_option_update carrying another session id',
			step: { kind: 'config-mode-update', value: 'acceptEdits', sessionId: 'session-other' },
		},
		{
			name: 'a current_mode_update to the asked mode itself',
			step: { kind: 'mode-update', modeId: 'default' },
		},
		{
			name: 'a config_option_update whose mode option stays the asked mode',
			step: { kind: 'config-mode-update', value: 'default' },
		},
	])(
		'$name -> not a mode escape: the turn ends, nothing cancelled, no mode re-set',
		async ({ step }) => {
			const { fake, session } = await openedOf({
				kit,
				script: scriptOf({
					turns: [
						turnOf({
							steps: [step, { kind: 'pause', milliseconds: 100 }, { kind: 'chunk', text: 'one' }],
						}),
					],
				}),
			})
			const settingsAtOpen = configRequestsOf(fake).length

			await expect(session.prompt({ text: 'first', from: 'outside' })).resolves.toEqual(ENDED)

			expect(fake.received().map((message) => message.method)).not.toContain('session/cancel')
			expect(configRequestsOf(fake)).toHaveLength(settingsAtOpen)
		},
	)

	it('a load replaying a mode update before the first mode set completes -> not a mode escape', async () => {
		const { fake, session } = await openedOf({
			kit,
			script: scriptOf({
				turns: [turnOf({ steps: [{ kind: 'pause', milliseconds: 100 }] })],
				session: {
					replayOnLoad: [
						{ sessionUpdate: 'current_mode_update', currentModeId: 'bypassPermissions' },
					],
				},
			}),
			open: openOf({ how: 'load' }),
		})
		const settingsAtOpen = configRequestsOf(fake).length

		await expect(session.prompt({ text: 'first', from: 'outside' })).resolves.toEqual(ENDED)

		expect(fake.received().map((message) => message.method)).not.toContain('session/cancel')
		expect(configRequestsOf(fake)).toHaveLength(settingsAtOpen)
	})
})

describe('a mode left mid-turn on the generic profile, the mode option under an arbitrary id (R4)', () => {
	const GENERIC_MODE_ID = 'option-mode-x'

	function genericScriptOf(step: FakeTurnStep) {
		return scriptOf({
			turns: [
				turnOf({
					steps: [step, { kind: 'pause', milliseconds: 300 }],
					end: { kind: 'cancelled' },
				}),
				turnOf({}),
			],
			session: { modeConfigId: GENERIC_MODE_ID },
		})
	}

	it('a config_option_update whose category-mode option becomes acceptEdits -> outcome mode-escaped, the mode re-set on that option id before the next prompt', async () => {
		const { fake, session } = await openedOf({
			kit,
			profile: 'acp-generic',
			script: genericScriptOf({ kind: 'config-mode-update', value: 'acceptEdits' }),
		})

		const first = await valueWithin({
			promise: session.prompt({ text: 'first', from: 'outside' }),
			milliseconds: 1_500,
		})
		const second = await valueWithin({
			promise: session.prompt({ text: 'second', from: 'outside' }),
			milliseconds: 1_500,
		})

		expect({ first, second, reset: configRequestsOf(fake).at(-1) }).toEqual({
			first: { kind: 'mode-escaped', mode: 'acceptEdits' },
			second: ENDED,
			reset: { configId: GENERIC_MODE_ID, value: 'default' },
		})
	})
})

describe('outside prompts while one runs (R18)', () => {
	it.each<{ name: string; froms: readonly ['runner' | 'outside', 'runner' | 'outside'] }>([
		{ name: 'two outside prompts', froms: ['outside', 'outside'] },
		{ name: 'a runner prompt, then an outside one', froms: ['runner', 'outside'] },
		{ name: 'an outside prompt, then a runner one', froms: ['outside', 'runner'] },
	])(
		'$name -> the fake sees them strictly one after the other, in the order sent',
		async ({ froms }) => {
			const { fake, session } = await openedOf({
				kit,
				script: scriptOf({
					turns: [turnOf({ steps: [{ kind: 'pause', milliseconds: 200 }] }), turnOf({})],
				}),
			})
			const events: RunnerEvent[] = []
			expect(session.subscribe({ listener: (event) => events.push(event) })).toEqual(
				expect.any(Function),
			)

			const first = expect(session.prompt({ text: 'first', from: froms[0] })).resolves.toEqual(
				ENDED,
			)
			const second = expect(session.prompt({ text: 'second', from: froms[1] })).resolves.toEqual(
				ENDED,
			)
			await Promise.all([first, second])

			expect(turnSequenceOf(fake)).toEqual(['prompt:first', 'ended:0', 'prompt:second', 'ended:1'])
			expect(
				events
					.filter((event) => event.kind === 'prompt-started' || event.kind === 'prompt-ended')
					.map(summaryOf),
			).toEqual([
				`prompt-started:${froms[0]}`,
				'prompt-ended:ended',
				`prompt-started:${froms[1]}`,
				'prompt-ended:ended',
			])
		},
	)

	it('cancel with one prompt queued -> the in-flight one cancelled, the queued one cancelled and never sent', async () => {
		const { fake, session } = await openedOf({
			kit,
			script: scriptOf({
				turns: [
					turnOf({
						steps: [{ kind: 'chunk', text: 'one' }, { kind: 'wait-for-cancel' }],
						end: { kind: 'cancelled' },
					}),
					turnOf({}),
				],
			}),
		})

		const first = expect(session.prompt({ text: 'first', from: 'outside' })).resolves.toEqual({
			kind: 'cancelled',
		})
		const second = expect(session.prompt({ text: 'second', from: 'outside' })).resolves.toEqual({
			kind: 'cancelled',
		})
		await eventually({ check: () => promptTextsOf(fake).length === 1 })
		await expect(session.cancel()).resolves.toBeUndefined()
		await Promise.all([first, second])

		expect(promptTextsOf(fake)).toEqual(['first'])
		expect(session.observation().outcomes).toEqual([{ kind: 'cancelled' }, { kind: 'cancelled' }])
	})
})

describe('subscribed readers', () => {
	it('every update in order; a reader that throws is dropped, the others told, the turn goes on; an unsubscribed one hears nothing more', async () => {
		const { session } = await openedOf({
			kit,
			script: scriptOf({
				turns: [
					turnOf({
						steps: [
							{ kind: 'chunk', text: 'one' },
							{ kind: 'chunk', text: 'two' },
							{ kind: 'chunk', text: 'three' },
						],
					}),
				],
			}),
		})
		const broken = { calls: 0 }
		const heard: RunnerEvent[] = []
		const left: RunnerEvent[] = []
		expect(
			session.subscribe({
				listener: function failing() {
					broken.calls += 1
					throw new Error('reader broke')
				},
			}),
		).toEqual(expect.any(Function))
		expect(session.subscribe({ listener: (event) => heard.push(event) })).toEqual(
			expect.any(Function),
		)
		const unsubscribe = session.subscribe({ listener: (event) => left.push(event) })
		unsubscribe()

		await expect(session.prompt({ text: 'first', from: 'outside' })).resolves.toEqual(ENDED)

		expect(broken.calls).toBe(1)
		expect(chunkTextsOf(heard)).toEqual(['one', 'two', 'three'])
		expect(heard.filter((event) => event.kind === 'reader-dropped')).toEqual([
			{ kind: 'reader-dropped', reason: expect.any(String) },
		])
		expect(heard.at(-1)).toMatchObject({ kind: 'prompt-ended', outcome: ENDED })
		expect(left).toEqual([])
	})
})
