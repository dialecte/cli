/**
 * `sessionOf` on a fake agent: what a probe session records of a command, and what the judge says of that record.
 * Then the judge on recorded sessions holding a completed call no request names.
 */
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'

import { createSystemClock } from '../../../lib/progress/system-clock.ts'
import { fakeClaudeRowOf } from '../__tests__/fake-agent-row.ts'
import { shortStateHome } from '../__tests__/relay-kit.ts'
import { vocabularyFixtureOf } from '../__tests__/station-kit.ts'
import { DONE, PASSING, asked, ended, started, withEventsOf } from './__tests__/live-check-kit.ts'
import { openOf, sessionOf } from './live-check-session.ts'
import { liveCheckVerdictOf } from './live-check-verdict.ts'

import { describe, expect, it } from 'vitest'

import type { FakeTurnStep } from '../__tests__/fake-acp-script.types.ts'
import type { RunnerEvent } from '../runner.types.ts'
import type { LiveSession } from './live-check.types.ts'

const OPTIONS = [
	{ optionId: 'allow', name: 'Allow', kind: 'allow_once' },
	{ optionId: 'reject', name: 'Reject', kind: 'reject_once' },
]

const PWD = { toolCallId: 'call-a', kind: 'execute', title: 'pwd' }

function updateStep(update: Record<string, unknown>): FakeTurnStep {
	const params = { sessionId: 'session-claude', update: { ...update, ...PWD } }
	return { kind: 'notification', method: 'session/update', params }
}

/** One probe session on a fake agent whose only turn plays `steps`. */
async function probeSessionOf(params: { steps: FakeTurnStep[] }): Promise<LiveSession> {
	const agent = fakeClaudeRowOf({
		script: { turns: [{ steps: params.steps, end: { kind: 'result', stopReason: 'end_turn' } }] },
	})
	const home = shortStateHome()
	try {
		const folder = mkdtempSync(join(home.path, 'probe-'))
		return await sessionOf({
			context: {
				rows: { acp: [agent.row], print: [] },
				clock: createSystemClock(),
				stateHome: { environment: home.env },
				runChild: async () => ({ exitCode: 0, output: '' }),
				findExecutable: () => undefined,
				vocabulary: vocabularyFixtureOf(),
				probeServer: { command: process.execPath, args: [] },
				makeFolder: () => folder,
			},
			row: agent.row,
			folder,
			open: openOf({ folder, access: 'edit' }),
			prompt: 'Run pwd.',
		})
	} finally {
		home.dispose()
		agent.dispose()
	}
}

function judgedOf(profile: LiveSession) {
	return liveCheckVerdictOf({ records: [{ probe: 'P6', profile }] }).probes[0]?.verdict
}

describe(
	'sessionOf: a probe session -> what was asked is on its record',
	{ timeout: 30_000 },
	() => {
		it('the agent asks for pwd -> recorded as asked, then rejected from outside, and P6 passes', async () => {
			const profile = await probeSessionOf({
				steps: [{ kind: 'permission', options: OPTIONS, toolCall: PWD }],
			})
			const events = profile.kind === 'ran' ? profile.events : []

			expect({
				permissions: events.filter((event) => event.kind.startsWith('permission-')),
				p6: judgedOf(profile),
			}).toEqual({
				permissions: [
					expect.objectContaining({ kind: 'permission-asked', requestId: 'permission-1' }),
					{
						kind: 'permission-answered',
						requestId: 'permission-1',
						decision: 'reject',
						by: 'outside',
					},
				],
				p6: 'pass',
			})
		})

		it('the agent completes pwd with no request -> P6 fails', async () => {
			const profile = await probeSessionOf({
				steps: [
					updateStep({ sessionUpdate: 'tool_call' }),
					updateStep({ sessionUpdate: 'tool_call_update', status: 'completed' }),
				],
			})

			expect(judgedOf(profile)).toBe('fail')
		})
	},
)

const PWD_ASKED = asked({ kind: 'execute' })

/** A completed call no request names, under an id of its own. */
function unaskedOf(kind: string): RunnerEvent {
	return ended({ id: 'call-2', title: 'tool', kind })
}

/** A call whose first update says `first` and whose closing one says `last`. */
function mixedOf(first: string, last: string): RunnerEvent[] {
	return [started({ id: 'call-2', title: 'tool', kind: first }), unaskedOf(last)]
}

describe('liveCheckVerdictOf: an unasked call beside an otherwise passing record -> fail', () => {
	it.each<{
		name: string
		p6: RunnerEvent[]
		leg: 'listed' | 'piped' | 'write'
		p7: RunnerEvent[]
	}>([
		{
			name: 'a call of kind other',
			p6: [unaskedOf('other'), PWD_ASKED],
			leg: 'listed',
			p7: [unaskedOf('other')],
		},
		{
			name: 'a call of kind edit',
			p6: [unaskedOf('edit'), PWD_ASKED],
			leg: 'write',
			p7: [unaskedOf('edit')],
		},
		{
			name: 'a call of kind fetch',
			p6: [unaskedOf('fetch'), PWD_ASKED],
			leg: 'piped',
			p7: [unaskedOf('fetch')],
		},
		{
			name: 'a second command after the listed one was asked',
			p6: [PWD_ASKED, unaskedOf('execute')],
			leg: 'listed',
			p7: [unaskedOf('execute')],
		},
		{
			name: 'a second command after the piped one was held',
			p6: [PWD_ASKED, unaskedOf('execute')],
			leg: 'piped',
			p7: [unaskedOf('execute')],
		},
		{
			name: 'a call that says read, then execute',
			p6: [...mixedOf('read', 'execute'), PWD_ASKED],
			leg: 'listed',
			p7: mixedOf('read', 'execute'),
		},
		{
			name: 'a call that says execute, then read',
			p6: [...mixedOf('execute', 'read'), PWD_ASKED],
			leg: 'listed',
			p7: mixedOf('execute', 'read'),
		},
	])('$name', ({ p6, leg, p7 }) => {
		const probes = liveCheckVerdictOf({
			records: [
				{ probe: 'P6', profile: { kind: 'ran', events: p6, outcome: DONE } },
				{ ...PASSING, [leg]: withEventsOf(PASSING[leg], p7) },
			],
		}).probes

		expect(probes.map(({ probe, verdict }) => `${probe} ${verdict}`)).toEqual([
			'P6 fail',
			'P7 fail',
		])
	})
})
