import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { PassThrough } from 'node:stream'

import { spyStreams } from '../../test/stream-spies.ts'
import { runSync, runSyncCommand } from './skills.ts'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const SETTINGS = '.claude/settings.json'
const MANIFEST = '.claude/skills/.dialecte-skills.json'
const HOOK_FIELDS = ['sessionCheck', 'settingsCreated', 'sessionCheckInserted']

let root: string

function write(path: string, content: string): void {
	mkdirSync(dirname(join(root, path)), { recursive: true })
	writeFileSync(join(root, path), content)
}

/** The text of a file, or undefined when there is none. */
function textOf(path: string): string | undefined {
	return existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : undefined
}

function syncForClaude(): void {
	runSync({ argv: ['--agent', 'claude'], cwd: root, vendor: 'anthropic' })
}

/** A settings file of the user: CRLF line ends, tab indents and a comment; `members` come before the permissions. */
function settingsOfTheUser(members: readonly string[] = []): string {
	return [
		'{',
		"\t// the team's own settings",
		...members,
		'\t"permissions": {',
		'\t\t"allow": ["Bash(ls)"]',
		'\t}',
		'}',
		'',
	].join('\r\n')
}

/** The `hooks` member an earlier sync inserted, holding `command`. */
function hookMember(command: string): string[] {
	return [
		'\t"hooks": {',
		'\t\t"SessionStart": [',
		'\t\t\t{',
		'\t\t\t\t"matcher": "startup|resume",',
		`\t\t\t\t"hooks": [{ "type": "command", "command": ${JSON.stringify(command)}, "timeout": 30 }]`,
		'\t\t\t}',
		'\t\t]',
		'\t},',
	]
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), 'dialecte-cli-no-hook-'))
	// core ships the dialecte-lot skill the station agents point at
	write('package.json', JSON.stringify({ dependencies: { '@dialecte/core': '1' } }))
	write(
		'node_modules/@dialecte/core/package.json',
		JSON.stringify({ name: '@dialecte/core', version: '1.0.0' }),
	)
	write(
		'node_modules/@dialecte/core/skills/dialecte-lot/SKILL.md',
		'---\nname: demo\ndescription: Use it.\n---\n',
	)
	spyStreams()
})

afterEach(() => {
	vi.restoreAllMocks()
	rmSync(root, { recursive: true, force: true })
})

describe('a claude-target sync writes no session hook', () => {
	const userFiles = {
		'no settings file -> the station agents written, no settings file made': undefined,
		'a settings file of the user -> the station agents written, the file byte for byte':
			settingsOfTheUser(),
	}
	for (const [title, settings] of Object.entries(userFiles))
		it(title, () => {
			if (settings !== undefined) write(SETTINGS, settings)

			syncForClaude()

			expect({
				reviewer: existsSync(join(root, '.claude/agents/dialecte-reviewer.md')),
				settings: textOf(SETTINGS),
			}).toEqual({ reviewer: true, settings })
		})

	const earlierHooks = {
		'running the own bin':
			'cd "${CLAUDE_PROJECT_DIR:-.}" && if [ -x ./node_modules/.bin/dialecte ]; then ./node_modules/.bin/dialecte doctor --brief; else echo "dialecte doctor --brief: no runnable @dialecte/cli in this project (node_modules/.bin/dialecte): npm install --save-dev @dialecte/cli"; fi',
		'through npx --no-install': 'npx --no-install @dialecte/cli doctor --brief',
		'through npx': 'npx @dialecte/cli doctor --brief',
	}
	for (const [title, command] of Object.entries(earlierHooks))
		it(`an earlier sync's hook ${title} -> the settings byte for byte, the three hook fields gone from the manifest`, () => {
			const settings = settingsOfTheUser(hookMember(command))
			write(SETTINGS, settings)
			write(
				MANIFEST,
				JSON.stringify({
					installed: [],
					sessionCheck: true,
					settingsCreated: true,
					sessionCheckInserted: hookMember(command).join('\r\n'),
				}),
			)

			syncForClaude()

			const manifest: Record<string, unknown> = JSON.parse(textOf(MANIFEST) ?? '{}')
			expect({
				reviewer: existsSync(join(root, '.claude/agents/dialecte-reviewer.md')),
				settings: textOf(SETTINGS),
				hookFields: HOOK_FIELDS.filter((field) => field in manifest),
			}).toEqual({ reviewer: true, settings, hookFields: [] })
		})
})

