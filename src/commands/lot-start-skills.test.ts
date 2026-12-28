/**
 * `lot start` syncs the new worktree's skills and says what it did in the start's notes: never for a review throwaway,
 * never a tracked file changed, a failure never fails the start.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import {
	agentsOnlyNoVendor,
	committedManifestSkillsIgnored,
	committedManifestTwoMissing,
	committedSkills,
	linkedFolder,
	missingDependency,
	noVendor,
	twoPackagesOneSkill,
	usersOwnAgent,
	usersOwnFolder,
	usersOwnSkillAndAgent,
} from '../../test/skills-start-given.ts'
import {
	changesOf,
	createSkillsStart,
	manifestAt,
	startedOf,
	startNewLot,
	syncAndCommitMain,
	syncMain,
} from '../../test/skills-start-lot.ts'
import { runningCliEntry, statusOf, trackedTextsOf } from '../../test/skills-station-lot.ts'
import { linesWritten, spyStreams } from '../../test/stream-spies.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { addThrowaway } from '../lib/review-rounds/review-delta.ts'
import { runLot } from './lot.ts'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { StartWorkspace } from '../../test/lot-start-workspace.types.ts'

beforeEach(function silenceSync() {
	spyStreams()
})

afterEach(function restore() {
	vi.restoreAllMocks()
	vi.unstubAllEnvs()
})

const AGENTS_TEXT = '# The project\n'
const BOTH_SYNCED = 'skills synced: .claude/skills, .agents/skills'
const OWN_SKILL = '.claude/skills/dialecte-lot/SKILL.md'
const OWN_CONTRIBUTING = '.claude/skills/dialecte-contributing/SKILL.md'
const OWN_AGENT = '.claude/agents/dialecte-fixer.md'

/** The main checkout synced for two targets, with a vendor and the contributor skills, its `AGENTS.md` tracked. */
function mainSyncedForTwo(): StartWorkspace {
	const start = createSkillsStart({ files: { 'AGENTS.md': AGENTS_TEXT } })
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

describe('lot start, the main checkout synced', () => {
	it(
		'two targets, a vendor and contributing -> both synced with them, git lists nothing, AGENTS.md untouched, the first station start goes',
		() => {
			const start = mainSyncedForTwo()

			const streams = spyStreams()
			streams.stdout.mockClear()
			streams.stderr.mockClear()

			const { exitCode, lot, worktree, notes } = startedOf(startNewLot({ start, argv: ['--json'] }))
			const written = [...linesWritten(streams.stdout), ...linesWritten(streams.stderr)]
			const first = runLot({
				cwd: worktree,
				argv: ['station', lot, 'start', 'test-writer', '--step', '1'],
			})
			const manifests = ['.claude/skills', '.agents/skills'].map((skillsFolder) => {
				const path = join(worktree, skillsFolder, '.dialecte-skills.json')
				if (!existsSync(path)) return 'no manifest'
				const { vendor, contributing } = manifestAt({ folder: worktree, skillsFolder })
				return { vendor, contributing }
			})

			expect({
				exitCode,
				written,
				notes,
				manifests,
				status: statusOf(worktree),
				agentsFile: readFileSync(join(worktree, 'AGENTS.md'), 'utf8'),
				first: first.exitCode,
			}).toEqual({
				exitCode: 0,
				written: [],
				notes: [BOTH_SYNCED],
				manifests: [
					{ vendor: 'anthropic', contributing: true },
					{ vendor: 'anthropic', contributing: true },
				],
				status: '',
				agentsFile: AGENTS_TEXT,
				first: 0,
			})
		},
		STORE_CASE_TIMEOUT,
	)

	it(
		'the text form -> the note line',
		() => {
			const start = mainSyncedForTwo()

			const { exitCode, output } = startNewLot({ start })

			expect({
				exitCode,
				notes: output.split('\n').filter((line) => line.startsWith('note: ')),
			}).toEqual({ exitCode: 0, notes: [`note: ${BOTH_SYNCED}`] })
		},
		STORE_CASE_TIMEOUT,
	)
})

type Row = {
	name: string
	given: () => StartWorkspace
	notes: (paths: { main: string; cli: string }) => string[]
	/** True when nothing may be written: git lists nothing, ignored paths included. */
	untouched: boolean
	/** The user's own files the worktree holds, with their text. */
	own?: Record<string, string>
}

const rows: Row[] = [
	{
		name: 'a linked skills folder -> not synced: a link',
		given: linkedFolder,
		notes: () => ['skills not synced: .claude/skills is a link: the project keeps it'],
		untouched: true,
	},
	{
		name: 'a committed manifest and its skills -> not synced: committed',
		given: committedSkills,
		notes: () => ['skills not synced: .claude/skills is committed: the project keeps it'],
		untouched: true,
	},
	{
		name: 'a committed manifest, its skills ignored -> not synced: committed, and what the worktree lacks',
		given: committedManifestSkillsIgnored,
		notes: () => [
			'skills not synced: .claude/skills is committed: the project keeps it and lacks dialecte-lot here',
		],
		untouched: true,
	},
	{
		name: "a user's own folder under a shipped name -> synced, the folder left as it is",
		given: usersOwnFolder,
		own: { [OWN_SKILL]: 'mine\n' },
		notes: () => [
			'skills synced: .claude/skills',
			'skills left as they are: .claude/skills/dialecte-lot (not installed by a sync)',
		],
		untouched: false,
	},
	{
		name: 'claude a target and no vendor known -> synced, the command that remembers one',
		given: noVendor,
		notes: ({ main, cli }) => [
			'skills synced: .claude/skills, .agents/skills',
			`no model vendor is remembered, so no station agents: run cd '${main}' && node ${cli} skills sync --agent claude,agents --no-agents-file --vendor <anthropic|openai|google|microsoft> once`,
		],
		untouched: false,
	},
	{
		name: 'a skill two packages ship -> not synced, with the reason, the lot started',
		given: twoPackagesOneSkill,
		notes: () => ['skills not synced: skill "shared" is shipped by both a and b'],
		untouched: false,
	},
	{
		name: 'a dependency not installed -> synced, a note naming what was skipped',
		given: missingDependency,
		notes: () => [
			'skills synced: .claude/skills',
			'skills not installed, skipped (nothing removed): absent-package - run npm install, then sync again',
		],
		untouched: false,
	},
	{
		name: 'the shared agents folder alone and no vendor -> synced, nothing said of a vendor',
		given: agentsOnlyNoVendor,
		notes: () => ['skills synced: .agents/skills'],
		untouched: false,
	},
	{
		name: "a user's own station agent under a shipped name -> synced, the file left as it is",
		given: usersOwnAgent,
		notes: () => [
			'skills synced: .claude/skills',
			'skills left as they are: .claude/agents/dialecte-fixer.md (not installed by a sync)',
		],
		untouched: false,
		own: { [OWN_AGENT]: 'mine\n' },
	},
	{
		name: "a user's own skill and station agent -> synced, both paths in one note",
		given: usersOwnSkillAndAgent,
		notes: () => [
			'skills synced: .claude/skills',
			'skills left as they are: .claude/agents/dialecte-fixer.md, .claude/skills/dialecte-contributing (not installed by a sync)',
		],
		untouched: false,
		own: { [OWN_CONTRIBUTING]: 'mine\n', [OWN_AGENT]: 'mine too\n' },
	},
	{
		name: 'a committed manifest listing two skills the worktree lacks -> both named, the unshipped one too',
		given: committedManifestTwoMissing,
		notes: () => [
			'skills not synced: .claude/skills is committed: the project keeps it and lacks dialecte-lot, gone-skill here',
		],
		untouched: true,
	},
]

describe('lot start where a target is left or the sync fails -> started, one note a fact', () => {
	it.each(rows.map((row) => [row.name, row] as const))(
		'%s',
		(_name, row) => {
			const start = row.given()

			const { exitCode, worktree, notes } = startedOf(startNewLot({ start, argv: ['--json'] }))

			const own = Object.keys(row.own ?? {}).map((path) => [
				path,
				readFileSync(join(worktree, path), 'utf8'),
			])
			expect({
				exitCode,
				notes,
				written: row.untouched
					? changesOf(worktree)
					: statusOf(worktree)
							.split('\n')
							.filter((line) => line !== ''),
				own: Object.fromEntries(own),
			}).toEqual({
				exitCode: 0,
				notes: row.notes({ main: start.repository, cli: runningCliEntry() }),
				written: [],
				own: row.own ?? {},
			})
		},
		STORE_CASE_TIMEOUT,
	)
})

/** Claude committed with its station agents and a vendor, agents a target of the main checkout alone. */
function claudeCommittedAgentsMissing(): StartWorkspace {
	const start = createSkillsStart()
	syncAndCommitMain({ start, agents: 'claude', vendor: 'anthropic', paths: ['.claude'] })
	syncMain({ start, agents: 'agents', vendor: undefined })
	return start
}

describe('lot start beside a committed target', () => {
	it(
		"claude committed, agents missing -> agents synced, claude's manifest and station agents byte-identical, git lists nothing",
		() => {
			const start = claudeCommittedAgentsMissing()
			const before = trackedTextsOf({ worktree: start.repository, folder: '.claude' })

			const { exitCode, worktree, notes } = startedOf(startNewLot({ start, argv: ['--json'] }))

			expect({
				exitCode,
				notes,
				synced: existsSync(join(worktree, '.agents/skills/dialecte-lot/SKILL.md')),
				held: before.length > 1,
				claude: trackedTextsOf({ worktree, folder: '.claude' }),
				status: statusOf(worktree),
			}).toEqual({
				exitCode: 0,
				notes: [
					'skills synced: .agents/skills',
					'skills not synced: .claude/skills is committed: the project keeps it',
				],
				synced: true,
				held: true,
				claude: before,
				status: '',
			})
		},
		STORE_CASE_TIMEOUT,
	)
})

describe('lot start with no target -> nothing said of skills', () => {
	it(
		'no manifest and no host -> no note, no skills folder',
		() => {
			const start = createSkillsStart()

			const { exitCode, worktree, notes } = startedOf(startNewLot({ start, argv: ['--json'] }))

			expect({
				exitCode,
				notes,
				claude: existsSync(join(worktree, '.claude')),
				agents: existsSync(join(worktree, '.agents')),
			}).toEqual({ exitCode: 0, notes: [], claude: false, agents: false })
		},
		STORE_CASE_TIMEOUT,
	)
})

describe('a review throwaway', () => {
	it(
		'the main checkout synced -> no skills folder',
		() => {
			const start = createSkillsStart()
			syncMain({ start, agents: 'claude,agents', vendor: 'anthropic' })
			const folder = join(start.workspace.briefFolder, 'lot')
			writeFiles({ root: folder, files: { 'round-1.deleted': '', 'round-1/kept.txt': 'x\n' } })

			const made = addThrowaway({
				root: start.repository,
				folder,
				previous: 1,
				branch: 'main',
				now: new Date('2026-11-06T10:00:00Z'),
			})

			const path = typeof made === 'string' ? made : made.path
			expect({
				made: typeof made !== 'string',
				claude: existsSync(join(path, '.claude')),
				agents: existsSync(join(path, '.agents')),
			}).toEqual({ made: true, claude: false, agents: false })
		},
		STORE_CASE_TIMEOUT,
	)
})
