/** The command map: the `runner` entry (S-3), its place in the registry (S-7) and its command page. */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { COMMAND_DEFINITIONS, COMMAND_MAP } from './command-map.constants.ts'
import { commandSurfaceOf } from './command-surface.ts'
import { RUNNER_DEFINITION } from './definitions/runner.constants.ts'
import { renderGlobalHelp } from './render-help.ts'

import { describe, expect, it } from 'vitest'

import type { CommandEntry } from './command-map.types.ts'

const RUN_USAGE = 'dialecte runner run <lot> [--json]'

const JUDGE_USAGE = 'dialecte runner judge <kind> <file> [--json]'

const JUDGE_NOTE =
	"judge - one fresh read-only session checks what a file says about the code, claim by claim, and prints what does not hold and the tokens used; a tool call that ran without permission, as for run, ends it with no answer; it reviews nothing and saves no answer; the run's counts are kept in the repository's refs/atelier-local/runs/<month>, which the cli never pushes; like run, it is refused from a cli too old, stale, or started from a linked worktree of the repository it is about"

const EXIT_CODES = [
	'0  run: the station ended with exit 0; judge: an answer was given, also when claims differ; the other verbs: done',
	'1  run: the station ended with a failure outcome (its end recorded with verdict failed or limit), or an end the lot refused; answer: no such pending permission; judge: no answer was given',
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

	it('V-0 the entry -> the seven sub-verb usage lines and the verbs run, list, attach, send, cancel, answer, stop, judge', () => {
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
				JUDGE_USAGE,
			]),
		)
		expect(verbs).toEqual(['run', 'list', 'attach', 'send', 'cancel', 'answer', 'stop', 'judge'])
		expect(entry?.notes).toContain(
			'a reader that falls 1 MiB of live events behind is dropped: attach again to replay',
		)
	})

	it('the run and answer notes -> which calls are asked for and which are not', () => {
		const notes: readonly string[] = entryNamed('runner')?.notes ?? []

		expect(notes.filter((note) => /^(run - on the agent, one |answer - )/u.test(note))).toEqual([
			'run - on the agent, one plain listed command runs without asking: every station pwd and ls [<path>], a station that judges also git status, diff, log and show; any other command waits for a person or is refused, and no listed command runs the code of the lot or the cli',
			"answer - of the requests the agent sends, those the station's rule does not answer are held for a person; reads and searches inside the worktree, and loading a skill, are not asked for; 15 minutes with no event, a held request included, ends the station as stalled",
		])
	})

	it('the run note of a call never asked for -> which calls end the station, and what stays done', () => {
		const notes: readonly string[] = entryNamed('runner')?.notes ?? []

		expect(notes.filter((note) => note.startsWith('run - on the agent, a tool call'))).toEqual([
			'run - on the agent, a tool call that ran without permission ends the station as failed: one that was refused, or one never asked for other than a read, a search, a thought or a skill load; a shell command that exited with a failing code counts as run; the turn is cancelled, and what the call did is not undone',
		])
	})

	it('the --json note -> one object per call, attach one frame per line', () => {
		const notes: readonly string[] = entryNamed('runner')?.notes ?? []

		expect(notes).toContain(
			'--json - one object per call, attach one frame per line, each described by runner.schema.json (schema 1)',
		)
	})
})

describe('the judge verb in help and on the command page', () => {
	it('the entry -> a note saying what is kept, where, and that no answer is saved', () => {
		const notes: readonly string[] = entryNamed('runner')?.notes ?? []

		expect(notes.filter((note) => note.startsWith('judge - '))).toEqual([JUDGE_NOTE])
	})

	it('doc/commands/runner.md -> the usage line, the verb, its note and its exits', () => {
		const path = resolve(import.meta.dirname, '../../../doc/commands/runner.md')
		// the page wraps its notes: compared with every run of blanks as one space
		const page = readFileSync(path, 'utf8').replace(/\s+/gu, ' ')
		const wanted = [JUDGE_USAGE, JUDGE_NOTE, ...EXIT_CODES.slice(0, 2), '`stop`, `judge`']

		expect(wanted.filter((text) => !page.includes(text.replace(/\s+/gu, ' ')))).toEqual([])
	})
})
