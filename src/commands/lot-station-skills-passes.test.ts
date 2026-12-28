/**
 * `lot station start` where no sync could clear anything: it goes on, or keeps today's refusal; what it cannot judge
 * is said on one line; a start the runner asks for is refused as a person's is.
 */
import { appendFileSync, mkdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createStationLot, eventsOf } from '../../test/lot-station-workspace.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import {
	claudeHostOwnSkillFolder,
	noHostNoManifestSkillTwice,
	ownSkillFolderStationVendor,
	shipOneSkillTwice,
} from '../../test/skills-station-given.ts'
import {
	commitAll,
	commitForced,
	createSkillsLot,
	editManifest,
	eventsTextOf,
	runningCliEntry,
	startStation,
	statusOf,
	syncSkillsAt,
} from '../../test/skills-station-lot.ts'
import { spyStreams } from '../../test/stream-spies.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { withStationCase } from './__tests__/station-case.ts'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

const MANIFEST = '.claude/skills/.dialecte-skills.json'
const NOT_CHECKED = '! lot station: not checked: whether the skills of '
const DAMAGED_EVENTS = '1 line(s) of events.jsonl cannot be read, one of them may be the last end'
const BROKEN_MANIFEST = '{"installed": [] "token": "s3cr3t"}\n'
const BROKEN_PROBLEM = 'JSON syntax error at position 17 (line 1 column 18)'

beforeEach(function silenceSync() {
	spyStreams()
})

afterEach(function restore() {
	vi.restoreAllMocks()
	vi.unstubAllEnvs()
})

function claudeSynced(vendor: 'anthropic' | 'openai'): StationLot {
	const lot = createSkillsLot()
	syncSkillsAt({ folder: lot.worktree, agents: 'claude', vendor })
	return lot
}

function makeStale(folder: string): void {
	editManifest({
		folder,
		skillsFolder: '.claude/skills',
		change: (manifest) => ({
			...manifest,
			versions: {
				'dialecte-lot': { package: '@dialecte/cli', version: '0.0.1', kind: 'running' },
			},
		}),
	})
}

function vendorWithoutAgents(): StationLot {
	return claudeSynced('openai')
}

function ownSkillFolder(): StationLot {
	const lot = createSkillsLot()
	writeFiles({
		root: lot.worktree,
		files: {
			[MANIFEST]: '{ "installed": [], "vendor": "openai" }\n',
			'.claude/skills/dialecte-lot/SKILL.md': 'mine\n',
		},
	})
	return lot
}

function ownStationAgent(): StationLot {
	const lot = claudeSynced('anthropic')
	writeFileSync(join(lot.worktree, '.claude/agents/dialecte-searcher.md'), 'mine\n')
	editManifest({
		folder: lot.worktree,
		skillsFolder: '.claude/skills',
		change: (manifest) => ({
			...manifest,
			stationAgents: (manifest.stationAgents as string[]).filter(
				(name) => name !== 'dialecte-searcher.md',
			),
		}),
	})
	return lot
}

function linkedFolder(): StationLot {
	const lot = createSkillsLot()
	syncSkillsAt({ folder: lot.workspace.repository, agents: 'claude', vendor: 'openai' })
	writeFiles({ root: lot.worktree, files: { 'team-skills/own.md': 'mine\n' } })
	mkdirSync(join(lot.worktree, '.claude'))
	symlinkSync('../team-skills', join(lot.worktree, '.claude/skills'))
	commitAll(lot.worktree)
	return lot
}

function committedStale(): StationLot {
	const lot = claudeSynced('openai')
	makeStale(lot.worktree)
	commitForced({ folder: lot.worktree, paths: ['.claude'] })
	return lot
}

function committedSkillsMissing(): StationLot {
	const lot = createSkillsLot()
	writeFiles({
		root: lot.worktree,
		files: { [MANIFEST]: '{ "installed": ["dialecte-lot"], "vendor": "openai" }\n' },
	})
	commitAll(lot.worktree)
	return lot
}

function noHostNoManifest(): StationLot {
	return createSkillsLot()
}

function simulatedWithStaleSkills(): StationLot {
	const lot = createStationLot({ simulated: true })
	writeFiles({
		root: lot.worktree,
		files: {
			'package.json': '{ "name": "scratch" }\n',
			[MANIFEST]: '{ "installed": [], "vendor": "openai" }\n',
		},
	})
	return lot
}

