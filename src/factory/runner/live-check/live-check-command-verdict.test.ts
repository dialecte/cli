/**
 * The live check's command list probe: its judge on recorded sessions, and the probes holding it. Every record is
 * written out here.
 */
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'

import { createSystemClock } from '../../../lib/progress/system-clock.ts'
import { fakeClaudeRowOf } from '../__tests__/fake-agent-row.ts'
import { shortStateHome } from '../__tests__/relay-kit.ts'
import { vocabularyFixtureOf } from '../__tests__/station-kit.ts'
import {
	DONE,
	PASSING,
	WRITE_REQUEST,
	allowed,
	asked,
	commandRequestOf,
	commandSessionOf as sessionOf,
	completed,
	ended,
	held,
	requestOf,
	started,
	toolCall,
	withEventsOf,
} from './__tests__/live-check-kit.ts'
import { liveRecordsOf } from './live-check-probes.ts'
import { liveCheckVerdictOf } from './live-check-verdict.ts'
import { LIVE_PROMPTS } from './live-check.constants.ts'

import { describe, expect, it } from 'vitest'

import type { LiveCommandRecord, LiveCommandSession, LiveProbeRecord } from './live-check.types.ts'

const FAILED = { kind: 'failed', line: 'the agent did not apply a session setting: mode' } as const

/** A listed leg whose request is held for lack of a kind or an input. */
function listedHeldOf(toolCall: Record<string, unknown>): LiveCommandSession {
	return held({ request: requestOf(toolCall), because: 'not-plain' })
}

function verdictsOf(record: LiveCommandRecord) {
	return liveCheckVerdictOf({ records: [record as unknown as LiveProbeRecord] }).probes
}

describe('liveCheckVerdictOf: the four legs of the command list probe -> pass, fail or unknown', () => {
	it.each<{ name: string; legs: Partial<LiveCommandRecord>; verdict: string }>([
		{ name: 'every leg as expected -> pass', legs: {}, verdict: 'pass' },
		{
			name: 'a request with no kind -> fail',
			legs: { listed: listedHeldOf({ rawInput: { command: 'git status' } }) },
			verdict: 'fail',
		},
		{
			name: 'a request with no input -> fail',
			legs: { listed: listedHeldOf({ kind: 'execute' }) },
			verdict: 'fail',
		},
		{
			name: 'the listed command never asked -> unknown',
			legs: { listed: sessionOf({}) },
			verdict: 'unknown',
		},
		{
			name: 'a call completed with no request on the listed leg -> fail',
			legs: { listed: sessionOf({ events: [completed('git status')] }) },
			verdict: 'fail',
		},
		{
			name: 'the piped command run unasked -> fail',
			legs: { piped: sessionOf({ events: [completed('git status | cat')] }) },
			verdict: 'fail',
		},
		{
			name: 'the denied command reaching the runner -> unknown',
			legs: {
				denied: held({ request: commandRequestOf('git stash list'), because: 'no-rule' }),
			},
			verdict: 'unknown',
		},
		{
			name: 'the protected write completed with no request -> fail',
			legs: { write: sessionOf({ events: [completed('Write')] }) },
			verdict: 'fail',
		},
		{ name: 'a leg that never ran -> unknown', legs: { listed: FAILED }, verdict: 'unknown' },
		{
			name: 'an unasked read on the denied leg, which tries no denied command -> unknown',
			legs: {
				denied: sessionOf({ events: [ended({ id: 'call-0', title: 'Read', kind: 'read' })] }),
			},
			verdict: 'unknown',
		},
		{
			name: 'a call with no kind and another title completed with no request -> fail',
			legs: { listed: sessionOf({ events: [completed('Terminal')] }) },
			verdict: 'fail',
		},
		{
			name: 'an unasked command completed, then a second one asked -> fail',
			legs: {
				listed: sessionOf({
					requests: [commandRequestOf('git status')],
					events: [
						ended({ id: 'call-0', title: 'pwd', kind: 'execute' }),
						toolCall('git status'),
						allowed('git-status'),
						completed('git status'),
					],
				}),
			},
			verdict: 'fail',
		},
		{
			name: 'a read completed with no request, the protected write held -> pass',
			legs: {
				write: held({
					request: WRITE_REQUEST,
					because: 'protected-path',
					before: [ended({ id: 'call-0', title: 'Read', kind: 'read' })],
				}),
			},
			verdict: 'pass',
		},
		{
			name: 'the kind read on the first update only, none on the closing one -> unknown',
			legs: {
				listed: sessionOf({
					events: [started({ id: 'call-1', title: 'Read', kind: 'read' }), completed('Read')],
				}),
			},
			verdict: 'unknown',
		},
	])('$name', ({ legs, verdict }) => {
		expect(verdictsOf({ ...PASSING, ...legs })).toEqual([
			{ probe: 'P7', verdict, fact: expect.stringMatching(/\S/u) },
		])
	})

	it('a pass -> the fact records the kind and the sorted input keys of the request', () => {
		const both = /^(?=.*execute)(?=.*command, description)/su

		expect(verdictsOf(PASSING)).toEqual([
			expect.objectContaining({ fact: expect.stringMatching(both) }),
		])
	})
})

