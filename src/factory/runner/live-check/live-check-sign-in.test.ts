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

import type { PrintObservation } from '../fallback/print-agent.types.ts'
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

/** P5 ran in the print form, its result line holding `said`. */
function printRecord(said: { isError: boolean; resultText?: string }): LiveProbeRecord {
	const observation: PrintObservation = {
		via: 'print',
		servedModels: [],
		tokens: {},
		subtype: 'success',
		exit: { code: said.isError ? 1 : 0, signal: null, stderrTail: '' },
		durationMs: 10,
		...said,
	}
	return { probe: 'P5', profile: { kind: 'ran', observation } }
}

const NOT_LOGGED_IN = 'Not logged in · Please run /login'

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

describe('signInRefusalIn: the sign-in lapsed at the print probe alone -> the refusal', () => {
	it.each<{ name: string; resultText: string }>([
		{ name: 'not logged in -> the refusal', resultText: NOT_LOGGED_IN },
		{ name: 'login expired -> the refusal', resultText: 'Login expired · Please run /login' },
		{ name: 'token revoked -> the refusal', resultText: 'OAuth token revoked · Please run /login' },
		{
			name: 'authentication required -> the refusal',
			resultText: 'Authentication required · Sign in again to continue',
		},
		{ name: 'failed to authenticate -> the refusal', resultText: 'Failed to authenticate. x' },
		{ name: 'please run /login first -> the refusal', resultText: 'Please run /login · x' },
	])('$name', ({ resultText }) => {
		const records = [stationRecord(DONE), printRecord({ isError: true, resultText })]

		expect(signInRefusalIn(records)).toEqual(REFUSAL)
	})
})

describe('signInRefusalIn: the print probe did not ask for the sign-in -> none', () => {
	it.each<{ name: string; record: LiveProbeRecord }>([
		{
			name: 'the sign-in words in a good answer -> none',
			record: printRecord({ isError: false, resultText: NOT_LOGGED_IN }),
		},
		{
			name: 'an error with another text -> none',
			record: printRecord({ isError: true, resultText: 'the model is overloaded' }),
		},
		{
			name: 'an error that quotes a failed sign-in mid-text -> none',
			record: printRecord({ isError: true, resultText: 'the log says Failed to authenticate. x' }),
		},
		{ name: 'an error with no text -> none', record: printRecord({ isError: true }) },
		{
			name: 'the print command absent -> none',
			record: { probe: 'P5', profile: { kind: 'absent' } },
		},
	])('$name', ({ record }) => {
		expect(signInRefusalIn([record])).toBeUndefined()
	})
})
