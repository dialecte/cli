import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'

import { diagnose } from './diagnose.ts'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const CLI = '@dialecte/cli'
const CORE = '@dialecte/core'
const SKILL = 'dialecte-lot'
const SYNC_FIX = 'npx --no-install dialecte skills sync'
const SKILLS_FOLDER = '.claude/skills'
const PNPM = 'app/node_modules/.pnpm'

const IN_SYNC = {
	status: 'ok',
	subject: 'skills',
	detail: `${SKILLS_FOLDER} in sync with node_modules`,
}

const IGNORED_CORE = {
	status: 'ok',
	subject: 'skills',
	detail: `ignored: ${CORE} also ships ${SKILL}; the cli's copy is used`,
}

const LINKED_INTO_CORE = `${SKILL} linked into ${CORE}, ${CLI} now ships it`
const COPIED_FROM_CORE = `${SKILL} copied from ${CORE}, ${CLI} now ships it`
const COPIED_FROM_CLI = `${SKILL} copied from ${CLI}, ${CORE} now ships it`
const OLDER_CLI_COPY = `${SKILL} of ${CLI} 0.0.1, 1.0.0 installed`
const UNKNOWN_VERSION_CLI_COPY = `${SKILL} of ${CLI} an unknown version, 1.0.0 installed`
const DANGLING = `${SKILL} is a dangling link`

/** The warning line of a stale skills folder holding `items`. */
function stale(...items: string[]): unknown {
	return {
		status: 'warning',
		subject: 'skills',
		detail: `${SKILLS_FOLDER} holds ${items.join('; ')}`,
		fix: SYNC_FIX,
	}
}

let workspacePath = ''

function appFolder(): string {
	return join(workspacePath, 'app')
}

/** A new workspace whose `app` depends on the cli and core. */
function createWorkspace(): void {
	workspacePath = mkdtempSync(join(tmpdir(), 'dialecte-cli-doctor-origin-'))
	write('app/package.json', {
		name: 'app',
		dependencies: { [CLI]: '1.0.0', [CORE]: '1.0.0' },
	})
}

function removeWorkspace(): void {
	rmSync(workspacePath, { recursive: true, force: true })
}

function write(path: string, content: string | object): void {
	mkdirSync(dirname(join(workspacePath, path)), { recursive: true })
	writeFileSync(
		join(workspacePath, path),
		typeof content === 'string' ? content : JSON.stringify(content),
	)
}

function pack(params: { folder: string; name: string; version: string; skill?: string }): void {
	write(`${params.folder}/package.json`, { name: params.name, version: params.version })
	if (params.skill) write(`${params.folder}/skills/${params.skill}/SKILL.md`, '---\n')
}

function installed(params: { name: string; skill?: string }): void {
	pack({
		folder: `app/node_modules/${params.name}`,
		name: params.name,
		version: '1.0.0',
		skill: params.skill,
	})
}

/** The sync's manifest: the skill listed, recorded as taken from `from` at `version`, read as `kind`. */
function manifest(params: {
	from: string
	version?: string
	kind?: 'installed' | 'workspace' | 'running' | 'own'
}): void {
	write('app/.claude/skills/.dialecte-skills.json', {
		installed: [SKILL],
		versions: {
			[SKILL]: {
				package: params.from,
				version: params.version ?? '1.0.0',
				kind: params.kind ?? 'installed',
			},
		},
	})
}

/** A real symlink at `link`, relative like the sync writes them, to `target` (both under the workspace). */
function symlinkRelative(params: { link: string; target: string }): void {
	const linkPath = join(workspacePath, params.link)
	mkdirSync(dirname(linkPath), { recursive: true })
	symlinkSync(relative(dirname(linkPath), join(workspacePath, params.target)), linkPath, 'dir')
}

/** `.claude/skills/dialecte-lot` as a relative symlink to `target` (a path under the workspace). */
function linkTo(target: string): void {
	symlinkRelative({ link: `app/${SKILLS_FOLDER}/${SKILL}`, target })
}

