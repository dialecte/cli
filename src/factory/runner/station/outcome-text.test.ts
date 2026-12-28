/**
 * `outcomeTextOf`: the reason `attach` and `run` print for each way a station run ends (design SO5-A section 6.2).
 * The texts are written out here, never read from the constants under test.
 */
import { outcomeTextOf } from './outcome-text.ts'

import { describe, expect, it } from 'vitest'

import type { StationRunOutcome } from './station-run.types.ts'

describe('outcomeTextOf: an outcome -> its reason', () => {
	it.each<{ name: string; outcome: StationRunOutcome; reason: string }>([
		{
			name: 'V-8 ended -> the stop reason end_turn',
			outcome: { kind: 'ended', stopReason: 'end_turn' },
			reason: 'end_turn',
		},
		{ name: 'V-8 cancelled -> cancelled', outcome: { kind: 'cancelled' }, reason: 'cancelled' },
		{
			name: 'V-8 budget -> budget: <limit>',
			outcome: { kind: 'budget', stoppedBy: 'runner', limit: 'maxContextTokens' },
			reason: 'budget: maxContextTokens',
		},
		{
			name: 'V-8 rate-limited with a reset time and a pool -> both said',
			outcome: { kind: 'rate-limited', resetsAt: '2026-01-01T00:00:00Z', pool: 'main' },
			reason: 'rate-limited until 2026-01-01T00:00:00Z (pool main)',
		},
		{
			name: 'V-8 rate-limited with neither -> rate-limited',
			outcome: { kind: 'rate-limited' },
			reason: 'rate-limited',
		},
		{
			name: 'V-8 rate-limited with a reset time alone -> no pool said',
			outcome: { kind: 'rate-limited', resetsAt: '2026-01-01T00:00:00Z' },
			reason: 'rate-limited until 2026-01-01T00:00:00Z',
		},
		{
			name: 'V-8 rate-limited with a pool alone -> no reset time said',
			outcome: { kind: 'rate-limited', pool: 'main' },
			reason: 'rate-limited (pool main)',
		},
		{
			name: 'V-8 sign-in-needed -> sign-in-needed',
			outcome: { kind: 'sign-in-needed' },
			reason: 'sign-in-needed',
		},
		{
			name: 'V-8 agent-error -> agent-error: <message>',
			outcome: { kind: 'agent-error', code: -32603, message: 'link down' },
			reason: 'agent-error: link down',
		},
		{
			name: 'V-8 mode-escaped -> mode-escaped: <mode>',
			outcome: { kind: 'mode-escaped', mode: 'acceptEdits' },
			reason: 'mode-escaped: acceptEdits',
		},
		{
			name: 'V-8 exited with a code -> exited with code <code>, the error output left out',
			outcome: { kind: 'exited', exit: { code: 3, signal: null, stderrTail: 'boom' } },
			reason: 'exited with code 3',
		},
		{
			name: 'V-8 exited with code 0 -> exited with code 0',
			outcome: { kind: 'exited', exit: { code: 0, signal: null, stderrTail: '' } },
			reason: 'exited with code 0',
		},
		{
			name: 'V-8 exited by a signal -> exited by signal <signal>',
			outcome: { kind: 'exited', exit: { code: null, signal: 'SIGKILL', stderrTail: '' } },
			reason: 'exited by signal SIGKILL',
		},
		{
			name: 'V-8 exited with neither -> exited',
			outcome: { kind: 'exited', exit: { code: null, signal: null, stderrTail: '' } },
			reason: 'exited',
		},
		{
			name: 'V-8 protocol-error -> protocol-error: <detail>',
			outcome: { kind: 'protocol-error', detail: 'no id' },
			reason: 'protocol-error: no id',
		},
		{
			name: 'V-8 stalled -> stalled',
			outcome: { kind: 'stalled', silentMs: 200 },
			reason: 'stalled',
		},
		{
			name: 'V-8 stopped -> stopped by <by>',
			outcome: { kind: 'stopped', by: 'outside' },
			reason: 'stopped by outside',
		},
		{ name: 'V-8 no-verdict -> no-verdict', outcome: { kind: 'no-verdict' }, reason: 'no-verdict' },
		{
			name: 'V-8 outside-verdict -> outside-verdict',
			outcome: { kind: 'outside-verdict' },
			reason: 'outside-verdict',
		},
		{
			name: 'V-8 relay-failed -> relay-failed: <detail>',
			outcome: { kind: 'relay-failed', detail: 'listen failed' },
			reason: 'relay-failed: listen failed',
		},
		{
			name: 'V-8 print-failed -> print-failed: <detail>',
			outcome: { kind: 'print-failed', detail: 'no result line' },
			reason: 'print-failed: no result line',
		},
		{
			name: 'unasked-call -> the kind of the call, completed with no request',
			outcome: { kind: 'unasked-call', callKind: 'execute' },
			reason: 'unasked-call: a call (kind execute) completed with no permission request',
		},
	])('$name', ({ outcome, reason }) => {
		expect(outcomeTextOf({ outcome })).toBe(reason)
	})
})
