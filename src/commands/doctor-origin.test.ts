import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'

import { runDoctor } from './doctor.ts'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const CLI = '@dialecte/cli'
const CORE = '@dialecte/core'
const SKILL = 'dialecte-lot'
const SYNC_FIX = 'npx --no-install dialecte skills sync'
const SKILLS_FOLDER = '.claude/skills'

const IN_SYNC = {
	status: 'ok',
	subject: 'skills',
	detail: `${SKILLS_FOLDER} in sync with node_modules`,
}

let workspacePath = ''

function workspace(): string {
	return workspacePath
}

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

/** The sync's manifest: the skill listed, recorded as taken from `from` at `version`. */
function manifest(params: { from: string; version?: string }): void {
	write('app/.claude/skills/.dialecte-skills.json', {
		installed: [SKILL],
		versions: {
			[SKILL]: { package: params.from, version: params.version ?? '1.0.0', kind: 'installed' },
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

type Row = {
	title: string
	setup: () => void
	argv: string[]
	/** A folder under the workspace: the running cli's package. */
	runningPackage?: string
	/** With `--json`: the lines of these subjects (default `skills`); with `--brief`: the whole output. */
	subjects?: string[]
	expected: unknown
}

const NOT_INSTALLED = `⚠️  skills  not installed for your agents (${SKILL} shipped) - fix: ${SYNC_FIX}\n`

beforeEach(createWorkspace)

afterEach(() => {
	process.exitCode = undefined
	removeWorkspace()
})

function noDependencies(): void {
	write('app/package.json', { name: 'app', dependencies: {} })
}

function outputOf(row: Row): string {
	return String(
		runDoctor({
			argv: row.argv,
			cwd: appFolder(),
			dialecteRoot: undefined,
			cliVersion: '1.0.0',
			runningPackage:
				row.runningPackage === undefined ? undefined : join(workspace(), row.runningPackage),
		}).output,
	)
}

function observed(params: { row: Row; output: string }): unknown {
	if (params.row.argv.includes('--brief')) return params.output
	const subjects = params.row.subjects ?? ['skills']
	return JSON.parse(params.output).lines.filter(function isWanted(line: { subject: string }) {
		return subjects.includes(line.subject)
	})
}

describe('doctor: where a skill comes from, through runDoctor', () => {
	const rows: Row[] = [
		{
			title:
				'runDoctor with the running package, no installed origin, a copy synced from it -> skills in sync',
			setup() {
				pack({ folder: 'running', name: CLI, version: '1.0.0', skill: SKILL })
				manifest({ from: CLI })
				copyHere()
			},
			argv: ['--json'],
			runningPackage: 'running',
			expected: [IN_SYNC],
		},
		{
			title:
				'runDoctor without the running package on the same project -> no dependency ships skills',
			setup() {
				pack({ folder: 'running', name: CLI, version: '1.0.0', skill: SKILL })
				manifest({ from: CLI })
				copyHere()
			},
			argv: ['--json'],
			expected: [{ status: 'ok', subject: 'skills', detail: 'no dependency ships skills' }],
		},
		{
			title:
				'runDoctor without the running package keeps today lines (cli running, link into the cli in sync)',
			setup() {
				installed({ name: CLI, skill: SKILL })
				manifest({ from: CLI })
				linkTo(`app/node_modules/${CLI}/skills/${SKILL}`)
			},
			argv: ['--json'],
			subjects: ['dialecte', 'skills'],
			expected: [{ status: 'ok', subject: 'dialecte', detail: 'cli 1.0.0 running' }, IN_SYNC],
		},
		{
			title:
				'runDoctor --brief with the running package shipping the skill and no sync -> the not installed warning is printed',
			setup() {
				noDependencies()
				pack({ folder: 'running', name: CLI, version: '1.0.0', skill: SKILL })
			},
			argv: ['--brief'],
			runningPackage: 'running',
			expected: NOT_INSTALLED,
		},
		{
			title:
				'runDoctor --brief, cli and core both ship the skill and the sync links to the cli -> nothing printed, not even the ignored line',
			setup() {
				bothShip()
				manifest({ from: CLI })
				linkTo(`app/node_modules/${CLI}/skills/${SKILL}`)
			},
			argv: ['--brief'],
			expected: '',
		},
	]

	it.each(rows.map((row) => [row.title, row] as const))('%s', (_title, row) => {
		row.setup()

		const output = outputOf(row)

		expect(observed({ row, output })).toEqual(row.expected)
	})
})
