/**
 * What `lot start` and `worktree add` keep out of git's lists through the shared exclude file: nothing of a target the
 * project commits, and a file that cannot be written is one note of its own.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { committedSkillCopy, readOnlyExclude } from '../../test/skills-start-given.ts'
import {
	addedWorktreeOf,
	addNewWorktree,
	skillsRowsOf,
	startedOf,
	startNewLot,
} from '../../test/skills-start-lot.ts'
import { statusOf } from '../../test/skills-station-lot.ts'
import { spyStreams } from '../../test/stream-spies.ts'
import { STORE_CASE_TIMEOUT, WORKSPACE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { StartWorkspace } from '../../test/lot-start-workspace.types.ts'

beforeEach(function silenceSync() {
	spyStreams()
})

afterEach(function restore() {
	vi.restoreAllMocks()
	vi.unstubAllEnvs()
})

function excludeFileOf(start: StartWorkspace): string {
	return join(start.repository, '.git', 'info', 'exclude')
}

/** The lines of the shared exclude file that name an agent folder. */
function agentLinesOf(start: StartWorkspace): string[] {
	return readFileSync(excludeFileOf(start), 'utf8')
		.split('\n')
		.filter((line) => line.includes('.claude') || line.includes('.agents'))
}

function unwrittenNote(start: StartWorkspace): string {
	return `the synced files could not be excluded from git: EACCES: permission denied, open '${excludeFileOf(start)}'`
}

const starts: {
	name: string
	run: (start: StartWorkspace) => { worktree: string; said: string[] }
}[] = [
	{
		name: 'lot start',
		run: (start) => {
			const { worktree, notes } = startedOf(startNewLot({ start, argv: ['--json'] }))
			return { worktree, said: notes }
		},
	},
	{
		name: 'worktree add',
		run: (start) => {
			const { output } = addNewWorktree({ start })
			return { worktree: addedWorktreeOf(start), said: skillsRowsOf(output) }
		},
	},
]

describe('a new worktree whose target holds a committed copy and no manifest -> not synced, nothing excluded', () => {
	it.each(starts.map((row) => [row.name, row] as const))(
		'%s',
		(_name, { run }) => {
			const start = committedSkillCopy()

			const { worktree, said } = run(start)

			expect({ said, status: statusOf(worktree), excluded: agentLinesOf(start) }).toEqual({
				said: ['skills not synced: .claude/skills is committed: the project keeps it'],
				status: '',
				excluded: [],
			})
		},
		STORE_CASE_TIMEOUT,
	)
})

describe('a new worktree whose exclude file cannot be written -> synced, one note with the reason', () => {
	it(
		'lot start',
		() => {
			const start = readOnlyExclude()

			const { exitCode, notes } = startedOf(startNewLot({ start, argv: ['--json'] }))

			expect({ exitCode, notes }).toEqual({
				exitCode: 0,
				notes: ['skills synced: .claude/skills', unwrittenNote(start)],
			})
		},
		STORE_CASE_TIMEOUT,
	)

	it(
		'worktree add',
		() => {
			const start = readOnlyExclude()

			const { exitCode, output } = addNewWorktree({ start })

			expect({ exitCode, rows: skillsRowsOf(output) }).toEqual({
				exitCode: 0,
				rows: ['skills synced: .claude/skills', unwrittenNote(start)],
			})
		},
		WORKSPACE_CASE_TIMEOUT,
	)
})
