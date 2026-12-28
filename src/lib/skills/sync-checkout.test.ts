/** What a sync of one checkout prints, and what it keeps out of git's lists in a linked worktree. */
import { existsSync, readdirSync, readFileSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'

import {
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { linesWritten, spyStreams } from '../../../test/stream-spies.ts'
import { runSync } from '../../commands/skills.ts'
import { findPackageFolder } from '../find-package-folder.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StreamSpies } from '../../../test/stream-spies.types.ts'

const FILES: Readonly<Record<string, string>> = {
	'package.json': '{ "name": "app", "dependencies": { "demo-package": "1" } }\n',
	'.gitignore': 'node_modules/\n',
}

const INSTALLED: Readonly<Record<string, string>> = {
	'node_modules/demo-package/package.json': '{ "name": "demo-package", "version": "1.0.0" }\n',
	'node_modules/demo-package/skills/demo/SKILL.md': '---\nname: demo\ndescription: Use it.\n---\n',
}

afterEach(function restore() {
	vi.restoreAllMocks()
})

/** A main checkout and a linked worktree of it, both with the dependency installed. */
function checkouts(files: Readonly<Record<string, string>> = {}): {
	main: string
	worktree: string
} {
	const main = createScratchRepository({ ...FILES, ...files })
	const worktree = join(temporaryFolder('dialecte-linked-'), 'lot')
	git({ root: main, args: ['worktree', 'add', '-q', '-b', 'feat/lot', worktree] })
	writeFiles({ root: main, files: { ...INSTALLED } })
	writeFiles({ root: worktree, files: { ...INSTALLED } })
	return { main, worktree }
}

function sync(folder: string): void {
	runSync({ argv: ['--agent', 'claude,agents', '--no-agents-file'], cwd: folder })
}

/** The shared exclude file of the repository of `main`. */
function excludeOf(main: string): string {
	return readFileSync(join(main, '.git', 'info', 'exclude'), 'utf8')
}

/** The lines `after` holds that `before` does not, sorted. */
function addedLines(params: { before: string; after: string }): string[] {
	const known = params.before.split('\n')
	return params.after
		.split('\n')
		.filter((line) => line !== '' && !known.includes(line))
		.sort()
}

describe('skills sync output', () => {
	it('a first sync then nothing left to do -> the same lines', () => {
		const { worktree } = checkouts()
		const streams: StreamSpies = spyStreams()

		sync(worktree)
		sync(worktree)

		const once = [
			'✅ demo  (demo-package)',
			'no station agents: no dependency ships the dialecte-lot skill',
			'AGENTS.md: left alone (--no-agents-file)',
		]
		expect(linesWritten(streams.stdout)).toEqual([...once, ...once])
		expect(linesWritten(streams.stderr)).toEqual([])
	})
})

describe('a sync in a linked worktree -> its outputs excluded once', () => {
	it('two syncs -> each output and manifest added once, git lists nothing', () => {
		const { main, worktree } = checkouts()
		const before = excludeOf(main)
		spyStreams()

		sync(worktree)
		const first = excludeOf(main)
		sync(worktree)

		expect({
			added: addedLines({ before, after: first }),
			unchangedByTheSecond: excludeOf(main) === first,
			status: git({ root: worktree, args: ['status', '--porcelain'] }),
		}).toEqual({
			added: [
				'/.agents/skills/.dialecte-skills.json',
				'/.agents/skills/demo',
				'/.claude/skills/.dialecte-skills.json',
				'/.claude/skills/demo',
			],
			unchangedByTheSecond: true,
			status: '',
		})
	})
})

/** A claude sync with the running cli's skills, so `dialecte-lot` and the station agents are written. */
function syncClaude(folder: string): void {
	runSync({
		argv: ['--agent', 'claude', '--no-agents-file'],
		cwd: folder,
		vendor: 'anthropic',
		runningPackage: findPackageFolder(),
	})
}

const WRITTEN_AGENTS = [
	'test-writer',
	'test-reviewer',
	'implementer',
	'implementer-strong',
	'reviewer',
	'independent-reviewer',
	'fixer',
	'eval-runner',
	'grader',
	'standard-reader',
]

describe('a sync in a linked worktree -> only what it owns and git would list is excluded', () => {
	it("a user's own skill folder and agent file -> one line per written agent, both still listed", () => {
		const { main, worktree } = checkouts()
		writeFiles({
			root: worktree,
			files: {
				'.claude/skills/demo/SKILL.md': 'mine\n',
				'.claude/agents/dialecte-searcher.md': 'mine\n',
			},
		})
		const before = excludeOf(main)
		spyStreams()

		syncClaude(worktree)

		expect({
			added: addedLines({ before, after: excludeOf(main) }),
			status: git({ root: worktree, args: ['status', '--porcelain', '--untracked-files=all'] }),
		}).toEqual({
			added: [
				...WRITTEN_AGENTS.map((name) => `/.claude/agents/dialecte-${name}.md`),
				'/.claude/skills/.dialecte-skills.json',
				'/.claude/skills/dialecte-lot',
			].sort(),
			status: '?? .claude/agents/dialecte-searcher.md\n?? .claude/skills/demo/SKILL.md\n',
		})
	})

	it('an output .gitignore already covers -> not added', () => {
		const { main, worktree } = checkouts({
			'.gitignore': 'node_modules/\n.claude/skills/demo\n',
		})
		const before = excludeOf(main)
		spyStreams()

		sync(worktree)

		expect(addedLines({ before, after: excludeOf(main) })).toEqual([
			'/.agents/skills/.dialecte-skills.json',
			'/.agents/skills/demo',
			'/.claude/skills/.dialecte-skills.json',
		])
	})
})

/** The bytes of the claude manifest and of each station agent file. */
function claudeOwnedOf(folder: string): Record<string, string> {
	const agents = join(folder, '.claude/agents')
	const paths = [
		'.claude/skills/.dialecte-skills.json',
		...(existsSync(agents) ? readdirSync(agents) : []).map((name) => `.claude/agents/${name}`),
	]
	return Object.fromEntries(paths.map((path) => [path, readFileSync(join(folder, path), 'utf8')]))
}

describe('a sync without claude -> claude left alone', () => {
	it('claude synced, then agents with another vendor -> agents and manifest byte-identical', () => {
		const { main } = checkouts()
		spyStreams()
		syncClaude(main)
		const before = claudeOwnedOf(main)

		runSync({
			argv: ['--agent', 'agents', '--no-agents-file'],
			cwd: main,
			vendor: 'openai',
			runningPackage: findPackageFolder(),
		})

		// the manifest and the eleven station agents
		expect(Object.keys(before)).toHaveLength(12)
		expect(claudeOwnedOf(main)).toEqual(before)
	})
})

const untouchedRows: { name: string; folderOf: () => { main: string; folder: string } }[] = [
	{
		name: 'a sync in the main checkout -> the exclude file unchanged',
		folderOf: () => {
			const { main } = checkouts()
			return { main, folder: main }
		},
	},
	{
		name: 'a sync by hand through a link -> the exclude file unchanged',
		folderOf: () => {
			const { main, worktree } = checkouts()
			writeFiles({ root: worktree, files: { 'team/claude.md': '', 'team/agents.md': '' } })
			symlinkSync('team', join(worktree, '.claude'))
			symlinkSync('team', join(worktree, '.agents'))
			return { main, folder: worktree }
		},
	},
]

describe('a sync that writes no tracked-as-is path -> nothing excluded', () => {
	it.each(untouchedRows.map((row) => [row.name, row] as const))('%s', (_name, { folderOf }) => {
		const { main, folder } = folderOf()
		const before = excludeOf(main)
		spyStreams()

		sync(folder)

		expect(excludeOf(main)).toBe(before)
	})
})