/** True when the worktree's HEAD holds the claude manifest. */
function headHoldsManifest(lot: StationLot): boolean {
	const args = ['ls-tree', '--name-only', 'HEAD', '--', MANIFEST]
	return lot.inWorktree && git({ root: lot.worktree, args }) !== ''
}

const startedRows: { name: string; given: () => StationLot; committed?: true }[] = [
	{ name: 'a vendor that has no station agents -> started', given: vendorWithoutAgents },
	{ name: "a user's own dialecte-lot folder -> started", given: ownSkillFolder },
	{ name: "a user's own station agent -> started", given: ownStationAgent },
	{
		name: "a user's own dialecte-lot folder, a vendor with station agents -> started",
		given: ownSkillFolderStationVendor,
	},
	{
		name: 'no host, no manifest, two packages ship one skill -> started, nothing not checked',
		given: noHostNoManifestSkillTwice,
	},
	{
		name: "a claude host, no manifest, a user's own dialecte-lot folder -> started",
		given: claudeHostOwnSkillFolder,
	},
	{ name: 'a skills folder that is a link -> started', given: linkedFolder },
	{ name: 'a committed manifest, stale -> started', given: committedStale, committed: true },
	{
		name: 'a committed manifest listing skills missing here -> started',
		given: committedSkillsMissing,
		committed: true,
	},
	{ name: 'no host and no manifest anywhere -> started', given: noHostNoManifest },
	{ name: 'a simulated lot -> started', given: simulatedWithStaleSkills },
]

describe('lot station start where no sync would clear a fault -> started, nothing written', () => {
	it.each(startedRows.map((row) => [row.name, row] as const))(
		'%s',
		(_name, { given, committed }) => {
			const lot = given()
			const held = headHoldsManifest(lot)
			const before = lot.inWorktree ? statusOf(lot.worktree) : ''

			const { exitCode, output } = startStation({ lot, station: 'test-writer' })

			expect({
				held,
				exitCode,
				notChecked: output.includes(NOT_CHECKED),
				started: eventsOf(lot).at(-1)?.kind,
				status: lot.inWorktree ? statusOf(lot.worktree) : '',
			}).toEqual({
				held: committed === true,
				exitCode: 0,
				notChecked: false,
				started: 'station.start',
				status: before,
			})
		},
		STORE_CASE_TIMEOUT,
	)
})

describe('lot station start the walk or a broken manifest refuses -> today refusal', () => {
	it(
		'a start the walk does not ask for, stale skills -> the walk order line, not the skills line',
		() => {
			const lot = claudeSynced('openai')
			makeStale(lot.worktree)

			const { exitCode, output } = startStation({ lot, station: 'implementer' })

			expect({ exitCode, output, events: eventsTextOf(lot) }).toEqual({
				exitCode: 2,
				output: `lot station: refused: ${lot.name}'s next station is test-writer (step 1): step 1: no test written; start it`,
				events: '',
			})
		},
		STORE_CASE_TIMEOUT,
	)

	it(
		"the worktree's manifest is not JSON -> the unread start refusal, no not-checked line",
		() => {
			const lot = createSkillsLot()
			writeFiles({ root: lot.worktree, files: { [MANIFEST]: BROKEN_MANIFEST } })

			const { exitCode, output } = startStation({ lot, station: 'test-writer' })

			expect({ exitCode, output, events: eventsTextOf(lot) }).toEqual({
				exitCode: 2,
				output: [
					`lot station: the test-writer station of ${lot.name} cannot start: a read its checks need failed: ${BROKEN_PROBLEM}`,
					'route: repair what that line names, then run this start again',
				].join('\n'),
				events: '',
			})
		},
		STORE_CASE_TIMEOUT,
	)
})

/** A lot with a claude target whose dependencies ship one skill name twice. */
function twoPackagesOneSkill(): StationLot {
	const lot = createSkillsLot()
	syncSkillsAt({ folder: lot.workspace.repository, agents: 'claude', vendor: 'openai' })
	shipOneSkillTwice(lot)
	return lot
}

/** The `unchecked` field of the lot's last event. */
function uncheckedOf(lot: StationLot): unknown {
	return (eventsOf(lot).at(-1) as unknown as { unchecked?: unknown } | undefined)?.unchecked
}

