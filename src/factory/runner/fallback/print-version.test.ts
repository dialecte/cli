/** What the print agent's `--version` answer says: its version, or why it is refused. */
import { createSystemClock } from '../../../lib/progress/system-clock.ts'
import { PRINT_AGENTS } from './print-agents.constants.ts'
import { printVersionOf } from './print-version.ts'

import { describe, expect, it, vi } from 'vitest'

import type { RunChild } from '../station/station-run.types.ts'
import type { PrintAgent } from './print-agent.types.ts'

type Answer = Awaited<ReturnType<RunChild>>

/** A child that ended with `output`; exit 0 unless said. */
function answerOf(params: { output: string; exitCode?: number }): Answer {
	return { exitCode: params.exitCode ?? 0, output: params.output }
}

/** The print row of the cli. */
function rowOf(): PrintAgent {
	const [row] = PRINT_AGENTS
	if (row === undefined) throw new Error('no print row')
	return row
}

function versionFrom(answer: Answer) {
	return printVersionOf({
		agent: rowOf(),
		cwd: '/work/lot-a',
		clock: createSystemClock(),
		runChild: async () => answer,
	})
}

describe('printVersionOf: the print row and a version at its floor or later -> that version', () => {
	it.each<{ name: string; output: string; version: string }>([
		{ name: 'the floor itself', output: '2.1.347 (Claude Code)\n', version: '2.1.347' },
		{ name: 'a later minor', output: '2.2.0 (Claude Code)\n', version: '2.2.0' },
		{ name: 'a later major', output: '3.0.0 (Claude Code)\n', version: '3.0.0' },
		{ name: 'a patch of four digits', output: '2.1.1000 (Claude Code)\n', version: '2.1.1000' },
		{
			name: 'a warning line first -> the line that starts with a version',
			output: 'warning: something\n2.1.347 (Claude Code)\n',
			version: '2.1.347',
		},
	])('$name', async ({ output, version }) => {
		await expect(versionFrom(answerOf({ output }))).resolves.toEqual(version)
	})
})

describe('printVersionOf: a version under the floor of the print row -> print-version-too-old', () => {
	it.each<{ name: string; output: string; version: string }>([
		{ name: 'one patch under', output: '2.1.346 (Claude Code)\n', version: '2.1.346' },
		{ name: 'an older patch', output: '2.1.312 (Claude Code)\n', version: '2.1.312' },
		{
			name: 'an older minor with a high patch',
			output: '2.0.999 (Claude Code)\n',
			version: '2.0.999',
		},
		{
			name: 'an older major with a high patch',
			output: '1.9.999 (Claude Code)\n',
			version: '1.9.999',
		},
		{
			name: 'a later version named inside a line -> the line that starts with one',
			output: 'Update available: 2.1.400\n2.1.312 (Claude Code)\n',
			version: '2.1.312',
		},
		{
			name: 'two lines that start with a version, the newer first -> the lowest',
			output: '2.2.0 is available\n2.1.312 (Claude Code)\n',
			version: '2.1.312',
		},
		{
			name: 'two lines that start with a version, the older first -> the lowest',
			output: '2.1.312 (Claude Code)\n2.2.0 is available\n',
			version: '2.1.312',
		},
	])('$name', async ({ output, version }) => {
		await expect(versionFrom(answerOf({ output }))).resolves.toEqual({
			refusal: 'print-version-too-old',
			line: `claude is version ${version}: the print form needs 2.1.347 or later, which can keep the file tools inside the worktree: a person has to update it`,
		})
	})
})

describe('printVersionOf: no version to read -> print-version-unreadable', () => {
	it.each<{ name: string; answer: Answer }>([
		{ name: 'no output', answer: answerOf({ output: '' }) },
		{ name: 'a name with no number', answer: answerOf({ output: 'claude\n' }) },
		{
			name: 'another exit code, with a version',
			answer: answerOf({ output: '2.1.347 (Claude Code)\n', exitCode: 1 }),
		},
		{
			name: 'a stalled call, with a version printed',
			answer: {
				exitCode: undefined,
				output: '2.1.347 (Claude Code)\n',
				stalled: { report: 'no output' },
			},
		},
	])('$name', async ({ answer }) => {
		await expect(versionFrom(answer)).resolves.toEqual({
			refusal: 'print-version-unreadable',
			line: 'claude --version gave no version: the print form cannot tell whether its file tools can be bounded',
		})
	})
})

describe('printVersionOf: the call -> the agent command asked its version', () => {
	it('a row with words of its own -> them, then --version, in the folder, with a 30 s stall bound', async () => {
		const answering = vi.fn<RunChild>(async () => answerOf({ output: '2.1.347 (Claude Code)\n' }))

		await expect(
			printVersionOf({
				agent: { ...rowOf(), command: 'agent-a', args: ['--one'] },
				cwd: '/work/lot-a',
				clock: createSystemClock(),
				runChild: answering,
			}),
		).resolves.toEqual('2.1.347')
		expect(answering.mock.calls.map(([call]) => call)).toEqual([
			expect.objectContaining({
				command: 'agent-a',
				args: ['--one', '--version'],
				cwd: '/work/lot-a',
				watchdog: { stallAfter: 30_000 },
			}),
		])
	})
})
