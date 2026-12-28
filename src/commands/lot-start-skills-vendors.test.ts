/**
 * Two targets that remember two vendors: an automatic sync (`lot start`, the command a refused station start prints)
 * never changes the vendor a target remembers.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import {
	createSkillsStart,
	manifestAt,
	startedOf,
	startNewLot,
	syncMain,
} from '../../test/skills-start-lot.ts'
import {
	createSkillsLot,
	eventsTextOf,
	printedCommandOf,
	runningCliEntry,
	startStation,
	statusOf,
	syncSkillsAt,
} from '../../test/skills-station-lot.ts'
import { spyStreams } from '../../test/stream-spies.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const AGENT_FILE = '.claude/agents/dialecte-searcher.md'

beforeEach(function silenceSync() {
	spyStreams()
})

afterEach(function restore() {
	vi.restoreAllMocks()
	vi.unstubAllEnvs()
})

/** The vendor each target of `folder` remembers. */
function vendorsOf(folder: string): { claude?: string; agents?: string } {
	function vendorOf(skillsFolder: string): string | undefined {
		return existsSync(join(folder, skillsFolder, '.dialecte-skills.json'))
			? manifestAt({ folder, skillsFolder }).vendor
			: 'no manifest'
	}
	return { claude: vendorOf('.claude/skills'), agents: vendorOf('.agents/skills') }
}

const EACH_ITS_OWN = { claude: 'anthropic', agents: 'openai' }

describe('lot start, two targets remembering two vendors in the main checkout', () => {
	it(
		'claude anthropic, agents openai -> each keeps its vendor, station agents written, one note',
		() => {
			const start = createSkillsStart()
			syncMain({ start, agents: 'claude', vendor: 'anthropic' })
			syncMain({ start, agents: 'agents', vendor: 'openai' })

			const { exitCode, worktree, notes } = startedOf(startNewLot({ start, argv: ['--json'] }))

			expect({
				exitCode,
				notes,
				vendors: vendorsOf(worktree),
				agentWritten: existsSync(join(worktree, AGENT_FILE)),
				status: statusOf(worktree),
			}).toEqual({
				exitCode: 0,
				notes: ['skills synced: .claude/skills, .agents/skills'],
				vendors: EACH_ITS_OWN,
				agentWritten: true,
				status: '',
			})
		},
		STORE_CASE_TIMEOUT,
	)
})

describe('lot station start, two targets remembering two vendors in the worktree', () => {
	it(
		'a fault in the agents folder alone -> refused; the command keeps each vendor and the station agents',
		() => {
			const lot = createSkillsLot()
			const { worktree } = lot
			syncSkillsAt({ folder: worktree, agents: 'claude', vendor: 'anthropic' })
			// written last: the most recent manifest of the worktree
			syncSkillsAt({ folder: worktree, agents: 'agents', vendor: 'openai' })
			rmSync(join(worktree, '.agents/skills/dialecte-lot'), { recursive: true })
			const before = eventsTextOf(lot)

			const { exitCode, output } = startStation({ lot, station: 'test-writer' })
			const refused = { exitCode, output, events: eventsTextOf(lot) }
			const synced = spawnSync('sh', ['-c', String(printedCommandOf(output))], { encoding: 'utf8' })
			const after = {
				synced: synced.status,
				vendors: vendorsOf(worktree),
				agentKept: existsSync(join(worktree, AGENT_FILE)),
				again: startStation({ lot, station: 'test-writer' }).exitCode,
				status: statusOf(worktree),
			}

			const sync = `node ${runningCliEntry()} skills sync`
			expect({ refused, after }).toEqual({
				refused: {
					exitCode: 2,
					output: `lot station start: the skills in ${worktree} are not in sync with this cli: .agents/skills lacks dialecte-lot; nothing started; run cd ${worktree} && ${sync} --agent claude --no-agents-file --vendor anthropic && ${sync} --agent agents --no-agents-file --vendor openai, then start again`,
					events: before,
				},
				after: { synced: 0, vendors: EACH_ITS_OWN, agentKept: true, again: 0, status: '' },
			})
		},
		STORE_CASE_TIMEOUT,
	)
})
