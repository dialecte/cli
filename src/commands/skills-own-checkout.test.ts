/** `dialecte skills check` in a linked worktree of the cli: the worktree's command and station lists, when it has them. */
import { spawnSync } from 'node:child_process'
import { cpSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { CLI_SHAPED_PACKAGE_JSON } from '../../test/ci-package.constants.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import {
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { linesWritten, spyStreams } from '../../test/stream-spies.ts'
import { commandSurfaceOf } from '../lib/command-map/command-surface.ts'
import { allRenamedWords } from '../lib/command-map/renamed-answer.ts'
import { listedCommands } from '../lib/command-map/render-help.ts'
import { checkStationDefinitions } from '../lib/skills/check-station-definitions.ts'
import { STATIONS } from '../lib/stations/station-agents.constants.ts'
import { checkPages } from './skills.ts'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { StreamSpies } from '../../test/stream-spies.types.ts'

const SURFACE_FILE = 'doc/commands/surface.json'
const ADDED_FLAG = '--newly-added'
const REMOVED_FLAG = '--fast'
const EDITED_STATION = 'grader'
const EDITED_TIER = 'fast'
const RENAMED_FORM = { old: 'olden', new: 'lot finding' }
const OWN_ROOT = fileURLToPath(new URL('../..', import.meta.url))

type Checkouts = { cwd: string; runningPackage: string }

let streams: StreamSpies

beforeEach(() => {
	streams = spyStreams()
})

afterEach(() => {
	vi.restoreAllMocks()
})

function cliRepository(): string {
	return createScratchRepository({
		'package.json': JSON.stringify({ ...JSON.parse(CLI_SHAPED_PACKAGE_JSON), type: 'module' }),
	})
}

function linkedWorktree(): Checkouts {
	const main = cliRepository()
	const path = join(temporaryFolder('dialecte-skills-own-'), 'lot')
	git({ root: main, args: ['worktree', 'add', '-q', '-b', 'lot', path] })
	return { cwd: path, runningPackage: main }
}

function anotherRepository(): Checkouts {
	return { cwd: cliRepository(), runningPackage: cliRepository() }
}

/** The lists of the running cli, the gate command's flags and one station's tier as the change has them. */
function listsOf(change: { gateFlags?: (flags: string[]) => string[]; tier?: string }): string {
	const commands = listedCommands()
		.map(commandSurfaceOf)
		.map((command) =>
			command.name === 'gate' && change.gateFlags
				? { ...command, flags: change.gateFlags(command.flags) }
				: command,
		)
	const stations = STATIONS.map(({ name, tier, access }) => ({
		name,
		tier: name === EDITED_STATION ? (change.tier ?? tier) : tier,
		access,
	}))
	return JSON.stringify({ commands, renamed: allRenamedWords(), stations })
}

function withTheFlagAdded(): Record<string, string> {
	return { [SURFACE_FILE]: listsOf({ gateFlags: (flags) => [...flags, ADDED_FLAG] }) }
}

function withTheFlagRemoved(): Record<string, string> {
	function gateFlags(flags: string[]): string[] {
		return flags.filter((flag) => flag !== REMOVED_FLAG)
	}
	return { [SURFACE_FILE]: listsOf({ gateFlags }) }
}

function noListsFile(): Record<string, string> {
	return {}
}

function listsFile(text: string): () => Record<string, string> {
	return function files(): Record<string, string> {
		return { [SURFACE_FILE]: text }
	}
}

/** A renamed form the running cli does not have, added to the lists. */
function withAFormRenamed(): Record<string, string> {
	const lists = JSON.parse(listsOf({}))
	return {
		[SURFACE_FILE]: JSON.stringify({ ...lists, renamed: [...lists.renamed, RENAMED_FORM] }),
	}
}

function listsWithoutStations(): string {
	const { commands, renamed } = JSON.parse(listsOf({}))
	return JSON.stringify({ commands, renamed })
}

/** The running cli's sources in `main`, run as `node <main>/src/cli.ts`. */
function installSources(main: string): void {
	cpSync(join(OWN_ROOT, 'src'), join(main, 'src'), {
		recursive: true,
		filter: (source) => !source.endsWith('.test.ts'),
	})
	symlinkSync(join(OWN_ROOT, 'node_modules'), join(main, 'node_modules'), 'junction')
}

function skillPage(params: { root: string; skill: string; body: string }): void {
	writeFiles({
		root: params.root,
		files: {
			[`skills/${params.skill}/SKILL.md`]: `---\nname: ${params.skill}\ndescription: Use it.\n---\n${params.body}`,
		},
	})
}

/** The lot skill's stations page: the cli's table, one station at the edited tier. */
function stationsPage(tier: string): string {
	const sections = STATIONS.map(
		(station) =>
			`### ${station.name}\n\n- Tier: ${station.name === EDITED_STATION ? tier : station.tier}\n- Access: ${station.access}\n`,
	)
	return `# Stations\n\n${sections.join('\n')}`
}

/** What the check answers: its exit code and every line on stderr. */
function outcomeOfCheck(checkouts: Checkouts): { exitCode: number; stderr: string[] } {
	const call = { ...checkouts, methods: [], workspace: undefined }
	const exitCode = checkPages(call)
	return { exitCode, stderr: linesWritten(streams.stderr) }
}

const CLEAN = { exitCode: 0, stderr: [] }

function oneErrorNaming(text: string) {
	return { exitCode: 1, stderr: [expect.stringContaining(text)] }
}

describe('checkPages against the lists file', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it.each([
		{
			name: 'a flag the list adds, cited',
			checkouts: linkedWorktree,
			lists: withTheFlagAdded,
			cited: `gate ${ADDED_FLAG}`,
			outcome: CLEAN,
		},
		{
			name: 'a flag the list drops, cited',
			checkouts: linkedWorktree,
			lists: withTheFlagRemoved,
			cited: `gate ${REMOVED_FLAG}`,
			outcome: oneErrorNaming(REMOVED_FLAG),
		},
		{
			name: 'no lists file',
			checkouts: linkedWorktree,
			lists: noListsFile,
			cited: `gate ${ADDED_FLAG}`,
			outcome: oneErrorNaming(ADDED_FLAG),
		},
		{
			name: 'a lists file not JSON',
			checkouts: linkedWorktree,
			lists: listsFile('{ not json'),
			cited: `gate ${ADDED_FLAG}`,
			outcome: oneErrorNaming(ADDED_FLAG),
		},
		{
			name: 'a lists file of another shape',
			checkouts: linkedWorktree,
			lists: listsFile('{"commands":[]}'),
			cited: `gate ${ADDED_FLAG}`,
			outcome: oneErrorNaming(ADDED_FLAG),
		},
		{
			name: 'another repository, same name',
			checkouts: anotherRepository,
			lists: withTheFlagAdded,
			cited: `gate ${ADDED_FLAG}`,
			outcome: oneErrorNaming(ADDED_FLAG),
		},
		{
			name: 'a form only the list renames',
			checkouts: linkedWorktree,
			lists: withAFormRenamed,
			cited: RENAMED_FORM.old,
			outcome: oneErrorNaming(`is now \`dialecte ${RENAMED_FORM.new}\``),
		},
	])('$name → its errors', ({ checkouts, lists, cited, outcome }) => {
		const folders = checkouts()
		skillPage({ root: folders.cwd, skill: 'demo', body: `Run \`dialecte ${cited}\`.\n` })
		writeFiles({ root: folders.cwd, files: lists() })

		expect(outcomeOfCheck(folders)).toEqual(outcome)
	})

	it.each([
		{
			name: 'list and page move a tier',
			checkouts: linkedWorktree,
			lists: listsOf({ tier: EDITED_TIER }),
			outcome: CLEAN,
		},
		{
			name: 'the page alone moves a tier',
			checkouts: linkedWorktree,
			lists: listsOf({}),
			outcome: oneErrorNaming(EDITED_STATION),
		},
		{
			name: 'another repo, both move a tier',
			checkouts: anotherRepository,
			lists: listsOf({ tier: EDITED_TIER }),
			outcome: oneErrorNaming(EDITED_STATION),
		},
		{
			name: 'no stations key, page moves',
			checkouts: linkedWorktree,
			lists: listsWithoutStations(),
			outcome: oneErrorNaming(EDITED_STATION),
		},
	])('$name → its errors', ({ checkouts, lists, outcome }) => {
		const folders = checkouts()
		skillPage({ root: folders.cwd, skill: 'dialecte-lot', body: 'The lot.\n' })
		writeFiles({
			root: folders.cwd,
			files: {
				'skills/dialecte-lot/references/stations.md': stationsPage(EDITED_TIER),
				[SURFACE_FILE]: lists,
			},
		})

		expect(outcomeOfCheck(folders)).toEqual(outcome)
	})

	it('the bin in a linked worktree, a flag the list adds cited → exit 0, nothing on stderr', () => {
		const { cwd, runningPackage } = linkedWorktree()
		installSources(runningPackage)
		skillPage({ root: cwd, skill: 'demo', body: `Run \`dialecte gate ${ADDED_FLAG}\`.\n` })
		writeFiles({ root: cwd, files: withTheFlagAdded() })

		const run = spawnSync(
			process.execPath,
			[join(runningPackage, 'src/cli.ts'), 'skills', 'check'],
			{ cwd, encoding: 'utf8' },
		)

		expect({ exitCode: run.status, stderr: run.stderr }).toEqual({ exitCode: 0, stderr: '' })
	})
})

describe('checkStationDefinitions with stations given', () => {
	it('a page matching the given stations → no finding', () => {
		const stations = STATIONS.map((station) =>
			station.name === EDITED_STATION ? { ...station, tier: EDITED_TIER } : station,
		)
		const call = { markdown: stationsPage(EDITED_TIER), stations }

		expect(checkStationDefinitions(call)).toEqual([])
	})
})
