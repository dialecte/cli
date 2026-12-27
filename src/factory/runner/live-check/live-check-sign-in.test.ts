/**
 * The agent's own sign-in asked by a probe, wherever its record keeps it: a session's outcome, the station run's
 * result, or the refusal of a session that never opened. Every record and line is written out here.
 */
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'

import { createSystemClock } from '../../../lib/progress/system-clock.ts'
import { fakeClaudeRowOf } from '../__tests__/fake-agent-row.ts'
import { shortStateHome } from '../__tests__/relay-kit.ts'
import { stationRunResultOf } from '../__tests__/run-result-fixture.ts'
import { vocabularyFixtureOf } from '../__tests__/station-kit.ts'
import { liveRecordsOf } from './live-check-probes.ts'
import { signInRefusalIn } from './live-check-sign-in.ts'

import { describe, expect, it } from 'vitest'

import type { PromptOutcome } from '../runner.types.ts'
import type { LiveProbeRecord, LiveSession } from './live-check.types.ts'

const SIGN_IN: PromptOutcome = { kind: 'sign-in-needed' }
const DONE: PromptOutcome = { kind: 'ended', stopReason: 'end_turn' }

const REFUSAL = {
	refusal: 'agent-sign-in-needed',
	line: 'the agent asks for its own sign-in (asked by a probe): sign in through the agent itself, then run again',
}

function ran(outcome: PromptOutcome): LiveSession {
	return { kind: 'ran', events: [], outcome }
}

function stationRecord(outcome: PromptOutcome): LiveProbeRecord {
	const result = stationRunResultOf({ outcome })
	return { probe: 'P4', profile: { kind: 'ran', result, alias: 'haiku' } }
}

describe('signInRefusalIn: a probe asked for the sign-in -> the refusal', () => {
	it.each<{ name: string; record: LiveProbeRecord }>([
		{ name: 'P4 ran, its result sign-in-needed', record: stationRecord(SIGN_IN) },
		{
			name: 'P4 failed with refusalId sign-in-needed',
			record: {
				probe: 'P4',
				profile: {
					kind: 'failed',
					line: 'the agent asks for its own sign-in: at session/new',
					refusalId: 'sign-in-needed',
				},
			},
		},
		{
			name: 'P1 control session, its outcome sign-in-needed',
			record: { probe: 'P1', control: ran(SIGN_IN), profile: ran(DONE) },
		},
		{
			name: 'P2 profile session, its outcome sign-in-needed',
			record: { probe: 'P2', control: ran(DONE), profile: ran(SIGN_IN) },
		},
	])('$name', ({ record }) => {
		expect(signInRefusalIn([record])).toEqual(REFUSAL)
	})
})

describe('signInRefusalIn: no probe asked -> none', () => {
	it.each<{ name: string; record: LiveProbeRecord }>([
		{ name: 'an ended P4 -> none', record: stationRecord(DONE) },
		{
			name: 'P4 failed with another refusalId -> none',
			record: {
				probe: 'P4',
				profile: {
					kind: 'failed',
					line: 'the agent refused the session: no',
					refusalId: 'session-refused',
				},
			},
		},
	])('$name', ({ record }) => {
		expect(signInRefusalIn([record])).toBeUndefined()
	})
})

describe('liveRecordsOf: the sign-in asked at session/new -> the records keep the refusal id', () => {
	it('every session refused for the sign-in, the print command not found -> the refusal', async () => {
		const session = { sessionId: 'session-claude', models: [], model: 'haiku' }
		const agent = fakeClaudeRowOf({
			script: {
				session: { ...session, modes: ['default'], mode: 'default', authRequiredOnNew: 'sign in' },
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

			expect(signInRefusalIn(records)).toEqual(REFUSAL)
		} finally {
			home.dispose()
			agent.dispose()
		}
	})
})
