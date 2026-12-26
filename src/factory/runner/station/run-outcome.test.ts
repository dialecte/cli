/**
 * What a run's last message and prompts settle to: the verdict word of a last line (M-5), the outcome and verdict
 * origin of the last ended prompt (M-8), and the attestation the runner hands the station verb (M-11).
 */
import { stationRunResultOf } from '../__tests__/run-result-fixture.ts'
import { runOutcomeOf, runnerAttestationOf } from './run-outcome.ts'
import { verdictOf } from './verdict-line.ts'

import { describe, expect, it } from 'vitest'

import type { RunnerAttestation } from '../runner-attestation.types.ts'
import type { StationOutcomeReading, StationRunOutcome } from './station-run.types.ts'

const REVIEWER_WORDS = ['approve', 'fix-then-repass']

describe('verdictOf: the last non-empty line is exactly `verdict: <allowed word>` -> the word (M-5)', () => {
	it.each<{ name: string; text: string; allowed: string[]; verdict: string | undefined }>([
		{
			name: 'reviewer `verdict: approve` -> approve',
			text: 'verdict: approve',
			allowed: REVIEWER_WORDS,
			verdict: 'approve',
		},
		{
			name: 'reviewer prose, then the line, then blank lines -> approve',
			text: 'All checked.\n\nverdict: approve\n\n',
			allowed: REVIEWER_WORDS,
			verdict: 'approve',
		},
		{
			name: 'reviewer `Verdict: approve` -> undefined',
			text: 'Verdict: approve',
			allowed: REVIEWER_WORDS,
			verdict: undefined,
		},
		{
			name: 'reviewer `verdict: approve.` -> undefined',
			text: 'verdict: approve.',
			allowed: REVIEWER_WORDS,
			verdict: undefined,
		},
		{
			name: 'reviewer a line after the verdict line -> undefined',
			text: 'verdict: approve\nthanks',
			allowed: REVIEWER_WORDS,
			verdict: undefined,
		},
		{
			name: 'reviewer `verdict: back`, a word it does not allow -> undefined',
			text: 'verdict: back',
			allowed: REVIEWER_WORDS,
			verdict: undefined,
		},
		{
			name: 'reviewer empty text -> undefined',
			text: '',
			allowed: REVIEWER_WORDS,
			verdict: undefined,
		},
		{
			name: 'implementer `verdict: back` -> back',
			text: 'verdict: back',
			allowed: ['back'],
			verdict: 'back',
		},
	])('$name', ({ text, allowed, verdict }) => {
		expect(verdictOf({ text, allowed })).toBe(verdict)
	})
})

const ENDED: StationRunOutcome = { kind: 'ended', stopReason: 'end_turn' }
const BUDGET: StationRunOutcome = { kind: 'budget', stoppedBy: 'runner', limit: 'maxTotalTokens' }
const REVIEWER = { words: REVIEWER_WORDS, required: true }
const FIXER = { words: ['fixed', 'disagreed'], required: true }

