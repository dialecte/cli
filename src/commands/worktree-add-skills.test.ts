/** `worktree add` syncs the new worktree's skills and says what it did in the card's `skills` rows. */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import { missingDependency } from '../../test/skills-start-given.ts'
import {
	addedWorktreeOf,
	addNewWorktree,
	breakHeadOfClaude,
	createSkillsStart,
	manifestAt,
	skillsRowsOf,
	syncAndCommitMain,
	syncMain,
} from '../../test/skills-start-lot.ts'
import { statusOf, trackedTextsOf } from '../../test/skills-station-lot.ts'
import { linesWritten, spyStreams } from '../../test/stream-spies.ts'
import { WORKSPACE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { StartWorkspace } from '../../test/lot-start-workspace.types.ts'

beforeEach(function silenceSync() {
	spyStreams()
})

afterEach(function restore() {
	vi.restoreAllMocks()
	vi.unstubAllEnvs()
})

const LOCK = '{ "name": "demo", "lockfileVersion": 3, "packages": { "": { "name": "demo" } } }\n'

/** The vendor and the contributor choice of each skills folder of the worktree. */
function choicesOf(worktree: string): unknown[] {
	return ['.claude/skills', '.agents/skills'].map((skillsFolder) => {
		if (!existsSync(join(worktree, skillsFolder, '.dialecte-skills.json'))) return 'no manifest'
		const { vendor, contributing } = manifestAt({ folder: worktree, skillsFolder })
		return { vendor, contributing }
	})
}

function mainSyncedForTwo(): StartWorkspace {
	const start = createSkillsStart()
	syncMain({ start, agents: 'claude,agents', vendor: 'anthropic' })
	for (const folder of ['.claude/skills', '.agents/skills']) {
		const manifest = manifestAt({ folder: start.repository, skillsFolder: folder })
		writeFiles({
			root: start.repository,
			files: {
				[`${folder}/.dialecte-skills.json`]: JSON.stringify({ ...manifest, contributing: true }),
			},
		})
	}
	return start
}

describe('worktree add', () => {
	it(
		'the main checkout synced for two targets -> both synced with its vendor and choices, one row, git lists nothing',
		() => {
			const start = mainSyncedForTwo()

			const { exitCode, output } = addNewWorktree({ start })

			const worktree = addedWorktreeOf(start)
			expect({
				exitCode,
				rows: skillsRowsOf(output),
				manifests: choicesOf(worktree),
				status: statusOf(worktree),
			}).toEqual({
				exitCode: 0,
				rows: ['skills synced: .claude/skills, .agents/skills'],
				manifests: [
					{ vendor: 'anthropic', contributing: true },
					{ vendor: 'anthropic', contributing: true },
				],
				status: '',
			})
		},
		WORKSPACE_CASE_TIMEOUT,
	)

	it(
		"a claude host, nothing in the main checkout -> claude's target with its only vendor",
		() => {
			const start = createSkillsStart()
			vi.stubEnv('CLAUDECODE', '1')

			const { exitCode, output } = addNewWorktree({ start })

			const worktree = addedWorktreeOf(start)
			expect({
				exitCode,
				rows: skillsRowsOf(output),
				manifests: choicesOf(worktree),
				status: statusOf(worktree),
			}).toEqual({
				exitCode: 0,
				rows: ['skills synced: .claude/skills'],
				manifests: [{ vendor: 'anthropic', contributing: undefined }, 'no manifest'],
				status: '',
			})
		},
		WORKSPACE_CASE_TIMEOUT,
	)

	it(
		'a dependency not installed -> a row naming what was skipped, beside the synced one',
		() => {
			const start = missingDependency()

			const { exitCode, output } = addNewWorktree({ start })

			expect({ exitCode, rows: skillsRowsOf(output) }).toEqual({
				exitCode: 0,
				rows: [
					'skills synced: .claude/skills',
					'skills not installed, skipped (nothing removed): absent-package - run npm install, then sync again',
				],
			})
		},
		WORKSPACE_CASE_TIMEOUT,
	)

	it(
		"claude committed, agents missing -> agents synced, claude's manifest and station agents byte-identical, git lists nothing",
		() => {
			const start = createSkillsStart()
			syncAndCommitMain({ start, agents: 'claude', vendor: 'anthropic', paths: ['.claude'] })
			syncMain({ start, agents: 'agents', vendor: undefined })
			const before = trackedTextsOf({ worktree: start.repository, folder: '.claude' })

			const { exitCode, output } = addNewWorktree({ start })

			const worktree = addedWorktreeOf(start)
			expect({
				exitCode,
				rows: skillsRowsOf(output),
				synced: existsSync(join(worktree, '.agents/skills/dialecte-lot/SKILL.md')),
				held: before.length > 1,
				claude: trackedTextsOf({ worktree, folder: '.claude' }),
				status: statusOf(worktree),
			}).toEqual({
				exitCode: 0,
				rows: [
					'skills synced: .agents/skills',
					'skills not synced: .claude/skills is committed: the project keeps it',
				],
				synced: true,
				held: true,
				claude: before,
				status: '',
			})
		},
		WORKSPACE_CASE_TIMEOUT,
	)

	it(
		'HEAD that cannot be read -> the worktree made, one row with the read that failed',
		() => {
			const start = createSkillsStart({ files: { 'package-lock.json': LOCK } })
			syncAndCommitMain({ start, agents: 'claude', vendor: 'openai', paths: ['.claude'] })

			const { exitCode, output } = addNewWorktree({ start, install: breakHeadOfClaude })

			const worktree = addedWorktreeOf(start)
			const args = ['ls-tree', '--name-only', 'HEAD', '--', '.claude/skills/', '.claude/agents/']
			const read = spawnSync('git', args, { cwd: worktree, encoding: 'utf8' })
			expect({
				exitCode,
				failed: read.status !== 0,
				rows: skillsRowsOf(output),
			}).toEqual({
				exitCode: 0,
				failed: true,
				rows: [`skills not synced: git ${args.join(' ')}: ${read.stderr.trim()}`],
			})
		},
		WORKSPACE_CASE_TIMEOUT,
	)

	it(
		'the JSON form -> the skills synced all the same, nothing written on the streams',
		() => {
			const start = mainSyncedForTwo()
			const streams = spyStreams()
			streams.stdout.mockClear()
			streams.stderr.mockClear()

			const { exitCode, output } = addNewWorktree({ start, argv: ['--json'] })
			const written = [...linesWritten(streams.stdout), ...linesWritten(streams.stderr)]

			const worktree = addedWorktreeOf(start)
			expect({
				exitCode,
				written,
				worktree: (JSON.parse(output) as { worktree: string }).worktree,
				skills: ['.claude/skills', '.agents/skills'].map((folder) =>
					existsSync(join(worktree, folder, 'dialecte-lot/SKILL.md')),
				),
			}).toEqual({ exitCode: 0, written: [], worktree, skills: [true, true] })
		},
		WORKSPACE_CASE_TIMEOUT,
	)

	it(
		"the main checkout's manifest is not JSON -> the worktree made, one row with the fault's place",
		() => {
			const start = createSkillsStart()
			writeFiles({
				root: start.repository,
				files: { '.claude/skills/.dialecte-skills.json': '{"installed": [] "token": "s3cr3t"}\n' },
			})

			const { exitCode, output } = addNewWorktree({ start })

			expect({
				exitCode,
				rows: skillsRowsOf(output),
				quoted: output.includes('s3cr3t'),
			}).toEqual({
				exitCode: 0,
				rows: ['skills not synced: JSON syntax error at position 17 (line 1 column 18)'],
				quoted: false,
			})
		},
		WORKSPACE_CASE_TIMEOUT,
	)

	it(
		'no manifest and no host -> no skills row, no skills folder',
		() => {
			const start = createSkillsStart()

			const { exitCode, output } = addNewWorktree({ start })

			const worktree = addedWorktreeOf(start)
			expect({
				exitCode,
				rows: skillsRowsOf(output),
				claude: existsSync(join(worktree, '.claude')),
				agents: existsSync(join(worktree, '.agents')),
			}).toEqual({ exitCode: 0, rows: [], claude: false, agents: false })
		},
		WORKSPACE_CASE_TIMEOUT,
	)
})
