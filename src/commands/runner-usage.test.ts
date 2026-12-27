/** The usage faults of `dialecte runner` (S-1, S-2), the dispatcher's key for it (S-6), and what `judge` refuses. */
import { COMMANDS_BY_NAME } from '../cli.constants.ts'
import { COMMAND_MAP } from '../lib/command-map/command-map.constants.ts'
import { commandSurfaceOf } from '../lib/command-map/command-surface.ts'
import { run, runRunner } from './runner.ts'

import { describe, expect, it } from 'vitest'

import type { CommandEntry } from '../lib/command-map/command-map.types.ts'

/** The runner verbs of the map, comma separated: empty when the map has no runner entry, never a throw. */
function verbsOf(): string {
	const entry = Object.entries(COMMAND_MAP).find(([key]) => key === 'runner')?.[1] as
		| CommandEntry
		| undefined
	return entry === undefined ? '' : commandSurfaceOf({ name: 'runner', entry }).verbs.join(', ')
}

describe('dialecte runner: usage faults', () => {
	it('S-1 no verb -> `runner: give a verb: <verbs>` on stderr, exit 2', async () => {
		await expect(runRunner({ argv: [], cwd: '/', env: {} })).resolves.toEqual({
			exitCode: 2,
			output: `runner: give a verb: ${verbsOf()}`,
		})
	})

	it('S-2 an unknown verb -> `runner: frob is not a runner verb: <verbs>`, exit 2', async () => {
		await expect(runRunner({ argv: ['frob'], cwd: '/', env: {} })).resolves.toEqual({
			exitCode: 2,
			output: `runner: frob is not a runner verb: ${verbsOf()}`,
		})
	})
})

describe('the dispatcher: runner', () => {
	it('S-6 COMMANDS_BY_NAME.runner -> the runner module run', () => {
		expect(COMMANDS_BY_NAME.runner).toBe(run)
	})
})

const JUDGE_USAGE = 'runner judge takes <kind> <file> [--json]'

describe('dialecte runner judge: other than a kind and a file -> the usage line, exit 2', () => {
	it.each<{ name: string; words: string[] }>([
		{ name: 'no word', words: [] },
		{ name: 'one word', words: ['design-facts'] },
		{ name: 'three words', words: ['design-facts', 'a.md', 'b.md'] },
		{ name: 'one word and --json', words: ['design-facts', '--json'] },
		{ name: 'the flag of run', words: ['design-facts', 'a.md', '--fallback', 'print'] },
	])('$name', async ({ words }) => {
		await expect(runRunner({ argv: ['judge', ...words], cwd: '/', env: {} })).resolves.toEqual({
			exitCode: 2,
			output: JUDGE_USAGE,
		})
	})
})

const AGENT_LINE = 'a runner agent cannot drive a runner session: this command runs inside one'

describe('dialecte runner judge inside a runner agent -> the refusal every runner verb gives there', () => {
	it.each<{ name: string; flags: string[]; output: string }>([
		{ name: 'as text', flags: [], output: `runner: refused: ${AGENT_LINE}` },
		{
			name: 'with --json',
			flags: ['--json'],
			output: JSON.stringify(
				{ schema: 1, kind: 'refusal', refusal: 'answer-from-agent', line: AGENT_LINE },
				null,
				2,
			),
		},
	])('$name, exit 2', async ({ flags, output }) => {
		const argv = ['judge', 'design-facts', 'no-such-file.md', ...flags]

		await expect(
			runRunner({ argv, cwd: '/', env: { DIALECTE_RUNNER_AGENT: '1' } }),
		).resolves.toEqual({ exitCode: 2, output })
	})
})
