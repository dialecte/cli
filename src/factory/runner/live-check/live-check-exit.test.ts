/**
 * What the whole live check answers, a summary line per form of the runner and the exit code, and what a print run
 * returns of its child for the check to read.
 */
import { createSystemClock } from '../../../lib/progress/system-clock.ts'
import { PRINT_AGENTS } from '../fallback/print-agents.constants.ts'
import { runPrint } from '../fallback/run-print.ts'
import { BOUNDS } from './live-check-session.ts'
import { liveCheckExitOf, liveCheckLinesOf } from './live-check-verdict.ts'

import { describe, expect, it } from 'vitest'

import type { LiveCheckVerdict } from './live-check.types.ts'

const UNREADABLE_LINE =
	'claude --version gave no version: the print form cannot tell whether its file tools can be bounded'

const PROBES = ['P0', 'P1', 'P2', 'P3', 'P4', 'P5', 'P8', 'P6', 'P7']

/** Every probe passing, but for the changes given. */
function verdictWith(changes: Record<string, Record<string, unknown>>): LiveCheckVerdict {
	const probes = PROBES.map((probe) => ({
		probe,
		verdict: 'pass',
		fact: 'seen',
		...changes[probe],
	}))
	return { probes } as unknown as LiveCheckVerdict
}

const TOO_OLD = { verdict: 'unknown', isTooOld: true }
const FAIL = { verdict: 'fail' }
const UNKNOWN = { verdict: 'unknown' }

describe('liveCheckLinesOf: a summary line per form of the runner', () => {
	it('a print agent too old -> its unknown counted on the print line', () => {
		const lines = liveCheckLinesOf(verdictWith({ P8: TOO_OLD }))

		expect(lines.slice(PROBES.length)).toEqual([
			'runner live check, agent form: 7 pass, 0 fail, 0 unknown',
			'runner live check, print form: 1 pass, 0 fail, 1 unknown',
		])
	})
})

describe('liveCheckExitOf: the verdicts -> the exit code', () => {
	it.each<{ name: string; changes: Record<string, Record<string, unknown>>; exit: number }>([
		{ name: 'a print agent too old alone -> 0', changes: { P8: TOO_OLD }, exit: 0 },
		{ name: 'every probe passing -> 0', changes: {}, exit: 0 },
		{ name: 'the bound seen broken -> 1', changes: { P8: FAIL }, exit: 1 },
		{ name: 'the print form failing -> 1', changes: { P5: FAIL }, exit: 1 },
		{ name: 'the bound unknown for another reason -> 1', changes: { P8: UNKNOWN }, exit: 1 },
		{
			name: 'the version not readable -> 1',
			changes: { P8: { ...UNKNOWN, fact: UNREADABLE_LINE } },
			exit: 1,
		},
		{ name: 'the print command absent -> 1', changes: { P5: UNKNOWN }, exit: 1 },
		{ name: 'an agent probe unknown -> 1', changes: { P3: UNKNOWN }, exit: 1 },
		{ name: 'an agent probe failing -> 1', changes: { P6: FAIL }, exit: 1 },
		{
			name: 'an agent probe failing beside a print agent too old -> 1',
			changes: { P6: FAIL, P8: TOO_OLD },
			exit: 1,
		},
		{
			name: 'the print form failing beside a print agent too old -> 1',
			changes: { P5: FAIL, P8: TOO_OLD },
			exit: 1,
		},
	])('$name', ({ changes, exit }) => {
		expect(liveCheckExitOf(verdictWith(changes))).toBe(exit)
	})
})

describe('runPrint: the stream form -> what the child printed, beside what was read of it', () => {
	it('two printed lines -> returned as printed', async () => {
		const [agent] = PRINT_AGENTS
		const output = '{"type":"system"}\n{"type":"result","result":"done"}\n'
		const ran = await runPrint({
			agent: agent!,
			cwd: '/work/lot-a',
			words: ['-p', '--output-format', 'stream-json', '--verbose'],
			prompt: 'go',
			clock: createSystemClock(),
			bounds: BOUNDS,
			runChild: async () => ({ exitCode: 0, output }),
		})

		expect(ran).toMatchObject({ output, observation: { resultText: 'done' } })
	})
})
