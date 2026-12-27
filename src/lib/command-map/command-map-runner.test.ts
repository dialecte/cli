/** The command map: the `runner` entry (S-3) and its place in the registry (S-7). */
import { COMMAND_DEFINITIONS, COMMAND_MAP } from './command-map.constants.ts'
import { commandSurfaceOf } from './command-surface.ts'
import { RUNNER_DEFINITION } from './definitions/runner.constants.ts'
import { renderGlobalHelp } from './render-help.ts'

import { describe, expect, it } from 'vitest'

import type { CommandEntry } from './command-map.types.ts'

const RUN_USAGE = 'dialecte runner run <lot> [--json]'

const EXIT_CODES = [
	'0  run: the station ended with exit 0; the other verbs: done',
	'1  run: the station ended with a failure outcome (its end recorded with verdict failed or limit), or an end the lot refused; answer: no such pending permission',
	'2  usage; refused before anything was recorded; a session that is not live',
]

/** The entry the map holds under a name, read through the entries so an absent one is undefined. */
function entryNamed(name: string): CommandEntry | undefined {
	return Object.entries(COMMAND_MAP).find(([key]) => key === name)?.[1] as CommandEntry | undefined
}

/** The names of the Workspace family in the map's order. */
function workspaceNames(): string[] {
	return Object.entries(COMMAND_MAP)
		.filter(([, entry]) => 'family' in entry && entry.family === 'Workspace')
		.map(([name]) => name)
}

/** The words after `Workspace` on the global help's line of that family. */
function helpWorkspaceWords(): string[] {
	const line = renderGlobalHelp()
		.split('\n')
		.find((candidate) => /^\s*Workspace\s+\S/u.test(candidate))
	return (line ?? '').trim().split(/\s+/u).slice(1)
}

describe('the command map: runner', () => {
	it('S-3 the map -> runner in Workspace right after orchestrate, its run line, its three exit codes, named by the help', () => {
		const entry = entryNamed('runner')
		const names = workspaceNames()
		const at = names.indexOf('runner')
		const helpWords = helpWorkspaceWords()

		expect({
			family: entry?.family,
			previous: at < 0 ? undefined : names[at - 1],
			runLine: entry?.usage.includes(RUN_USAGE),
			exitCodes: entry?.exitCodes,
			help: helpWords.slice(helpWords.indexOf('orchestrate'), helpWords.indexOf('orchestrate') + 2),
		}).toEqual({
			family: 'Workspace',
			previous: 'orchestrate',
			runLine: true,
			exitCodes: EXIT_CODES,
			help: ['orchestrate', 'runner'],
		})
	})

	it('S-7 the registry -> the runner definition right after the orchestrate one', () => {
		const names = COMMAND_DEFINITIONS.map(({ name }) => name as string)
		const at = names.indexOf('runner')

		expect({
			after: at < 0 ? undefined : names[at - 1],
			isTheDefinition: (COMMAND_DEFINITIONS as readonly unknown[])[at] === RUNNER_DEFINITION,
		}).toEqual({ after: 'orchestrate', isTheDefinition: true })
	})

	it('V-0 the entry -> the six sub-verb usage lines and the verbs run, list, attach, send, cancel, answer, stop', () => {
		const entry = entryNamed('runner')
		const usage = entry?.usage ?? []
		const verbs = entry === undefined ? [] : commandSurfaceOf({ name: 'runner', entry }).verbs

		expect([...usage]).toEqual(
			expect.arrayContaining([
				'dialecte runner list [--json]',
				'dialecte runner attach <session> [--json]',
				'dialecte runner send <session> <text> [--json]',
				'dialecte runner cancel <session> [--json]',
				'dialecte runner answer <session> <request> allow|reject [--json]',
				'dialecte runner stop <session> [--json]',
			]),
		)
		expect(verbs).toEqual(['run', 'list', 'attach', 'send', 'cancel', 'answer', 'stop'])
		expect(entry?.notes).toContain(
			'a reader that falls 1 MiB of live events behind is dropped: attach again to replay',
		)
	})

	it('the run and answer notes -> which calls are asked for and which are not', () => {
		const notes: readonly string[] = entryNamed('runner')?.notes ?? []

		expect(notes.filter((note) => /^(run - on the agent,|answer - )/u.test(note))).toEqual([
			'run - on the agent, one plain listed command runs without asking: every station pwd and ls [<path>], a station that judges also git status, diff, log and show; any other command waits for a person or is refused, and no listed command runs the code of the lot or the cli',
			'answer - every shell command the model calls is asked for: a listed one is answered by the runner, a denied one is refused, any other is held for a person; reads and searches inside the worktree, and loading a skill, are not asked for; 15 minutes with no event, a held request included, ends the station as stalled',
		])
	})

	it('the --json note -> one object per call, attach one frame per line', () => {
		const notes: readonly string[] = entryNamed('runner')?.notes ?? []

		expect(notes).toContain(
			'--json - one object per call, attach one frame per line, each described by runner.schema.json (schema 1)',
		)
	})
})