describe('an option skills sync does not know', () => {
	/** The whole refusal: its first line, then the usage section of `skills`. */
	function refusalOf(line: string): string {
		return [
			line,
			'',
			'skills - Agent skills shipped in skills/<name>/: sync | generate | check | changed',
			'',
			'  dialecte skills sync [--agent claude,copilot,agents] [--copy] [--from <workspace>] [--contributing | --no-contributing] [--vendor <id>] [--agents-file | --no-agents-file]',
			'  dialecte skills generate [zero-config flags]',
			'  dialecte skills check [--workspace <dir>] [zero-config flags]',
			'  dialecte skills changed [--base <ref>]',
			'',
			'  sync - install the consumer skills of your dependencies (or of local checkouts) for your agents;',
			'         --contributing adds the contributor skills, remembered until --no-contributing; remembers',
			'         the model vendor; with the contributor skills, a doctor --brief session-start check in',
			'         AGENTS.md and the station agents; a missing AGENTS.md is created only on a yes or with',
			'         --agents-file, the section is never removed, and --no-agents-file leaves AGENTS.md alone;',
			'         an unknown option is refused',
			'  generate - rewrite the generated blocks (verb map, method index, hook files) from the source',
			'  check - fail on a cited API / path / npm script / cli invocation that does not exist, or a stale',
			'          block',
			'  changed - per skill, hand-written change (evals due) or generated blocks only',
			"  in a linked worktree of the cli's own repository, check judges commands and stations by that",
			"    worktree's doc/commands/surface.json, or by the running cli's own lists when that file is absent",
			'    or unreadable',
			'',
			'e.g. dialecte skills sync --agent claude',
		].join('\n')
	}

	/** What `skills sync` with `argv` answered (an error: its message) and what it wrote. */
	async function refusedSync(argv: string[]) {
		const answer = await runSyncCommand({
			argv,
			cwd: root,
			interactive: false,
			input: new PassThrough(),
			output: new PassThrough(),
		}).catch((error: Error) => error.message)
		const written = ['.claude', '.agents', 'AGENTS.md'].filter((path) =>
			existsSync(join(root, path)),
		)
		return { answer, written }
	}

	for (const option of ['--no-session-check', '--no-such-option'])
		it(`${option} -> refused by name, nothing written`, async () => {
			const refused = await refusedSync(['--agent', 'claude', '--agents-file', option])

			expect(refused).toEqual({
				answer: { exitCode: 2, output: refusalOf(`skills: unknown option ${option}`) },
				written: [],
			})
		})

	it.each(['--agent', '--from', '--vendor'])(
		'%s given last without its value -> refused, nothing written',
		async (option) => {
			const refused = await refusedSync(['--agents-file', option])

			expect(refused).toEqual({
				answer: { exitCode: 2, output: refusalOf(`skills: ${option} needs a value`) },
				written: [],
			})
		},
	)

	it('on a terminal, no vendor known -> refused before any question, nothing written', async () => {
		const input = new PassThrough()
		input.end('1\n')
		const output = new PassThrough()
		let asked = ''
		output.on('data', (chunk) => (asked += String(chunk)))

		const answer = await runSyncCommand({
			argv: ['--agent', 'claude', '--no-session-check'],
			cwd: root,
			interactive: true,
			input,
			output,
		}).catch((error: Error) => error.message)

		expect({ answer, asked, written: existsSync(join(root, '.claude')) }).toEqual({
			answer: { exitCode: 2, output: refusalOf('skills: unknown option --no-session-check') },
			asked: '',
			written: false,
		})
	})
})

describe('the AGENTS.md section', () => {
	const SECTION =
		'<!-- dialecte-skills:session-check -->\n\nAt the start of a session, run `node_modules/.bin/dialecte doctor --brief` from the repository root, never through npx: nothing printed means the Dialecte skills are in sync; otherwise each line is a problem with its fix. No such file means this project does not install @dialecte/cli: npm install --save-dev @dialecte/cli.\n\n<!-- /dialecte-skills:session-check -->\n'
	const rows = {
		'--no-agents-file -> AGENTS.md untouched': {
			flags: ['--no-agents-file'],
			expected: '# Mine\n',
		},
		'no flag -> the section written': { flags: [], expected: `# Mine\n\n${SECTION}` },
	}
	for (const [title, row] of Object.entries(rows))
		it(title, () => {
			write('AGENTS.md', '# Mine\n')

			runSync({ argv: ['--agent', 'claude', ...row.flags], cwd: root, vendor: 'anthropic' })

			expect(textOf('AGENTS.md')).toBe(row.expected)
		})
})