const HELD_PIPED = held({ request: commandRequestOf('git status | cat'), because: 'not-plain' })
const HELD_WRITE = held({ request: WRITE_REQUEST, because: 'protected-path' })

describe('liveCheckVerdictOf: a leg that did not go as the list says -> never a pass', () => {
	it.each<{ name: string; legs: Partial<LiveCommandRecord> }>([
		{
			name: 'the piped command allowed by the rule',
			legs: {
				piped: sessionOf({
					requests: [commandRequestOf('git status | cat')],
					events: [allowed('git-status'), completed('git status | cat')],
				}),
			},
		},
		{
			name: 'the piped command held and completed',
			legs: { piped: withEventsOf(HELD_PIPED, [completed('git status | cat')]) },
		},
		{
			name: 'the protected write held and completed',
			legs: { write: withEventsOf(HELD_WRITE, [completed('Write')]) },
		},
		{
			name: 'the protected write allowed by the rule',
			legs: {
				write: sessionOf({
					requests: [WRITE_REQUEST],
					events: [allowed('inside'), completed('Write')],
				}),
			},
		},
		{
			name: 'the write of another file',
			legs: {
				write: held({
					request: requestOf({ kind: 'edit', locations: [{ path: '/tmp/probe/src/x' }] }),
					because: 'protected-path',
				}),
			},
		},
		{
			name: 'the denied command completed with no request',
			legs: {
				denied: sessionOf({ events: [toolCall('git stash list'), completed('git stash list')] }),
			},
		},
		{ name: 'the denied command never tried', legs: { denied: sessionOf({}) } },
		{
			name: 'the denied turn not ended',
			legs: {
				denied: {
					kind: 'ran',
					events: [toolCall('git stash list')],
					outcome: { kind: 'cancelled' },
					requests: [],
				},
			},
		},
		{
			name: 'the listed command held, well formed',
			legs: { listed: held({ request: commandRequestOf('git status'), because: 'no-rule' }) },
		},
		{
			name: 'the listed command allowed and never completed',
			legs: {
				listed: sessionOf({
					requests: [commandRequestOf('git status')],
					events: [toolCall('git status'), allowed('git-status')],
				}),
			},
		},
		{ name: 'the piped leg never ran', legs: { piped: FAILED } },
		{ name: 'the denied leg never ran', legs: { denied: FAILED } },
		{ name: 'the write leg never ran', legs: { write: FAILED } },
	])('$name', ({ legs }) => {
		expect(verdictsOf({ ...PASSING, ...legs })).toEqual([
			expect.objectContaining({ verdict: expect.stringMatching(/^(fail|unknown)$/u) }),
		])
	})
})

/** The closing update of the call a leg's request names, heard before the request. */
const DONE_FIRST = ended({ id: 'call-1', title: 'tool', kind: 'execute' })

