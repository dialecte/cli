import {
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { PassThrough } from 'node:stream'

import { linesWritten, spyStreams } from '../../test/stream-spies.ts'
import { run, runSync, runSyncCommand } from './skills.ts'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { StreamSpies } from '../../test/stream-spies.types.ts'

type Act =
	| 'runSync'
	| 'runSync with --from a workspace'
	| 'runSyncCommand'
	| 'runSyncCommand without the running package'
	| 'run'

type CaseFiles = Record<string, string>

type Outcome = {
	/** `dialecte-lot` and `dialecte` as the claude skills folder holds them. */
	lot: 'symlink' | 'folder' | 'absent'
	other: 'symlink' | 'folder' | 'absent'
	/** Where the lot link points, relative to the project, when it is a link. */
	lotLinkTarget: string | undefined
	/** `package` the manifest records for the lot skill. */
	lotPackage: string | undefined
	ignoredLines: string[]
	/** Every copy-mode line printed: its names, and the line with them taken out. */
	copyLines: { names: string[]; sentence: string }[]
}

function SKILL(name: string): string {
	return `---\nname: ${name}\ndescription: Use it.\n---\n`
}
const SYNC_ARGV = ['--agent', 'claude', '--no-agents-file', '--no-session-check']
const COPY_PREFIX = 'copied, not linked: the running @dialecte/cli supplies '
const COPY_SUFFIX = ' (no installed package ships them); the whole sync is in copy mode'
const COPY_SENTENCE = `${COPY_PREFIX}<names>${COPY_SUFFIX}`

function PROJECT(dependencies: string[]): string {
	return JSON.stringify({
		dependencies: Object.fromEntries(dependencies.map((name) => [name, '1'])),
	})
}
function PACKAGE(name: string): string {
	return JSON.stringify({ name, version: '1.2.3' })
}

const IGNORED_CORE_LINE = "ignored: @dialecte/core also ships dialecte-lot; the cli's copy is used"

const NO_LINES = { ignoredLines: [], copyLines: [] }

const cases: [string, { act: Act; files: CaseFiles }, Outcome][] = [
	[
		'no cli dependency, an installed old core shipping other skills, the running package given -> the lot skill and the other skills installed as copies, the copy line printed',
		{
			act: 'runSync',
			files: {
				'project/package.json': PROJECT(['@dialecte/core']),
				'project/node_modules/@dialecte/core/package.json': PACKAGE('@dialecte/core'),
				'project/node_modules/@dialecte/core/skills/dialecte/SKILL.md': SKILL('dialecte'),
				'running/package.json': PACKAGE('@dialecte/cli'),
				'running/skills/dialecte-lot/SKILL.md': SKILL('dialecte-lot'),
			},
		},
		{
			lot: 'folder',
			other: 'folder',
			lotLinkTarget: undefined,
			lotPackage: '@dialecte/cli',
			ignoredLines: [],
			copyLines: [{ names: ['dialecte-lot'], sentence: COPY_SENTENCE }],
		},
	],
	[
		'an installed cli shipping the lot skill and the running package elsewhere -> the installed copy is linked, no copy line, no link into the running folder',
		{
			act: 'runSync',
			files: {
				'project/package.json': PROJECT(['@dialecte/cli', '@dialecte/core']),
				'project/node_modules/@dialecte/cli/package.json': PACKAGE('@dialecte/cli'),
				'project/node_modules/@dialecte/cli/skills/dialecte-lot/SKILL.md': SKILL('dialecte-lot'),
				'project/node_modules/@dialecte/core/package.json': PACKAGE('@dialecte/core'),
				'project/node_modules/@dialecte/core/skills/dialecte/SKILL.md': SKILL('dialecte'),
				'running/package.json': PACKAGE('@dialecte/cli'),
				'running/skills/dialecte-lot/SKILL.md': SKILL('dialecte-lot'),
			},
		},
		{
			lot: 'symlink',
			other: 'symlink',
			lotLinkTarget: 'project/node_modules/@dialecte/cli/skills/dialecte-lot',
			lotPackage: '@dialecte/cli',
			...NO_LINES,
		},
	],
	[
		'the cli and the core both installed shipping the lot skill -> one ignored line naming the core, the cli copy linked',
		{
			act: 'runSync',
			files: {
				'project/package.json': PROJECT(['@dialecte/cli', '@dialecte/core']),
				'project/node_modules/@dialecte/cli/package.json': PACKAGE('@dialecte/cli'),
				'project/node_modules/@dialecte/cli/skills/dialecte-lot/SKILL.md': SKILL('dialecte-lot'),
				'project/node_modules/@dialecte/core/package.json': PACKAGE('@dialecte/core'),
				'project/node_modules/@dialecte/core/skills/dialecte-lot/SKILL.md': SKILL('dialecte-lot'),
				'project/node_modules/@dialecte/core/skills/dialecte/SKILL.md': SKILL('dialecte'),
			},
		},
		{
			lot: 'symlink',
			other: 'symlink',
			lotLinkTarget: 'project/node_modules/@dialecte/cli/skills/dialecte-lot',
			lotPackage: '@dialecte/cli',
			ignoredLines: [IGNORED_CORE_LINE],
			copyLines: [],
		},
	],
	[
		'runSyncCommand given the running package -> the same copies and the same copy line as the sync',
		{
			act: 'runSyncCommand',
			files: {
				'project/package.json': PROJECT(['@dialecte/core']),
				'project/node_modules/@dialecte/core/package.json': PACKAGE('@dialecte/core'),
				'project/node_modules/@dialecte/core/skills/dialecte/SKILL.md': SKILL('dialecte'),
				'running/package.json': PACKAGE('@dialecte/cli'),
				'running/skills/dialecte-lot/SKILL.md': SKILL('dialecte-lot'),
			},
		},
		{
			lot: 'folder',
			other: 'folder',
			lotLinkTarget: undefined,
			lotPackage: '@dialecte/cli',
			ignoredLines: [],
			copyLines: [{ names: ['dialecte-lot'], sentence: COPY_SENTENCE }],
		},
	],
	[
		'runSyncCommand without the running package -> link mode as before, no lot skill, no copy line',
		{
			act: 'runSyncCommand without the running package',
			files: {
				'project/package.json': PROJECT(['@dialecte/core']),
				'project/node_modules/@dialecte/core/package.json': PACKAGE('@dialecte/core'),
				'project/node_modules/@dialecte/core/skills/dialecte/SKILL.md': SKILL('dialecte'),
				'running/package.json': PACKAGE('@dialecte/cli'),
				'running/skills/dialecte-lot/SKILL.md': SKILL('dialecte-lot'),
			},
		},
		{
			lot: 'absent',
			other: 'symlink',
			lotLinkTarget: undefined,
			lotPackage: undefined,
			...NO_LINES,
		},
	],
	[
		'runSync with --from a workspace whose core folder ships dialecte, the running package given -> dialecte linked, no lot skill, no copy line, no ignored line',
		{
			act: 'runSync with --from a workspace',
			files: {
				'project/package.json': PROJECT([]),
				'workspace/core/package.json': PACKAGE('@dialecte/core'),
				'workspace/core/skills/dialecte/SKILL.md': SKILL('dialecte'),
				'running/package.json': PACKAGE('@dialecte/cli'),
				'running/skills/dialecte-lot/SKILL.md': SKILL('dialecte-lot'),
			},
		},
		{
			lot: 'absent',
			other: 'symlink',
			lotLinkTarget: undefined,
			lotPackage: undefined,
			...NO_LINES,
		},
	],
	[
		'run with the cwd a project without a dependency shipping skills -> the lot skill of the running cli package installed as a copy, the copy line printed',
		{
			act: 'run',
			files: {
				'project/package.json': PROJECT([]),
			},
		},
		{
			lot: 'folder',
			other: 'absent',
			lotLinkTarget: undefined,
			lotPackage: '@dialecte/cli',
			ignoredLines: [],
			// the copy line lists only the skills this sync installs from the running package, after the
			// audience selection: the cli ships dialecte-contributing too, a contributor skill, not named
			copyLines: [{ names: ['dialecte-lot'], sentence: COPY_SENTENCE }],
		},
	],
]

let parent: string
let streams: StreamSpies
const startFolder = process.cwd()

beforeEach(() => {
	parent = realpathSync(mkdtempSync(join(tmpdir(), 'dialecte-cli-running-package-')))
	streams = spyStreams()
})

afterEach(() => {
	process.chdir(startFolder)
	vi.restoreAllMocks()
	rmSync(parent, { recursive: true, force: true })
})

function build(files: CaseFiles): void {
	for (const [path, content] of Object.entries(files)) {
		mkdirSync(dirname(join(parent, path)), { recursive: true })
		writeFileSync(join(parent, path), content)
	}
}

async function act(kind: Act): Promise<void> {
	const cwd = join(parent, 'project')
	const runningPackage = join(parent, 'running')
	if (kind === 'runSync') runSync({ argv: SYNC_ARGV, cwd, runningPackage })
	if (kind === 'runSync with --from a workspace')
		runSync({ argv: [...SYNC_ARGV, '--from', join(parent, 'workspace')], cwd, runningPackage })
	if (kind === 'runSyncCommand')
		await runSyncCommand({
			argv: SYNC_ARGV,
			cwd,
			interactive: false,
			input: new PassThrough(),
			output: new PassThrough(),
			runningPackage,
		})
	if (kind === 'runSyncCommand without the running package')
		await runSyncCommand({
			argv: SYNC_ARGV,
			cwd,
			interactive: false,
			input: new PassThrough(),
			output: new PassThrough(),
		})
	if (kind === 'run') {
		process.chdir(cwd)
		await run(['sync', ...SYNC_ARGV, '--vendor', 'anthropic'])
	}
}

function kindOf(name: string): Outcome['lot'] {
	try {
		return lstatSync(join(parent, 'project/.claude/skills', name)).isSymbolicLink()
			? 'symlink'
			: 'folder'
	} catch {
		return 'absent'
	}
}

function outcomeOf(): Outcome {
	const lines = linesWritten(streams.stdout)
	const copyLines = lines.filter((line) => line.startsWith(COPY_PREFIX))
	const lotPath = join(parent, 'project/.claude/skills/dialecte-lot')
	let manifest: { versions?: Record<string, { package: string }> } = {}
	try {
		manifest = JSON.parse(
			readFileSync(join(parent, 'project/.claude/skills/.dialecte-skills.json'), 'utf8'),
		)
	} catch {
		// no manifest: nothing installed
	}
	return {
		lot: kindOf('dialecte-lot'),
		other: kindOf('dialecte'),
		lotLinkTarget:
			kindOf('dialecte-lot') === 'symlink' ? relative(parent, realpathSync(lotPath)) : undefined,
		lotPackage: manifest.versions?.['dialecte-lot']?.package,
		ignoredLines: lines.filter((line) => line.startsWith('ignored: ')),
		copyLines: copyLines.map((line) => {
			const end = line.indexOf(COPY_SUFFIX)
			const names = line.slice(COPY_PREFIX.length, end < 0 ? undefined : end)
			return {
				names: names.split(', '),
				sentence: end < 0 ? line : line.slice(0, COPY_PREFIX.length) + '<names>' + line.slice(end),
			}
		}),
	}
}

describe('skills sync with the running package', () => {
	it.each(cases)('%s', async (_title, { act: kind, files }, expected) => {
		build(files)

		await expect(act(kind).then(outcomeOf)).resolves.toEqual(expected)
	})
})
