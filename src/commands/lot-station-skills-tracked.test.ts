/**
 * The command of a refused start never changes what the worktree tracks: the other target's committed manifest and
 * station agents stay byte for byte.
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import {
	agentsCommittedClaudeMissing,
	claudeCommittedAgentsMissing,
	commitAll,
	createSkillsLot,
	printedCommandOf,
	startStation,
	statusOf,
	syncSkillsAt,
	trackedTextsOf,
} from '../../test/skills-station-lot.ts'
import { spyStreams } from '../../test/stream-spies.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

beforeEach(function silenceSync() {
	spyStreams()
})

afterEach(function restore() {
	vi.restoreAllMocks()
	vi.unstubAllEnvs()
})

/** `.agents/skills` a committed link to a tracked folder whose manifest names no vendor, claude a target of main. */
function agentsLinkedClaudeMissing(): StationLot {
	const lot = createSkillsLot()
	writeFiles({
		root: lot.worktree,
		files: { 'team/.dialecte-skills.json': '{ "installed": [] }\n' },
	})
	mkdirSync(join(lot.worktree, '.agents'))
	symlinkSync('../team', join(lot.worktree, '.agents/skills'))
	commitAll(lot.worktree)
	syncSkillsAt({ folder: lot.workspace.repository, agents: 'claude', vendor: 'anthropic' })
	return lot
}

const rows: { name: string; given: () => StationLot; tracked: string }[] = [
	{
		name: "claude committed, agents synced -> claude's manifest and station agents byte-identical",
		given: claudeCommittedAgentsMissing,
		tracked: '.claude',
	},
	{
		name: 'the agents manifest committed without a vendor, claude synced -> it stays byte-identical',
		given: agentsCommittedClaudeMissing,
		tracked: '.agents',
	},
	{
		name: 'the agents folder a committed link, claude synced -> the linked manifest stays byte-identical',
		given: agentsLinkedClaudeMissing,
		tracked: 'team',
	},
]

describe('the printed command run beside a committed target -> the start goes, nothing tracked changes', () => {
	it.each(rows.map((row) => [row.name, row] as const))(
		'%s',
		(_name, { given, tracked }) => {
			const lot = given()
			function read() {
				return trackedTextsOf({ worktree: lot.worktree, folder: tracked })
			}
			const before = read()
			const command = printedCommandOf(startStation({ lot, station: 'test-writer' }).output)

			expect(command).toBeDefined()
			const synced = spawnSync('sh', ['-c', String(command)], { encoding: 'utf8' })
			const again = startStation({ lot, station: 'test-writer' })

			expect({
				synced: synced.status,
				exitCode: again.exitCode,
				held: before.length > 0,
				tracked: read(),
				status: statusOf(lot.worktree),
			}).toEqual({ synced: 0, exitCode: 0, held: true, tracked: before, status: '' })
		},
		STORE_CASE_TIMEOUT,
	)
})

/** A synced copy committed in the worktree's `.claude/skills` with no manifest, claude and agents targets of main. */
function skillCopyCommitted(): StationLot {
	const lot = createSkillsLot()
	writeFiles({
		root: lot.worktree,
		files: {
			'.claude/skills/dialecte-lot/.dialecte-skill': '',
			'.claude/skills/dialecte-lot/SKILL.md': 'old\n',
		},
	})
	commitAll(lot.worktree)
	syncSkillsAt({ folder: lot.workspace.repository, agents: 'claude,agents', vendor: 'anthropic' })
	return lot
}

describe('the printed command run beside a committed copy that has no manifest', () => {
	it(
		'the start goes, no claude line excluded, the copy unchanged',
		() => {
			const lot = skillCopyCommitted()
			const exclude = join(lot.workspace.repository, '.git', 'info', 'exclude')
			function copy() {
				return trackedTextsOf({ worktree: lot.worktree, folder: '.claude' })
			}
			const before = copy()
			const command = printedCommandOf(startStation({ lot, station: 'test-writer' }).output)

			expect(command).toBeDefined()
			const synced = spawnSync('sh', ['-c', String(command)], { encoding: 'utf8' })
			const again = startStation({ lot, station: 'test-writer' })

			expect({
				synced: synced.status,
				exitCode: again.exitCode,
				claudeLines: readFileSync(exclude, 'utf8')
					.split('\n')
					.filter((line) => line.includes('.claude')),
				copy: copy(),
				status: statusOf(lot.worktree),
			}).toEqual({ synced: 0, exitCode: 0, claudeLines: [], copy: before, status: '' })
		},
		STORE_CASE_TIMEOUT,
	)
})