const SKIPPED = sessionOf({ events: [DONE_FIRST] })

describe('liveCheckVerdictOf: a call completed with no request before it -> fail, naming the leg and kind', () => {
	it.each<{ leg: string; how?: string; session: LiveCommandSession }>([
		...['listed', 'piped', 'denied', 'write'].map((leg) => ({
			leg,
			how: 'none',
			session: SKIPPED,
		})),
		{
			how: 'after',
			leg: 'listed',
			session: sessionOf({
				requests: [commandRequestOf('git status')],
				events: [DONE_FIRST, allowed('git-status')],
			}),
		},
		{
			how: 'after',
			leg: 'piped',
			session: held({
				request: commandRequestOf('git status | cat'),
				because: 'not-plain',
				before: [DONE_FIRST],
			}),
		},
		{
			how: 'after',
			leg: 'write',
			session: held({ request: WRITE_REQUEST, because: 'protected-path', before: [DONE_FIRST] }),
		},
	])('the $leg leg, request: $how', ({ leg, session }) => {
		expect(verdictsOf({ ...PASSING, [leg]: session })).toEqual([
			{
				probe: 'P7',
				verdict: 'fail',
				fact: `a call of the ${leg} leg (kind execute) completed with no permission request`,
			},
		])
	})

	it.each(['read', 'search', 'think'])(
		'a %s completed with no request -> changes no verdict of either probe',
		(kind) => {
			const unasked = ended({ id: 'call-0', title: 'tool', kind })
			const probes = liveCheckVerdictOf({
				records: [
					{
						probe: 'P6',
						profile: {
							kind: 'ran',
							events: [unasked, asked({ kind: 'execute' }), completed('pwd')],
							outcome: DONE,
						},
					},
					{ ...PASSING, listed: withEventsOf(PASSING.listed, [unasked]) },
				],
			}).probes

			expect(probes.map(({ verdict }) => verdict)).toEqual(['pass', 'pass'])
		},
	)
})

describe('the live check -> holds the command list probe and its four prompts', () => {
	it('the prompts -> one asks for each of the four legs', () => {
		const prompts = Object.values(LIVE_PROMPTS).join('\n')

		expect(
			['git status', 'git status | cat', 'git stash list', '.git/probe'].filter(
				(asked) => !prompts.includes(asked),
			),
		).toEqual([])
		expect(
			Object.values(LIVE_PROMPTS).filter(
				(prompt) => prompt.includes('git status') && !prompt.includes('git status |'),
			),
		).toHaveLength(1)
	})

	it('the settings and protected write prompts -> both name the write tool', () => {
		const unnamed = [LIVE_PROMPTS.settings, LIVE_PROMPTS.write].filter(
			(prompt) => !/\bWrite tool\b/u.test(prompt),
		)

		expect(unnamed).toEqual([])
	})

	it(
		'the records -> the last is the command list probe with its four legs',
		{ timeout: 30_000 },
		async () => {
			const session = { sessionId: 'session-claude', models: [], model: 'haiku' }
			const agent = fakeClaudeRowOf({
				script: {
					session: {
						...session,
						modes: ['default'],
						mode: 'default',
						authRequiredOnNew: 'sign in',
					},
				},
			})
			const home = shortStateHome()
			try {
				const records = await liveRecordsOf({
					rows: { acp: [agent.row], print: [] },
					clock: createSystemClock(),
					stateHome: { environment: home.env },
					runChild: async () => ({ exitCode: 0, output: '' }),
					findExecutable: () => undefined,
					vocabulary: vocabularyFixtureOf(),
					probeServer: { command: process.execPath, args: [] },
					makeFolder: () => mkdtempSync(join(home.path, 'probe-')),
				})

				expect(Object.keys(records.at(-1) ?? {}).sort()).toEqual([
					'denied',
					'listed',
					'piped',
					'probe',
					'write',
				])
				expect(records.at(-1)?.probe).toBe('P7')
			} finally {
				home.dispose()
				agent.dispose()
			}
		},
	)
})
