/**
 * Permission requests on the chat seam (design SO4-A rules R16, R17, cases D-1 to D-4): answered by rule with a once
 * option (never an always one), held with a runner id for an outside answer, cancelled on cancel.
 * `permissionOptionOf` is pure: its table is direct.
 */
import { readFileSync } from 'node:fs'

import { faultLinesOf, schemaFaultsOf } from '../json-schema/schema-faults.ts'
import {
	eventually,
	openedOf,
	permissionAnswersOf,
	promptTextsOf,
	scriptOf,
	summaryOf,
	turnOf,
} from './__tests__/chat-kit.ts'
import { lifecycleKitOf, openOf, requestsOf } from './__tests__/lifecycle-kit.ts'
import { permissionOptionOf } from './permission-choice.ts'

import { afterEach, describe, expect, it } from 'vitest'

import type {
	PermissionOutcome,
	PermissionRequest,
	PermissionRule,
	PromptOutcome,
	RunnerEvent,
	RunnerSession,
} from './runner.types.ts'

const kit = lifecycleKitOf()

afterEach(async () => {
	await kit.cleanup()
})

type Options = PermissionRequest['options']

/** The JSON-RPC id the fake gives its first request to the client. */
const AGENT_REQUEST_ID = 1000

const ENDED: PromptOutcome = { kind: 'ended', stopReason: 'end_turn' }

const ALL_KINDS: Options = [
	{ optionId: 'allow-always-id', name: 'Always', kind: 'allow_always' },
	{ optionId: 'allow-once-id', name: 'Once', kind: 'allow_once' },
	{ optionId: 'reject-always-id', name: 'Never', kind: 'reject_always' },
	{ optionId: 'reject-once-id', name: 'No', kind: 'reject_once' },
]

function without(params: { kinds: readonly string[] }): Options {
	return ALL_KINDS.filter((option) => !params.kinds.includes(option.kind))
}

const CANCELLED: PermissionOutcome = { outcome: 'cancelled' }
function selected(optionId: string): PermissionOutcome {
	return { outcome: 'selected', optionId }
}

describe('permissionOptionOf: a decision -> an option of the once kind, never an always one (R16)', () => {
	it.each<{
		name: string
		options: Options
		decision: 'allow' | 'reject'
		outcome: PermissionOutcome
	}>([
		{
			name: 'allow -> allow_once, never allow_always',
			options: ALL_KINDS,
			decision: 'allow',
			outcome: selected('allow-once-id'),
		},
		{
			name: 'reject -> reject_once, never reject_always',
			options: ALL_KINDS,
			decision: 'reject',
			outcome: selected('reject-once-id'),
		},
		{
			name: 'two allow_once options -> the first',
			options: [
				{ optionId: 'first-id', name: 'A', kind: 'allow_once' },
				{ optionId: 'second-id', name: 'B', kind: 'allow_once' },
			],
			decision: 'allow',
			outcome: selected('first-id'),
		},
		{
			name: 'allow without allow_once -> reject_once',
			options: without({ kinds: ['allow_once'] }),
			decision: 'allow',
			outcome: selected('reject-once-id'),
		},
		{
			name: 'allow without allow_once or reject_once -> cancelled',
			options: without({ kinds: ['allow_once', 'reject_once'] }),
			decision: 'allow',
			outcome: CANCELLED,
		},
		{
			name: 'reject without reject_once -> cancelled, not an always option',
			options: without({ kinds: ['reject_once'] }),
			decision: 'reject',
			outcome: CANCELLED,
		},
		{ name: 'no options at all -> cancelled', options: [], decision: 'allow', outcome: CANCELLED },
	])('$name', ({ options, decision, outcome }) => {
		expect(permissionOptionOf({ options, decision })).toEqual(outcome)
	})
})

/** A rule that records the requests it sees and answers `answer`. */
function ruleOf(params: {
	answer: 'allow' | 'reject' | 'ask'
	because?: string
	seen?: PermissionRequest[]
}): PermissionRule {
	const { answer, because, seen } = params
	return function answered({ request }) {
		seen?.push(request)
		return { decision: answer, ...(because !== undefined && { because }) }
	}
}