describe('lot station start that cannot judge the skills -> started, one line, the reason on the event', () => {
	it(
		'two packages ship one skill -> the line naming both',
		() => {
			const lot = twoPackagesOneSkill()
			const reason = 'skill "shared" is shipped by both a and b'

			const { exitCode, output } = startStation({ lot, station: 'test-writer' })

			expect({
				exitCode,
				lines: output.split('\n').filter((each) => each.startsWith(NOT_CHECKED)),
				unchecked: uncheckedOf(lot),
			}).toEqual({
				exitCode: 0,
				lines: [
					`! lot station: not checked: whether the skills of ${lot.worktree} follow this cli: ${reason}`,
				],
				unchecked: reason,
			})
		},
		STORE_CASE_TIMEOUT,
	)

	it(
		"the main checkout's manifest is not JSON -> the line with the fault's place, its text never quoted",
		() => {
			const lot = createSkillsLot()
			writeFiles({ root: lot.workspace.repository, files: { [MANIFEST]: BROKEN_MANIFEST } })

			const { exitCode, output } = startStation({ lot, station: 'test-writer' })

			expect({
				exitCode,
				lines: output.split('\n').filter((each) => each.startsWith(NOT_CHECKED)),
				unchecked: uncheckedOf(lot),
				quoted: `${output}${eventsTextOf(lot)}`.includes('s3cr3t'),
			}).toEqual({
				exitCode: 0,
				lines: [`${NOT_CHECKED}${lot.worktree} follow this cli: ${BROKEN_PROBLEM}`],
				unchecked: BROKEN_PROBLEM,
				quoted: false,
			})
		},
		STORE_CASE_TIMEOUT,
	)

	it(
		'the tree unchecked and the skills unchecked -> both lines, both reasons on the event',
		() => {
			const lot = twoPackagesOneSkill()
			appendFileSync(lot.eventsFile, 'not an event\n')
			const reason = 'skill "shared" is shipped by both a and b'

			const { exitCode, output } = startStation({ lot, station: 'test-writer' })
			const last = eventsTextOf(lot).trimEnd().split('\n').at(-1) ?? ''

			expect({
				exitCode,
				lines: output.split('\n').filter((each) => each.startsWith('!')),
				unchecked: (JSON.parse(last) as { unchecked?: unknown }).unchecked,
			}).toEqual({
				exitCode: 0,
				lines: [
					`! lot station: not checked: whether test code or production changed after the last end, outside any station: ${DAMAGED_EVENTS}`,
					`${NOT_CHECKED}${lot.worktree} follow this cli: ${reason}`,
				],
				unchecked: `${DAMAGED_EVENTS}; ${reason}`,
			})
		},
		STORE_CASE_TIMEOUT,
	)
})

/**
 * A linked worktree of the lot's repository where the runner's lot made a stand-in folder, its lot records kept.
 */
function linkWorktree(lot: StationLot): void {
	const records = join(lot.worktree, '.dialecte')
	const held = join(lot.workspace.workspace, 'held-records')
	renameSync(records, held)
	rmSync(join(lot.worktree, '.git'), { recursive: true })
	git({
		root: lot.workspace.repository,
		args: ['worktree', 'add', '-q', '-b', 'feat/lot', lot.worktree],
	})
	renameSync(held, records)
}

describe('a station start the runner asks for, the worktree skills out of sync', () => {
	it(
		'a skill lacking -> station-start-refused with the line, no event',
		async () => {
			let worktree = ''
			await withStationCase({
				station: 'test-writer',
				step: 1,
				script: { turns: [] },
				deps: ({ lot }) => {
					worktree = lot.worktree
					linkWorktree(lot)
					writeFiles({
						root: worktree,
						files: {
							'package.json': '{ "name": "scratch" }\n',
							[MANIFEST]: '{ "installed": [], "vendor": "openai" }\n',
						},
					})
					return {}
				},
				check: async (run) => {
					await expect(run.running).resolves.toEqual({
						refusal: 'station-start-refused',
						line: `the station start was refused: lot station start: the skills in ${worktree} are not in sync with this cli: .claude/skills lacks dialecte-lot; nothing started; run cd ${worktree} && node ${runningCliEntry()} skills sync --agent claude --no-agents-file --vendor openai, then start again`,
					})
					expect(run.recorded()).toEqual([])
				},
			})
		},
		STORE_CASE_TIMEOUT,
	)
})
