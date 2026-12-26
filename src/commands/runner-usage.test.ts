/** The usage faults of `dialecte runner` (S-1, S-2) and the dispatcher's key for it (S-6). */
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