describe('a permission request answered by rule', () => {
	it.each<{
		name: string
		options: Options
		rule: 'allow' | 'reject'
		sent: PermissionOutcome
		decision: 'allow' | 'reject' | 'cancelled'
	}>([
		{
			name: 'allow -> the allow_once option',
			options: ALL_KINDS,
			rule: 'allow',
			sent: selected('allow-once-id'),
			decision: 'allow',
		},
		{
			name: 'reject -> the reject_once option',
			options: ALL_KINDS,
			rule: 'reject',
			sent: selected('reject-once-id'),
			decision: 'reject',
		},
		{
			name: 'allow with no allow_once -> rejected',
			options: without({ kinds: ['allow_once'] }),
			rule: 'allow',
			sent: selected('reject-once-id'),
			decision: 'reject',
		},
		{
			name: 'reject with no reject_once -> cancelled sent (the fail-closed answer)',
			options: without({ kinds: ['reject_once'] }),
			rule: 'reject',
			sent: CANCELLED,
			decision: 'cancelled',
		},
	])(
		'$name; the turn goes on, the answer is an event by rule',
		async ({ options, rule, sent, decision }) => {
			const seen: PermissionRequest[] = []
			const { fake, session } = await openedOf({
				kit,
				script: scriptOf({ turns: [turnOf({ steps: [{ kind: 'permission', options }] })] }),
				open: { ...openOf(), permissionRule: ruleOf({ answer: rule, seen }) },
			})
			const events: RunnerEvent[] = []
			expect(session.subscribe({ listener: (event) => events.push(event) })).toEqual(
				expect.any(Function),
			)

			await expect(session.prompt({ text: 'first', from: 'outside' })).resolves.toEqual(ENDED)

			expect(permissionAnswersOf(fake)).toEqual([sent])
			expect(seen).toEqual([expect.objectContaining({ sessionId: 'session-a', options })])
			expect(events.map(summaryOf)).toContain(`permission-answered:${decision}:rule`)
			expect(session.pendingPermissions()).toEqual([])
		},
	)
})

describe('a permission request held for an outside answer', () => {
	it('rule ask -> pending with a runner id; an outside reject sends reject_once, the entry is gone, a second answer is not-pending', async () => {
		const { fake, session } = await openedOf({
			kit,
			script: scriptOf({
				turns: [turnOf({ steps: [{ kind: 'permission', options: ALL_KINDS }] })],
			}),
			open: { ...openOf(), permissionRule: ruleOf({ answer: 'ask' }) },
		})
		const events: RunnerEvent[] = []
		expect(session.subscribe({ listener: (event) => events.push(event) })).toEqual(
			expect.any(Function),
		)
		const running = session.prompt({ text: 'first', from: 'outside' })
		await expect(
			eventually({ check: () => session.pendingPermissions().length === 1 }),
		).resolves.toBe(true)

		const [pending] = session.pendingPermissions()
		const requestId = pending?.requestId ?? ''
		expect(pending).toEqual({
			requestId: expect.any(String),
			request: expect.objectContaining({ sessionId: 'session-a', options: ALL_KINDS }),
		})
		expect(requestId).not.toBe(String(AGENT_REQUEST_ID))
		expect(permissionAnswersOf(fake)).toEqual([])
		expect(session.answerPermission({ requestId, decision: 'reject' })).toEqual({
			kind: 'answered',
		})
		await expect(running).resolves.toEqual(ENDED)

		expect(permissionAnswersOf(fake)).toEqual([selected('reject-once-id')])
		expect(session.pendingPermissions()).toEqual([])
		expect(session.answerPermission({ requestId, decision: 'reject' })).toEqual({
			kind: 'not-pending',
		})
		expect(events.map(summaryOf)).toContain('permission-answered:reject:outside')
		expect(events.find((event) => event.kind === 'permission-asked')).toMatchObject({ requestId })
	})

	it('an outside allow -> allow_once sent, never allow_always', async () => {
		const { fake, session } = await openedOf({
			kit,
			script: scriptOf({
				turns: [turnOf({ steps: [{ kind: 'permission', options: ALL_KINDS }] })],
			}),
			open: { ...openOf(), permissionRule: ruleOf({ answer: 'ask' }) },
		})
		const running = session.prompt({ text: 'first', from: 'outside' })
		await eventually({ check: () => session.pendingPermissions().length === 1 })

		const requestId = session.pendingPermissions()[0]?.requestId ?? ''
		expect(session.answerPermission({ requestId, decision: 'allow' })).toEqual({ kind: 'answered' })
		await expect(running).resolves.toEqual(ENDED)

		expect(permissionAnswersOf(fake)).toEqual([selected('allow-once-id')])
	})

	it('an id the runner never gave -> not-pending', async () => {
		const { session } = await openedOf({ kit, script: scriptOf({ turns: [turnOf({})] }) })

		expect(session.answerPermission({ requestId: 'no-such-id', decision: 'allow' })).toEqual({
			kind: 'not-pending',
		})
		await expect(session.prompt({ text: 'first', from: 'outside' })).resolves.toEqual(ENDED)
	})

	it('cancel with a permission pending -> answered cancelled by the runner, the entry closed, then the turn ends cancelled', async () => {
		const { fake, session } = await openedOf({
			kit,
			script: scriptOf({
				turns: [turnOf({ steps: [{ kind: 'permission', options: ALL_KINDS }] })],
			}),
			open: { ...openOf(), permissionRule: ruleOf({ answer: 'ask' }) },
		})
		const events: RunnerEvent[] = []
		expect(session.subscribe({ listener: (event) => events.push(event) })).toEqual(
			expect.any(Function),
		)
		const running = session.prompt({ text: 'first', from: 'outside' })
		await eventually({ check: () => session.pendingPermissions().length === 1 })
		const requestId = session.pendingPermissions()[0]?.requestId ?? ''

		await expect(session.cancel()).resolves.toBeUndefined()
		await expect(running).resolves.toEqual({ kind: 'cancelled' })

		expect(permissionAnswersOf(fake)).toEqual([CANCELLED])
		expect(session.pendingPermissions()).toEqual([])
		expect(session.answerPermission({ requestId, decision: 'allow' })).toEqual({
			kind: 'not-pending',
		})
		const answered = events
			.map(summaryOf)
			.filter((line) => line.startsWith('permission-answered') || line.startsWith('prompt-ended'))
		expect(answered).toEqual(['permission-answered:cancelled:runner', 'prompt-ended:cancelled'])
		expect(promptTextsOf(fake)).toEqual(['first'])
	})
})