describe('runOutcomeOf: the last ended prompt decides, whatever its origin (M-8)', () => {
	it.each<{
		name: string
		prompts: { outcome: StationRunOutcome; text: string; from: 'runner' | 'outside' }[]
		verdicts: { words: string[]; required: boolean }
		judges: boolean
		reading: StationOutcomeReading
	}>([
		{
			name: 'station end_turn, then an outside prompt ends budget -> budget, no verdict',
			prompts: [
				{ outcome: ENDED, text: '', from: 'runner' },
				{ outcome: BUDGET, text: '', from: 'outside' },
			],
			verdicts: REVIEWER,
			judges: true,
			reading: { outcome: BUDGET },
		},
		{
			name: 'reviewer station end_turn, then an outside end_turn with `verdict: approve` -> outside-verdict, no verdict',
			prompts: [
				{ outcome: ENDED, text: 'looking', from: 'runner' },
				{ outcome: ENDED, text: 'verdict: approve', from: 'outside' },
			],
			verdicts: REVIEWER,
			judges: true,
			reading: { outcome: { kind: 'outside-verdict' } },
		},
		{
			name: 'fixer station end_turn, then an outside end_turn with `verdict: fixed` -> ended, fixed, from outside',
			prompts: [
				{ outcome: ENDED, text: 'working', from: 'runner' },
				{ outcome: ENDED, text: 'verdict: fixed', from: 'outside' },
			],
			verdicts: FIXER,
			judges: false,
			reading: { outcome: ENDED, verdict: 'fixed', verdictFrom: 'outside' },
		},
		{
			name: 'reviewer station end_turn with `verdict: approve` -> ended, approve, from the station',
			prompts: [{ outcome: ENDED, text: 'verdict: approve', from: 'runner' }],
			verdicts: REVIEWER,
			judges: true,
			reading: { outcome: ENDED, verdict: 'approve', verdictFrom: 'station' },
		},
		{
			name: 'station cancelled alone -> cancelled',
			prompts: [{ outcome: { kind: 'cancelled' }, text: '', from: 'runner' }],
			verdicts: REVIEWER,
			judges: true,
			reading: { outcome: { kind: 'cancelled' } },
		},
		{
			name: 'reviewer station end_turn with the required verdict missing -> no-verdict',
			prompts: [{ outcome: ENDED, text: 'all fine, I think', from: 'runner' }],
			verdicts: REVIEWER,
			judges: true,
			reading: { outcome: { kind: 'no-verdict' } },
		},
	])('$name', ({ prompts, verdicts, judges, reading }) => {
		expect(runOutcomeOf({ prompts, verdicts, judges })).toEqual(reading)
	})
})

/** The attestation of an end on the fixture result: nobody acted, every turn reported its usage. */
const SEEN = {
	session: 's-1',
	agent: 'claude-agent-acp',
	outside: { prompts: 0, answers: 0, cancels: 0 },
	tokenExactness: 'exact' as const,
}

describe('runnerAttestationOf: a verdict origin only on an own-word end (M-11)', () => {
	it.each<{
		name: string
		result: Parameters<typeof stationRunResultOf>[0] | undefined
		attestation: RunnerAttestation
	}>([
		{
			name: 'no result (a start, or the hook end) -> session and agent only',
			result: undefined,
			attestation: { session: 's-1', agent: 'claude-agent-acp' },
		},
		{
			name: 'exit 0, approve read from the station -> verdictFrom station',
			result: { exit: 0, verdict: 'approve', verdictFrom: 'station' },
			attestation: { ...SEEN, verdictFrom: 'station' },
		},
		{
			name: 'exit 0, fixed read from outside -> verdictFrom outside',
			result: { exit: 0, verdict: 'fixed', verdictFrom: 'outside' },
			attestation: { ...SEEN, verdictFrom: 'outside' },
		},
		{
			name: 'exit 0, no verdict -> no verdictFrom, whatever the result carries',
			result: { exit: 0, verdictFrom: 'station' },
			attestation: SEEN,
		},
		{
			name: 'exit 3, failed -> no verdictFrom, whatever the result carries',
			result: { exit: 3, verdict: 'failed', verdictFrom: 'station' },
			attestation: SEEN,
		},
		{
			name: 'exit 12, failed -> no verdictFrom, whatever the result carries',
			result: { exit: 12, verdict: 'failed', verdictFrom: 'outside' },
			attestation: SEEN,
		},
		{
			name: 'W-1: exit 0, a partial result -> nobody acted, atLeast',
			result: { exit: 0, partial: true },
			attestation: { ...SEEN, tokenExactness: 'atLeast' },
		},
		{
			name: 'W-1: exit 0, a result with 2 prompts, 3 answers, 1 cancel -> the counts, exact',
			result: { exit: 0, outside: { prompts: 2, answers: 3, cancels: 1 } },
			attestation: { ...SEEN, outside: { prompts: 2, answers: 3, cancels: 1 } },
		},
	])('$name', ({ result, attestation }) => {
		expect(
			runnerAttestationOf({
				session: 's-1',
				agent: 'claude-agent-acp',
				...(result !== undefined && { result: stationRunResultOf(result) }),
			}),
		).toEqual(attestation)
	})
})