function copyHere(): void {
	write(`app/${SKILLS_FOLDER}/${SKILL}/SKILL.md`, '---\n')
}

function bothShip(): void {
	installed({ name: CLI, skill: SKILL })
	installed({ name: CORE, skill: SKILL })
}

function cliShipsCoreDoesNot(): void {
	installed({ name: CLI, skill: SKILL })
	installed({ name: CORE })
}

type Row = {
	title: string
	setup: () => void
	/** The `skills` lines, in order: the skills folders first, then the ignored lines. */
	expected: unknown[]
}

beforeEach(createWorkspace)

afterEach(removeWorkspace)

function skillsLines(): unknown[] {
	return diagnose({
		cwd: appFolder(),
		dialecteRoot: undefined,
		cliVersion: '1.0.0',
	}).filter(function isSkillsLine(line) {
		return line.subject === 'skills'
	})
}

describe('doctor: where a skill comes from', () => {
	const rows: Row[] = [
		{
			title:
				'a link into core while the installed cli now owns the skill -> stale warning with the sync fix',
			setup() {
				bothShip()
				manifest({ from: CORE })
				linkTo(`app/node_modules/${CORE}/skills/${SKILL}`)
			},
			expected: [stale(LINKED_INTO_CORE), IGNORED_CORE],
		},
		{
			title: 'a dangling link -> stale warning naming dangling, with the sync fix',
			setup() {
				bothShip()
				manifest({ from: CLI })
				linkTo(`app/node_modules/${CLI}/skills/gone`)
			},
			expected: [stale(DANGLING), IGNORED_CORE],
		},
		{
			title:
				'a dangling link outside node_modules -> stale warning naming dangling, with the sync fix',
			setup() {
				cliShipsCoreDoesNot()
				manifest({ from: CLI, kind: 'workspace' })
				linkTo('ws/cli/skills/gone')
			},
			expected: [stale(DANGLING)],
		},
		{
			title: 'a workspace link outside node_modules that resolves -> current (ok line)',
			setup() {
				installed({ name: CLI, skill: SKILL })
				pack({ folder: 'ws/core', name: CORE, version: '1.0.0', skill: SKILL })
				manifest({ from: CLI, kind: 'workspace' })
				linkTo(`ws/core/skills/${SKILL}`)
			},
			expected: [IN_SYNC],
		},
		{
			title:
				'a link through a node_modules symlink to a workspace core while the cli now owns the skill -> stale warning with the sync fix',
			setup() {
				installed({ name: CLI, skill: SKILL })
				pack({ folder: 'ws/core', name: CORE, version: '1.0.0', skill: SKILL })
				symlinkRelative({ link: `app/node_modules/${CORE}`, target: 'ws/core' })
				manifest({ from: CORE })
				linkTo(`app/node_modules/${CORE}/skills/${SKILL}`)
			},
			expected: [stale(LINKED_INTO_CORE), IGNORED_CORE],
		},
		{
			title: 'a copy from the old origin with an equal version -> stale warning with the sync fix',
			setup() {
				bothShip()
				manifest({ from: CORE })
				copyHere()
			},
			expected: [stale(COPIED_FROM_CORE), IGNORED_CORE],
		},
		{
			title: 'a link into the origin the sync picks now (cli) -> current (ok line)',
			setup() {
				cliShipsCoreDoesNot()
				manifest({ from: CLI })
				linkTo(`app/node_modules/${CLI}/skills/${SKILL}`)
			},
			expected: [IN_SYNC],
		},
		{
			title:
				'a pnpm-style link target into the cli while the cli is the origin -> current (ok line)',
			setup() {
				cliShipsCoreDoesNot()
				pack({
					folder: `${PNPM}/@dialecte+cli@1.0.0/node_modules/${CLI}`,
					name: CLI,
					version: '1.0.0',
					skill: SKILL,
				})
				manifest({ from: CLI })
				linkTo(`${PNPM}/@dialecte+cli@1.0.0/node_modules/${CLI}/skills/${SKILL}`)
			},
			expected: [IN_SYNC],
		},
		{
			title:
				'a pnpm-style link target into core while the cli is the origin -> stale warning with the sync fix',
			setup() {
				bothShip()
				pack({
					folder: `${PNPM}/@dialecte+core@1.0.0/node_modules/${CORE}`,
					name: CORE,
					version: '1.0.0',
					skill: SKILL,
				})
				manifest({ from: CORE })
				linkTo(`${PNPM}/@dialecte+core@1.0.0/node_modules/${CORE}/skills/${SKILL}`)
			},
			expected: [stale(LINKED_INTO_CORE), IGNORED_CORE],
		},
		{
			title:
				'cli and core both ship the skill, the sync links to the cli -> ok skills line and the ignored line naming core',
			setup() {
				bothShip()
				manifest({ from: CLI })
				linkTo(`app/node_modules/${CLI}/skills/${SKILL}`)
			},
			expected: [IN_SYNC, IGNORED_CORE],
		},
		{
			title:
				'cli and core both ship the skill, the link still into core -> the ignored line is printed next to the stale warning',
			setup() {
				bothShip()
				manifest({ from: CORE })
				linkTo(`app/node_modules/${CORE}/skills/${SKILL}`)
			},
			expected: [stale(LINKED_INTO_CORE), IGNORED_CORE],
		},
		{
			title:
				'a copy synced from a workspace cli (old version) while the installed origin is core shipping the skill -> current (ok line)',
			setup() {
				installed({ name: CLI })
				installed({ name: CORE, skill: SKILL })
				manifest({ from: CLI, version: '0.0.1', kind: 'workspace' })
				copyHere()
			},
			expected: [IN_SYNC],
		},
		{
			title:
				'a copy synced from a workspace cli (old version) while the installed cli and core both ship the skill -> ok skills line and the ignored line naming core',
			setup() {
				bothShip()
				manifest({ from: CLI, version: '0.0.1', kind: 'workspace' })
				copyHere()
			},
			expected: [IN_SYNC, IGNORED_CORE],
		},
		{
			title:
				'a copy from the cli recorded as installed while the installed origin is core shipping the skill -> stale warning with the sync fix',
			setup() {
				installed({ name: CLI })
				installed({ name: CORE, skill: SKILL })
				manifest({ from: CLI, version: '0.0.1', kind: 'installed' })
				copyHere()
			},
			expected: [stale(COPIED_FROM_CLI)],
		},
		{
			title:
				'a copy recorded running at an older version than the installed cli -> stale warning with the sync fix (the version rule)',
			setup() {
				cliShipsCoreDoesNot()
				manifest({ from: CLI, version: '0.0.1', kind: 'running' })
				copyHere()
			},
			expected: [stale(OLDER_CLI_COPY)],
		},
		{
			title:
				'a copy whose manifest entry has no kind (an old manifest) at an older version than the installed cli -> stale warning with the sync fix, the version unknown',
			setup() {
				cliShipsCoreDoesNot()
				write('app/.claude/skills/.dialecte-skills.json', {
					installed: [SKILL],
					versions: { [SKILL]: { package: CLI, version: '0.0.1' } },
				})
				copyHere()
			},
			expected: [stale(UNKNOWN_VERSION_CLI_COPY)],
		},
		{
			title:
				'a copy recorded own at an older version than the installed cli -> stale warning with the sync fix (the version rule)',
			setup() {
				cliShipsCoreDoesNot()
				manifest({ from: CLI, version: '0.0.1', kind: 'own' })
				copyHere()
			},
			expected: [stale(OLDER_CLI_COPY)],
		},
	]

	it.each(rows.map((row) => [row.title, row] as const))('%s', (_title, row) => {
		row.setup()

		expect(skillsLines()).toEqual(row.expected)
	})
})
