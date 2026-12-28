/** What a sync of one checkout prints, and what it keeps out of git's lists in a linked worktree. */
import {
	chmodSync,
	existsSync,
	readdirSync,
	readFileSync,
	realpathSync,
	symlinkSync,
} from 'node:fs'
import { join } from 'node:path'

import { git, writeFiles } from '../../../test/scratch-repository.ts'
import { linesWritten, spyStreams } from '../../../test/stream-spies.ts'
import { addedLines, checkouts, excludeOf } from '../../../test/sync-checkout-workspace.ts'
import { runSync, runSyncCommand } from '../../commands/skills.ts'
import { findPackageFolder } from '../find-package-folder.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StreamSpies } from '../../../test/stream-spies.types.ts'

afterEach(function restore() {
	vi.restoreAllMocks()
	vi.unstubAllEnvs()
})

function sync(folder: string): void {
	runSync({ argv: ['--agent', 'claude,agents', '--no-agents-file'], cwd: folder })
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

const MANIFEST_OF_CLAUDE = '.claude/skills/.dialecte-skills.json'
const NEW_SKILL_BESIDE_MANIFEST = ` M ${MANIFEST_OF_CLAUDE}\n?? .claude/skills/demo\n`

const committedRows: {
	name: string
	files: Record<string, string>
	agents: string
	added: string[]
	status: string
}[] = [
	{
		name: 'HEAD holds the manifest, a newly shipped skill -> listed by git, the exclude file unchanged',
		files: { [MANIFEST_OF_CLAUDE]: '{ "installed": [] }\n' },
		agents: 'claude',
		added: [],
		status: NEW_SKILL_BESIDE_MANIFEST,
	},
	{
		name: 'HEAD holds a copy the sync replaces and no manifest -> the outputs listed by git, nothing excluded',
		files: {
			'.claude/skills/demo/.dialecte-skill': '',
			'.claude/skills/demo/SKILL.md': 'old\n',
		},
		agents: 'claude',
		added: [],
		status: ` D .claude/skills/demo/.dialecte-skill\n D .claude/skills/demo/SKILL.md\n?? ${MANIFEST_OF_CLAUDE}\n?? .claude/skills/demo\n`,
	},
	{
		name: 'claude committed beside agents not committed -> only the agents outputs excluded',
		files: { [MANIFEST_OF_CLAUDE]: '{ "installed": [] }\n' },
		agents: 'claude,agents',
		added: ['/.agents/skills/.dialecte-skills.json', '/.agents/skills/demo'],
		status: NEW_SKILL_BESIDE_MANIFEST,
	},
]

describe('a sync by hand in a linked worktree of a committed target -> nothing of it excluded', () => {
	it.each(committedRows.map((row) => [row.name, row] as const))(
		'%s',
		(_name, { files, agents, added, status }) => {
			const { main, worktree } = checkouts(files)
			const before = excludeOf(main)
			spyStreams()

			runSync({ argv: ['--agent', agents, '--no-agents-file'], cwd: worktree })

			expect({
				added: addedLines({ before, after: excludeOf(main) }),
				status: git({ root: worktree, args: ['status', '--porcelain', '--untracked-files=all'] }),
			}).toEqual({ added, status })
		},
	)
})

describe("a sync by hand in a linked worktree whose HEAD holds only a team's own skill", () => {
	it('no manifest committed -> the outputs of the sync excluded, git lists nothing', () => {
		const { main, worktree } = checkouts({ '.claude/skills/team/SKILL.md': 'ours\n' })
		const before = excludeOf(main)
		spyStreams()

		runSync({ argv: ['--agent', 'claude', '--no-agents-file'], cwd: worktree })

		expect({
			added: addedLines({ before, after: excludeOf(main) }),
			status: git({ root: worktree, args: ['status', '--porcelain', '--untracked-files=all'] }),
		}).toEqual({
			added: ['/.claude/skills/.dialecte-skills.json', '/.claude/skills/demo'],
			status: '',
		})
	})
})

describe("a team's own skill written after a sync by hand in a linked worktree", () => {
	it('the new skill listed by git, the outputs of the sync not', () => {
		const { worktree } = checkouts()
		spyStreams()

		sync(worktree)
		writeFiles({ root: worktree, files: { '.claude/skills/team/SKILL.md': 'ours\n' } })

		expect(git({ root: worktree, args: ['status', '--porcelain', '--untracked-files=all'] })).toBe(
			'?? .claude/skills/team/SKILL.md\n',
		)
	})
})

describe('a sync whose exclude file cannot be written', () => {
	it("the sync's result and lines kept, exit 0, one line with the reason", async () => {
		const { main, worktree } = checkouts()
		const exclude = join(realpathSync(main), '.git', 'info', 'exclude')
		chmodSync(exclude, 0o444)
		const streams: StreamSpies = spyStreams()

		const { exitCode } = await runSyncCommand({
			argv: ['--agent', 'claude', '--no-agents-file'],
			cwd: worktree,
			interactive: false,
			input: process.stdin,
			output: process.stdout,
		})

		expect({
			exitCode,
			installed: existsSync(join(worktree, '.claude/skills/demo/SKILL.md')),
			stdout: linesWritten(streams.stdout),
			stderr: linesWritten(streams.stderr),
		}).toEqual({
			exitCode: 0,
			installed: true,
			stdout: [
				'✅ demo  (demo-package)',
				'no station agents: no dependency ships the dialecte-lot skill',
				'AGENTS.md: left alone (--no-agents-file)',
			],
			stderr: [
				`⚠️  the synced files could not be excluded from git: EACCES: permission denied, open '${exclude}'`,
			],
		})
	})
})

describe('a sync in a linked worktree whose HEAD cannot be read', () => {
	it("no commit on its branch -> the sync's result kept, exit 0, one line with the reason, nothing excluded", async () => {
		const { main, worktree } = checkouts()
		// a branch with no commit yet: HEAD names nothing
		git({ root: worktree, args: ['symbolic-ref', 'HEAD', 'refs/heads/unborn'] })
		// git's message in its own words, whatever the machine's language
		vi.stubEnv('LC_ALL', 'C')
		const before = excludeOf(main)
		const streams: StreamSpies = spyStreams()

		const { exitCode } = await runSyncCommand({
			argv: ['--agent', 'claude', '--no-agents-file'],
			cwd: worktree,
			interactive: false,
			input: process.stdin,
			output: process.stdout,
		})

		expect({
			exitCode,
			installed: existsSync(join(worktree, '.claude/skills/demo/SKILL.md')),
			stdout: linesWritten(streams.stdout),
			stderr: linesWritten(streams.stderr),
			exclude: excludeOf(main),
		}).toEqual({
			exitCode: 0,
			installed: true,
			stdout: [
				'✅ demo  (demo-package)',
				'no station agents: no dependency ships the dialecte-lot skill',
				'AGENTS.md: left alone (--no-agents-file)',
			],
			stderr: [
				'⚠️  the synced files could not be excluded from git: git ls-tree --name-only HEAD -- .claude/skills/ .claude/agents/: fatal: Not a valid object name HEAD',
			],
			exclude: before,
		})
	})
})
