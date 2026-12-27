import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { PassThrough } from 'node:stream'

import { spyStreams } from '../../test/stream-spies.ts'
import { thrownBy } from '../../test/thrown-by.ts'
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
	const KNOWN =
		'--agent, --copy, --from, --contributing, --no-contributing, --vendor, --agents-file, --no-agents-file'
	const refused = {
		'--no-session-check': `skills sync: unknown option --no-session-check (known: ${KNOWN})`,
		'--no-such-option': `skills sync: unknown option --no-such-option (known: ${KNOWN})`,
	}
	for (const [option, message] of Object.entries(refused))
		it(`${option} -> refused by name, nothing written`, () => {
			const error = thrownBy(() =>
				runSync({
					argv: ['--agent', 'claude', '--agents-file', option],
					cwd: root,
					vendor: 'anthropic',
				}),
			)

			expect({
				message: error?.message,
				written: ['.claude', '.agents', 'AGENTS.md'].filter((path) => existsSync(join(root, path))),
			}).toEqual({ message, written: [] })
		})

	it('on a terminal, no vendor known -> refused before any question, nothing written', async () => {
		const input = new PassThrough()
		input.end('1\n')
		const output = new PassThrough()
		let asked = ''
		output.on('data', (chunk) => (asked += String(chunk)))

		const message = await runSyncCommand({
			argv: ['--agent', 'claude', '--no-session-check'],
			cwd: root,
			interactive: true,
			input,
			output,
		}).then(
			() => undefined,
			(error: Error) => error.message,
		)

		expect({ message, asked, written: existsSync(join(root, '.claude')) }).toEqual({
			message: `skills sync: unknown option --no-session-check (known: ${KNOWN})`,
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
