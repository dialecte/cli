/**
 * `lot station start` in a worktree whose skills a sync would change: refused, nothing written, with the command that
 * clears it; that command run as printed lets the same start go.
 */
import { spawnSync } from 'node:child_process'
import { appendFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../test/scratch-repository.ts'
import {
	claudeCommittedAgentsMissing,
	createSkillsLot,
	editManifest,
	eventsTextOf,
	printedCommandOf,
	runningCliEntry,
	startStation,
	statusOf,
	syncSkillsAt,
} from '../../test/skills-station-lot.ts'
import { spyStreams } from '../../test/stream-spies.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readCliVersion } from '../lib/read-cli-version.ts'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

const VENDOR_PLACEHOLDER = '<anthropic|openai|google|microsoft>'
const AGENT_FILE = '.claude/agents/dialecte-searcher.md'

beforeEach(function silenceSync() {
	spyStreams()
})

afterEach(function restore() {
	vi.restoreAllMocks()
	vi.unstubAllEnvs()
})

type Paths = { worktree: string; cli: string }

type Row = {
	name: string
	given: () => StationLot
	line: (paths: Paths) => string
}

/** A lot whose worktree skills were synced for claude, with the vendor given. */
function claudeSynced(vendor: 'anthropic' | 'openai' | undefined): StationLot {
	const lot = createSkillsLot()
	syncSkillsAt({ folder: lot.worktree, agents: 'claude', vendor })
	return lot
}

function mainOnlyAgentsFolder(): StationLot {
	const lot = createSkillsLot()
	syncSkillsAt({ folder: lot.workspace.repository, agents: 'agents', vendor: 'openai' })
	return lot
}

function oneTargetMissing(): StationLot {
	const lot = claudeSynced('anthropic')
	syncSkillsAt({ folder: lot.workspace.repository, agents: 'claude,agents', vendor: 'anthropic' })
	return lot
}

function skillLacking(): StationLot {
	const lot = claudeSynced('openai')
	editManifest({
		folder: lot.worktree,
		skillsFolder: '.claude/skills',
		change: (manifest) => ({ ...manifest, installed: [] }),
	})
	rmSync(join(lot.worktree, '.claude/skills/dialecte-lot'), { recursive: true })
	return lot
}

function skillStale(): StationLot {
	const lot = claudeSynced('openai')
	editManifest({
		folder: lot.worktree,
		skillsFolder: '.claude/skills',
		change: (manifest) => ({
			...manifest,
			versions: {
				'dialecte-lot': { package: '@dialecte/cli', version: '0.0.1', kind: 'running' },
			},
		}),
	})
	return lot
}

function skillGone(): StationLot {
	const lot = claudeSynced('openai')
	rmSync(join(lot.worktree, '.claude/skills/dialecte-lot'), { recursive: true })
	return lot
}

function agentMissing(): StationLot {
	const lot = claudeSynced('anthropic')
	rmSync(join(lot.worktree, AGENT_FILE))
	return lot
}

function agentStale(): StationLot {
	const lot = claudeSynced('anthropic')
	appendFileSync(join(lot.worktree, AGENT_FILE), 'changed\n')
	return lot
}

function agentsNeverWritten(): StationLot {
	const lot = claudeSynced(undefined)
	vi.stubEnv('CLAUDECODE', '1')
	return lot
}

function noVendorNoHost(): StationLot {
	return claudeSynced(undefined)
}

function twoFaultyTargets(): StationLot {
	const lot = oneTargetMissing()
	editManifest({
		folder: lot.worktree,
		skillsFolder: '.claude/skills',
		change: (manifest) => ({
			...manifest,
			versions: {
				'dialecte-lot': { package: '@dialecte/cli', version: '0.0.1', kind: 'running' },
			},
		}),
	})
	rmSync(join(lot.worktree, AGENT_FILE))
	return lot
}

function claudeNeverSynced(): StationLot {
	const lot = createSkillsLot()
	vi.stubEnv('CLAUDECODE', '1')
	return lot
}

function claudeNeverSyncedNoVendor(): StationLot {
	const lot = createSkillsLot()
	syncSkillsAt({ folder: lot.workspace.repository, agents: 'claude', vendor: undefined })
	return lot
}

function mainContributing(): StationLot {
	const lot = createSkillsLot()
	const folder = lot.workspace.repository
	syncSkillsAt({ folder, agents: 'claude', vendor: 'anthropic' })
	editManifest({
		folder,
		skillsFolder: '.claude/skills',
		change: (manifest) => ({ ...manifest, contributing: true }),
	})
	return lot
}

function vendorsDiffer(): StationLot {
	const lot = skillGone()
	syncSkillsAt({ folder: lot.workspace.repository, agents: 'claude', vendor: 'anthropic' })
	return lot
}

function multiVendorHostNoVendor(): StationLot {
	const lot = createSkillsLot()
	vi.stubEnv('COPILOT_CLI', '1')
	return lot
}

function mainVendorAndClaudeHost(): StationLot {
	const lot = createSkillsLot()
	syncSkillsAt({ folder: lot.workspace.repository, agents: 'claude', vendor: 'openai' })
	vi.stubEnv('CLAUDECODE', '1')
	return lot
}

const refusedRows: Row[] = [
	{
		name: 'no manifest here, one in the main checkout -> refused: the folder holds no skills',
		given: mainOnlyAgentsFolder,
		line: ({ worktree, cli }) =>
			`lot station start: the skills in ${worktree} are not in sync with this cli: .agents/skills holds no skills; nothing started; run cd ${worktree} && node ${cli} skills sync --agent agents --no-agents-file --vendor openai, then start again`,
	},
	{
		name: "one target's manifest beside a missing one -> refused, both targets named in the command",
		given: oneTargetMissing,
		line: ({ worktree, cli }) =>
			`lot station start: the skills in ${worktree} are not in sync with this cli: .agents/skills holds no skills; nothing started; run cd ${worktree} && node ${cli} skills sync --agent claude,agents --no-agents-file --vendor anthropic, then start again`,
	},
	{
		name: 'a shipped skill not in the manifest -> refused as lacking',
		given: skillLacking,
		line: ({ worktree, cli }) =>
			`lot station start: the skills in ${worktree} are not in sync with this cli: .claude/skills lacks dialecte-lot; nothing started; run cd ${worktree} && node ${cli} skills sync --agent claude --no-agents-file --vendor openai, then start again`,
	},
	{
		name: 'a stale skill -> refused with the stale item',
		given: skillStale,
		line: ({ worktree, cli }) =>
			`lot station start: the skills in ${worktree} are not in sync with this cli: .claude/skills holds dialecte-lot of @dialecte/cli 0.0.1, ${readCliVersion()} installed; nothing started; run cd ${worktree} && node ${cli} skills sync --agent claude --no-agents-file --vendor openai, then start again`,
	},
	{
		name: 'a listed skill gone from the disk -> refused as lacking',
		given: skillGone,
		line: ({ worktree, cli }) =>
			`lot station start: the skills in ${worktree} are not in sync with this cli: .claude/skills lacks dialecte-lot; nothing started; run cd ${worktree} && node ${cli} skills sync --agent claude --no-agents-file --vendor openai, then start again`,
	},
	{
		name: 'a station agent missing -> refused',
		given: agentMissing,
		line: ({ worktree, cli }) =>
			`lot station start: the skills in ${worktree} are not in sync with this cli: .claude/agents lacks dialecte-searcher.md; nothing started; run cd ${worktree} && node ${cli} skills sync --agent claude --no-agents-file --vendor anthropic, then start again`,
	},
	{
		name: 'a station agent stale -> refused',
		given: agentStale,
		line: ({ worktree, cli }) =>
			`lot station start: the skills in ${worktree} are not in sync with this cli: .claude/agents holds stale dialecte-searcher.md; nothing started; run cd ${worktree} && node ${cli} skills sync --agent claude --no-agents-file --vendor anthropic, then start again`,
	},
	{
		name: 'station agents never written, a claude host -> refused, each file named',
		given: agentsNeverWritten,
		line: ({ worktree, cli }) =>
			`lot station start: the skills in ${worktree} are not in sync with this cli: .claude/agents lacks dialecte-test-writer.md, dialecte-test-reviewer.md, dialecte-implementer.md, dialecte-implementer-strong.md, dialecte-reviewer.md, dialecte-independent-reviewer.md, dialecte-fixer.md, dialecte-eval-runner.md, dialecte-grader.md, dialecte-standard-reader.md, dialecte-searcher.md; nothing started; run cd ${worktree} && node ${cli} skills sync --agent claude --no-agents-file --vendor anthropic, then start again`,
	},
	{
		name: 'claude committed, the agents folder missing -> refused, agents alone in the command',
		given: claudeCommittedAgentsMissing,
		line: ({ worktree, cli }) =>
			`lot station start: the skills in ${worktree} are not in sync with this cli: .agents/skills holds no skills; nothing started; run cd ${worktree} && node ${cli} skills sync --agent agents --no-agents-file --vendor anthropic, then start again`,
	},
	{
		name: "two faulty targets -> refused, the faults in target order, a folder's skills before its agents",
		given: twoFaultyTargets,
		line: ({ worktree, cli }) =>
			`lot station start: the skills in ${worktree} are not in sync with this cli: .claude/skills holds dialecte-lot of @dialecte/cli 0.0.1, ${readCliVersion()} installed; .claude/agents lacks dialecte-searcher.md; .agents/skills holds no skills; nothing started; run cd ${worktree} && node ${cli} skills sync --agent claude,agents --no-agents-file --vendor anthropic, then start again`,
	},
	{
		name: "claude never synced, a claude host -> refused with the skills fault alone and the host's vendor",
		given: claudeNeverSynced,
		line: ({ worktree, cli }) =>
			`lot station start: the skills in ${worktree} are not in sync with this cli: .claude/skills holds no skills; nothing started; run cd ${worktree} && node ${cli} skills sync --agent claude --no-agents-file --vendor anthropic, then start again`,
	},
	{
		name: 'claude never synced, no vendor known and no host -> refused with the skills fault alone, the vendor ids',
		given: claudeNeverSyncedNoVendor,
		line: ({ worktree, cli }) =>
			`lot station start: the skills in ${worktree} are not in sync with this cli: .claude/skills holds no skills; nothing started; run cd ${worktree} && node ${cli} skills sync --agent claude --no-agents-file --vendor <anthropic|openai|google|microsoft>, then start again`,
	},
	{
		name: 'the main checkout contributing -> refused, the command with --contributing before --vendor',
		given: mainContributing,
		line: ({ worktree, cli }) =>
			`lot station start: the skills in ${worktree} are not in sync with this cli: .claude/skills holds no skills; nothing started; run cd ${worktree} && node ${cli} skills sync --agent claude --no-agents-file --contributing --vendor anthropic, then start again`,
	},
	{
		name: "the worktree's vendor openai, main's anthropic -> refused, the worktree's vendor in the command",
		given: vendorsDiffer,
		line: ({ worktree, cli }) =>
			`lot station start: the skills in ${worktree} are not in sync with this cli: .claude/skills lacks dialecte-lot; nothing started; run cd ${worktree} && node ${cli} skills sync --agent claude --no-agents-file --vendor openai, then start again`,
	},
	{
		name: "main's vendor openai, a claude host -> refused, main's vendor before the host's",
		given: mainVendorAndClaudeHost,
		line: ({ worktree, cli }) =>
			`lot station start: the skills in ${worktree} are not in sync with this cli: .claude/skills holds no skills; nothing started; run cd ${worktree} && node ${cli} skills sync --agent claude --no-agents-file --vendor openai, then start again`,
	},
	{
		name: 'the agents target alone, a multi-vendor host, no vendor known -> refused, no vendor in the command',
		given: multiVendorHostNoVendor,
		line: ({ worktree, cli }) =>
			`lot station start: the skills in ${worktree} are not in sync with this cli: .agents/skills holds no skills; nothing started; run cd ${worktree} && node ${cli} skills sync --agent agents --no-agents-file, then start again`,
	},
	{
		name: 'dialecte-lot for claude, no vendor known and no host -> refused, the command asking for the vendor',
		given: noVendorNoHost,
		line: ({ worktree, cli }) =>
			`lot station start: the skills in ${worktree} are not in sync with this cli: .claude/agents holds no station agents and no model vendor is remembered: name the project's in the command; nothing started; run cd ${worktree} && node ${cli} skills sync --agent claude --no-agents-file --vendor <anthropic|openai|google|microsoft>, then start again`,
	},
]

describe('lot station start with a fault a sync clears -> exit 2, no event, the line', () => {
	it.each(refusedRows.map((row) => [row.name, row] as const))(
		'%s',
		(_name, { given, line }) => {
			const lot = given()
			const before = eventsTextOf(lot)

			const { exitCode, output } = startStation({ lot, station: 'test-writer' })

			expect({ exitCode, output, events: eventsTextOf(lot) }).toEqual({
				exitCode: 2,
				output: line({ worktree: lot.worktree, cli: runningCliEntry() }),
				events: before,
			})
		},
		STORE_CASE_TIMEOUT,
	)
})

/** A lot whose worktree path holds a space, its skill gone. */
function skillGoneInSpacedPath(): StationLot {
	vi.stubEnv('TMPDIR', temporaryFolder('dialecte skills spaced-'))
	return skillGone()
}

const lastRow = refusedRows[refusedRows.length - 1]

const clearedRows: { name: string; given: () => StationLot; vendor: string }[] = [
	...refusedRows.slice(0, -1).map((row) => ({
		name: `${row.name.split(' -> ')[0]} -> the command clears it`,
		given: row.given,
		vendor: 'openai',
	})),
	...['anthropic', 'openai', 'google', 'microsoft'].map((vendor) => ({
		name: `${lastRow.name.split(' -> ')[0]}, answered ${vendor} -> the command clears it`,
		given: lastRow.given,
		vendor,
	})),
	{
		name: 'a worktree path with a space -> the command clears it',
		given: skillGoneInSpacedPath,
		vendor: '',
	},
]

describe('the command of a refused start, run as printed -> the start goes, the worktree lists nothing', () => {
	it.each(clearedRows.map((row) => [row.name, row] as const))(
		'%s',
		(_name, { given, vendor }) => {
			const lot = given()
			const refused = startStation({ lot, station: 'test-writer' })
			const command = printedCommandOf(refused.output)

			expect(command).toBeDefined()
			const synced = spawnSync('sh', ['-c', String(command).replace(VENDOR_PLACEHOLDER, vendor)], {
				encoding: 'utf8',
			})
			const again = startStation({ lot, station: 'test-writer' })

			expect({
				synced: synced.status,
				exitCode: again.exitCode,
				status: statusOf(lot.worktree),
			}).toEqual({ synced: 0, exitCode: 0, status: '' })
		},
		STORE_CASE_TIMEOUT,
	)
})