/** The faults of one event against the event shape of the runner schema. */
function eventFaultsOf(event: RunnerEvent | undefined): readonly string[] {
	const file = new URL('runner.schema.json', import.meta.url)
	const { $defs } = JSON.parse(readFileSync(file, 'utf8')) as { $defs: unknown }
	const schema = { $defs, $ref: '#/$defs/event' }
	const schemas = { 'event.schema.json': schema }
	return faultLinesOf({ faults: schemaFaultsOf({ value: event, schema, schemas }) })
}

/** No answer from outside: the rule has answered. */
async function noOutsideAnswer(): Promise<void> {}

/** Allows the one held request once it is pending. */
async function allowHeld(session: RunnerSession): Promise<void> {
	await eventually({ check: () => session.pendingPermissions().length === 1 })
	const requestId = session.pendingPermissions()[0]?.requestId ?? ''
	session.answerPermission({ requestId, decision: 'allow' })
}

describe('a permission request with a reason -> the events name it and the schema accepts them', () => {
	it.each<{
		name: string
		answer: 'allow' | 'reject' | 'ask'
		because?: string
		events: readonly Record<string, unknown>[]
		outside(session: RunnerSession): Promise<void>
	}>([
		{
			name: 'allow by the rule with a reason -> the answered event names it',
			answer: 'allow',
			because: 'git-status',
			events: [{ kind: 'permission-answered', decision: 'allow', by: 'rule' }],
			outside: noOutsideAnswer,
		},
		{
			name: 'reject by the rule with a reason -> the answered event names it',
			answer: 'reject',
			because: 'protected-path',
			events: [{ kind: 'permission-answered', decision: 'reject', by: 'rule' }],
			outside: noOutsideAnswer,
		},
		{
			name: 'held with a reason -> the asked event names it, the outside answer does not',
			answer: 'ask',
			because: 'no-rule',
			events: [
				{ kind: 'permission-asked' },
				{ kind: 'permission-answered', decision: 'allow', by: 'outside' },
			],
			outside: allowHeld,
		},
	])('$name', async ({ answer, because, events: expected, outside }) => {
		const { session } = await openedOf({
			kit,
			script: scriptOf({
				turns: [turnOf({ steps: [{ kind: 'permission', options: ALL_KINDS }] })],
			}),
			open: { ...openOf(), permissionRule: ruleOf({ answer, because }) },
		})
		const events: RunnerEvent[] = []
		session.subscribe({ listener: (event) => events.push(event) })
		const running = session.prompt({ text: 'first', from: 'outside' })
		await outside(session)
		await running

		const permissions = events.filter((event) => event.kind.startsWith('permission-'))
		expect(permissions).toEqual(expected.map((event) => expect.objectContaining(event) as unknown))
		expect(permissions.map((event) => Reflect.get(event, 'because'))).toEqual(
			expected.map((event) => (event.by === 'outside' ? undefined : because)),
		)
		expect(permissions.map(eventFaultsOf)).toEqual(expected.map(() => []))
	})
})

describe('close with prompts in flight and a permission held', () => {
	it('one prompt running on a held permission and one queued -> both settle cancelled, the permission settled, then session/close sent', async () => {
		const { fake, session } = await openedOf({
			kit,
			script: scriptOf({
				turns: [
					turnOf({ steps: [{ kind: 'permission', options: ALL_KINDS }] }),
					turnOf({ end: { kind: 'cancelled' } }),
				],
			}),
			open: { ...openOf(), permissionRule: ruleOf({ answer: 'ask' }) },
		})
		const settled: PromptOutcome[] = []
		const running = session.prompt({ text: 'first', from: 'outside' }).then((outcome) => {
			settled.push(outcome)
		})
		const queued = session.prompt({ text: 'second', from: 'outside' }).then((outcome) => {
			settled.push(outcome)
		})
		await eventually({ check: () => session.pendingPermissions().length === 1 })

		await Promise.race([
			session.close(),
			new Promise<void>((resolve) => setTimeout(resolve, 1_500)),
		])
		await eventually({ check: () => settled.length === 2, milliseconds: 1_500 })

		expect({
			settled,
			pending: session.pendingPermissions(),
			answers: permissionAnswersOf(fake),
			closes: requestsOf({ fake, method: 'session/close' }).length,
		}).toEqual({
			settled: [{ kind: 'cancelled' }, { kind: 'cancelled' }],
			pending: [],
			answers: [CANCELLED],
			closes: 1,
		})
		void running
		void queued
	})
})
