import { spawnSync } from 'node:child_process'
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { putFakeNpxFirstOnPath } from '../../../test/installed-cli-fixture.ts'
import { FAKE_CLI_SCRIPT_PATH } from '../../../test/repository-cli-probe.constants.ts'
import { writeBinLink, writeFakeCli } from '../../../test/repository-cli-probe.ts'
import { readSyncManifest } from '../skills/sync-skills.ts'
import { SESSION_CHECK_COMMAND } from './session-check.constants.ts'
import { syncSessionCheck } from './session-check.ts'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const SETTINGS = '.claude/settings.json'

let root: string

function write(path: string, content: string): void {
	mkdirSync(dirname(join(root, path)), { recursive: true })
	writeFileSync(join(root, path), content)
}

function settings(): Record<string, unknown> {
	return JSON.parse(readFileSync(join(root, SETTINGS), 'utf8'))
}

function commandsOf(): string[] {
	const hooks = settings().hooks as
		| { SessionStart?: { hooks: { command: string }[] }[] }
		| undefined
	return (hooks?.SessionStart ?? []).flatMap((group) => group.hooks.map((hook) => hook.command))
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), 'dialecte-cli-session-check-'))
	write('.claude/skills/.dialecte-skills.json', JSON.stringify({ installed: [] }))
})

afterEach(() => {
	rmSync(root, { recursive: true, force: true })
})

describe('syncSessionCheck', () => {
	it('no settings.json -> created with the SessionStart hook, recorded in the manifest', () => {
		expect(syncSessionCheck({ cwd: root, enabled: true })).toBe('added')

		expect(commandsOf()).toEqual([SESSION_CHECK_COMMAND])
		expect(readSyncManifest(join(root, '.claude/skills')).sessionCheck).toBe(true)
	})

	it('an existing settings.json -> the hook merged, every other key and hook untouched', () => {
		write(
			SETTINGS,
			JSON.stringify({
				permissions: { allow: ['Bash(ls)'] },
				hooks: {
					PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'echo pre' }] }],
					SessionStart: [{ hooks: [{ type: 'command', command: 'echo mine' }] }],
				},
			}),
		)

		syncSessionCheck({ cwd: root, enabled: true })

		const merged = settings()
		expect(merged.permissions).toEqual({ allow: ['Bash(ls)'] })
		expect((merged.hooks as Record<string, unknown>).PreToolUse).toEqual([
			{ matcher: 'Bash', hooks: [{ type: 'command', command: 'echo pre' }] },
		])
		expect(commandsOf()).toEqual(['echo mine', SESSION_CHECK_COMMAND])
	})

	it('a second sync -> the hook is not duplicated', () => {
		syncSessionCheck({ cwd: root, enabled: true })

		expect(syncSessionCheck({ cwd: root, enabled: true })).toBe('unchanged')

		expect(commandsOf()).toEqual([SESSION_CHECK_COMMAND])
	})

	it('disabled after it was added -> the hook removed, the rest of settings.json kept', () => {
		write(SETTINGS, JSON.stringify({ permissions: { allow: ['Bash(ls)'] } }))
		syncSessionCheck({ cwd: root, enabled: true })

		expect(syncSessionCheck({ cwd: root, enabled: false })).toBe('removed')

		expect(commandsOf()).toEqual([])
		expect(settings()).toEqual({ permissions: { allow: ['Bash(ls)'] } })
		expect(readSyncManifest(join(root, '.claude/skills')).sessionCheck).toBeUndefined()
	})

	it('a hook the user wrote with the same command -> kept, not recorded, so never removed', () => {
		write(
			SETTINGS,
			JSON.stringify({
				hooks: { SessionStart: [{ hooks: [{ type: 'command', command: SESSION_CHECK_COMMAND }] }] },
			}),
		)

		expect(syncSessionCheck({ cwd: root, enabled: true })).toBe('kept')
		expect(syncSessionCheck({ cwd: root, enabled: false })).toBe('unchanged')

		expect(commandsOf()).toEqual([SESSION_CHECK_COMMAND])
	})

	it('a settings.json that is not JSON -> left untouched', () => {
		write(SETTINGS, '{ not json')

		expect(syncSessionCheck({ cwd: root, enabled: true })).toBe('invalid')

		expect(readFileSync(join(root, SETTINGS), 'utf8')).toBe('{ not json')
	})

	it('disabled and nothing was ever added -> no settings.json created', () => {
		expect(syncSessionCheck({ cwd: root, enabled: false })).toBe('unchanged')

		expect(existsSync(join(root, SETTINGS))).toBe(false)
	})

	it("the hook command runs the project's own bin from its root, never npx", () => {
		expect(SESSION_CHECK_COMMAND).toContain('cd "${CLAUDE_PROJECT_DIR:-.}"')
		expect(SESSION_CHECK_COMMAND).toContain('./node_modules/.bin/dialecte doctor --brief')
		expect(SESSION_CHECK_COMMAND).not.toMatch(/\bnpx\b/)
	})

	it('one-line keys and a one-line user hook -> byte for byte the same after add and after remove', () => {
		const permissions = '"permissions": {"allow": ["Bash(ls)", "Read"]}'
		const userHook =
			'"PreToolUse": [{"matcher": "Bash", "hooks": [{"type": "command", "command": "echo pre"}]}]'
		const original = `{\n  ${permissions},\n  "hooks": {\n    ${userHook}\n  }\n}\n`
		write(SETTINGS, original)

		syncSessionCheck({ cwd: root, enabled: true })
		const added = readFileSync(join(root, SETTINGS), 'utf8')
		expect(added).toContain(`  ${permissions},\n`)
		expect(added).toContain(`    ${userHook},\n`)

		syncSessionCheck({ cwd: root, enabled: false })
		expect(readFileSync(join(root, SETTINGS), 'utf8')).toBe(original)
	})

	it('a tab-indented file with CRLF line ends -> the hook is inserted with tabs and CRLF', () => {
		write(SETTINGS, '{\r\n\t"permissions": {"allow": []}\r\n}\r\n')

		syncSessionCheck({ cwd: root, enabled: true })

		const text = readFileSync(join(root, SETTINGS), 'utf8')
		expect(text).toContain('\t"permissions": {"allow": []},\r\n')
		expect(text).not.toMatch(/[^\r]\n/)
		expect(text).toContain('\t\t"SessionStart"')
	})

	it.each([
		['hooks is an array', '{"hooks": []}'],
		['hooks is a string', '{"hooks": "none"}'],
		['hooks.SessionStart is an object', '{"hooks": {"SessionStart": {}}}'],
	])('%s -> invalid-hooks, the file untouched, nothing recorded', (_title, text) => {
		write(SETTINGS, text)

		expect(syncSessionCheck({ cwd: root, enabled: true })).toBe('invalid-hooks')

		expect(readFileSync(join(root, SETTINGS), 'utf8')).toBe(text)
		expect(readSyncManifest(join(root, '.claude/skills')).sessionCheck).toBeUndefined()
	})

	it('a settings.json sync created -> deleted when removing the hook leaves nothing', () => {
		syncSessionCheck({ cwd: root, enabled: true })

		expect(syncSessionCheck({ cwd: root, enabled: false })).toBe('removed')

		expect(existsSync(join(root, SETTINGS))).toBe(false)
		expect(readSyncManifest(join(root, '.claude/skills')).settingsCreated).toBeUndefined()
	})

	it("a settings.json of the user's that ends up empty -> kept as it is", () => {
		write(SETTINGS, '{}\n')
		syncSessionCheck({ cwd: root, enabled: true })

		syncSessionCheck({ cwd: root, enabled: false })

		expect(JSON.parse(readFileSync(join(root, SETTINGS), 'utf8'))).toEqual({})
	})

	describe('add then remove gives back the original bytes', () => {
		const PRE =
			'"PreToolUse": [{"matcher": "Bash", "hooks": [{"type": "command", "command": "echo pre"}]}]'
		const MINE = '{"matcher": "x", "hooks": [{"type": "command", "command": "echo mine"}]}'
		const shapes: [string, string][] = [
			[
				'another SessionStart group, tab-indented',
				`{\n\t"hooks": {\n\t\t"SessionStart": [\n\t\t\t${MINE}\n\t\t]\n\t}\n}\n`,
			],
			['empty object with a newline', '{}\n'],
			['empty object without a newline', '{}'],
			['an empty object spread on two lines', '{\n}\n'],
			['hooks without SessionStart', `{\n  "hooks": {\n    ${PRE}\n  }\n}\n`],
			[
				'comments and trailing commas',
				'{\n  // mine\n  "a": [1, 2,], // keep\n  "hooks": {\n    "SessionStart": [\n      // none yet\n    ],\n  },\n}\n',
			],
			['CRLF without a final newline', '{\r\n  "a": 1\r\n}'],
			['one line with an empty hooks of the user', '{"a":1,"hooks":{}}'],
			['an empty SessionStart of the user', '{"hooks":{"SessionStart":[]}}\n'],
			['a block comment as the last member', '{\n  "a": 1 /* last */\n}\n'],
		]

		it.each(shapes)('%s', (_title, original) => {
			write(SETTINGS, original)

			syncSessionCheck({ cwd: root, enabled: true })
			expect(readFileSync(join(root, SETTINGS), 'utf8')).toContain(
				JSON.stringify(SESSION_CHECK_COMMAND),
			)
			syncSessionCheck({ cwd: root, enabled: false })

			expect(readFileSync(join(root, SETTINGS), 'utf8')).toBe(original)
		})
	})

	it('the hook added into an existing file clears a stale settingsCreated: removing it keeps the file', () => {
		syncSessionCheck({ cwd: root, enabled: true })
		// the user removes our hook and writes their own content
		write(SETTINGS, '{"permissions": {"allow": []}}\n')
		syncSessionCheck({ cwd: root, enabled: true })
		expect(readSyncManifest(join(root, '.claude/skills')).settingsCreated).toBeUndefined()
		write(SETTINGS, '{}\n')
		syncSessionCheck({ cwd: root, enabled: true })

		syncSessionCheck({ cwd: root, enabled: false })

		expect(existsSync(join(root, SETTINGS))).toBe(true)
	})

	describe('the file edited by hand after the add: only our handler or group goes, the rest stays valid', () => {
		const MINE = '{"matcher":"x","hooks":[{"type":"command","command":"echo mine"}]}'
		const OURS = `{"matcher":"startup|resume","hooks":[{"type":"command","command":${JSON.stringify(SESSION_CHECK_COMMAND)},"timeout":30}]}`
		function wrap(groups: string): string {
			return `{"hooks":{"SessionStart":[${groups}]}}`
		}

		function removeFrom(edited: string): string {
			syncSessionCheck({ cwd: root, enabled: true })
			write(SETTINGS, edited)
			syncSessionCheck({ cwd: root, enabled: false })
			return readFileSync(join(root, SETTINGS), 'utf8')
		}

		const cases: [string, string, string][] = [
			['compact, our group last', wrap(`${MINE},${OURS}`), wrap(MINE)],
			['compact, our group first', wrap(`${OURS},${MINE}`), wrap(MINE)],
			['compact, our group alone', wrap(OURS), '{"hooks":{"SessionStart":[]}}'],
			[
				'multi-line, the user group after ours',
				`{\n  "hooks": {\n    "SessionStart": [\n      ${OURS},\n      ${MINE}\n    ]\n  }\n}\n`,
				`{\n  "hooks": {\n    "SessionStart": [\n      ${MINE}\n    ]\n  }\n}\n`,
			],
			[
				'multi-line, the user group before ours',
				`{\n\t"hooks": {\n\t\t"SessionStart": [\n\t\t\t${MINE},\n\t\t\t${OURS}\n\t\t]\n\t}\n}\n`,
				`{\n\t"hooks": {\n\t\t"SessionStart": [\n\t\t\t${MINE}\n\t\t]\n\t}\n}\n`,
			],
			[
				'our handler inside a group the user extended, last',
				wrap(
					'{"matcher":"x","hooks":[{"type":"command","command":"echo mine"},{"type":"command","command":' +
						JSON.stringify(SESSION_CHECK_COMMAND) +
						'}]}',
				),
				wrap(MINE),
			],
			[
				'our handler inside a group the user extended, first',
				wrap(
					'{"matcher":"x","hooks":[{"type":"command","command":' +
						JSON.stringify(SESSION_CHECK_COMMAND) +
						'},{"type":"command","command":"echo mine"}]}',
				),
				wrap(MINE),
			],
		]

		it.each(cases)('%s', (_title, edited, expected) => {
			const result = removeFrom(edited)

			expect(result).toBe(expected)
			expect(() => JSON.parse(result)).not.toThrow()
		})

		it('a file the splice cannot read the same way twice -> nothing written, not-removed, still recorded', () => {
			// duplicate "hooks" keys: the parser keeps the last, a tree walk meets the first
			const edited = `{"hooks":{"SessionStart":[${MINE}]},"hooks":{"SessionStart":[${OURS}]}}`
			syncSessionCheck({ cwd: root, enabled: true })
			write(SETTINGS, edited)

			expect(syncSessionCheck({ cwd: root, enabled: false })).toBe('not-removed')

			expect(readFileSync(join(root, SETTINGS), 'utf8')).toBe(edited)
			expect(readSyncManifest(join(root, '.claude/skills')).sessionCheck).toBe(true)
		})
	})

	describe('an older hook command is ours too', () => {
		const OLD = 'npx @dialecte/cli doctor --brief'

		it('a sync adds no second hook beside it', () => {
			write(
				SETTINGS,
				JSON.stringify({
					hooks: { SessionStart: [{ hooks: [{ type: 'command', command: OLD }] }] },
				}),
			)

			expect(syncSessionCheck({ cwd: root, enabled: true })).toBe('kept-older')

			expect(commandsOf()).toEqual([OLD])
		})

		it('removing it when the manifest recorded the check without the inserted text', () => {
			syncSessionCheck({ cwd: root, enabled: true })
			// a manifest written before the exact text was recorded
			const folder = join(root, '.claude/skills')
			const manifest = readSyncManifest(folder)
			write(
				'.claude/skills/.dialecte-skills.json',
				JSON.stringify({ ...manifest, sessionCheckInserted: undefined }),
			)
			write(
				SETTINGS,
				JSON.stringify(
					{ hooks: { SessionStart: [{ hooks: [{ type: 'command', command: OLD }] }] } },
					null,
					2,
				),
			)

			expect(syncSessionCheck({ cwd: root, enabled: false })).toBe('removed')

			expect(commandsOf()).toEqual([])
		})
	})
})

describe('the hook command', () => {
	const MISSING_LINE =
		'dialecte doctor --brief: no runnable @dialecte/cli in this project (node_modules/.bin/dialecte): npm install --save-dev @dialecte/cli\n'
	let npxRecord: string
	let parent: string

	/** A fake cli recording its arguments and working folder to `record`, printing one marker line. */
	function recordingScript(record: string): string {
		return `#!/usr/bin/env node\nrequire('node:fs').appendFileSync(${JSON.stringify(record)}, JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd() }) + '\\n')\nconsole.log('fake doctor ran')\n`
	}

	/** The hook as Claude Code runs it: a shell, `cwd` the session folder, `projectDir` the project folder (unset: absent). */
	function runHook(params: { cwd: string; projectDir: string | undefined }) {
		const env = { ...process.env }
		if (params.projectDir === undefined) delete env.CLAUDE_PROJECT_DIR
		else env.CLAUDE_PROJECT_DIR = params.projectDir
		return spawnSync('sh', ['-c', SESSION_CHECK_COMMAND], {
			cwd: params.cwd,
			env,
			encoding: 'utf8',
		})
	}

	function recordedRuns(record: string): { args: string[]; cwd: string }[] {
		return readFileSync(record, 'utf8')
			.trim()
			.split('\n')
			.map((line) => JSON.parse(line))
	}

	beforeEach(() => {
		npxRecord = putFakeNpxFirstOnPath()
		parent = mkdtempSync(join(tmpdir(), 'dialecte-cli-hook-'))
	})

	afterEach(() => {
		vi.unstubAllEnvs()
		rmSync(parent, { recursive: true, force: true })
	})

	it('the own bin, the project under a folder whose name holds a space -> it ran with doctor --brief from the project root, its output shown, the fake npx never ran', () => {
		const project = join(parent, 'my project')
		mkdirSync(project)
		const record = join(parent, 'record.txt')
		writeFakeCli({ folder: project, script: recordingScript(record) })

		const result = runHook({ cwd: project, projectDir: project })

		expect(existsSync(record)).toBe(true)
		expect(recordedRuns(record)).toEqual([
			{ args: ['doctor', '--brief'], cwd: realpathSync(project) },
		])
		expect(result.stdout).toBe('fake doctor ran\n')
		expect(result.status).toBe(0)
		expect(existsSync(npxRecord)).toBe(false)
	})

	const sessions = {
		'the session in a subfolder, CLAUDE_PROJECT_DIR the project': {
			session: (project: string) => join(project, 'packages/a'),
			projectDir: (project: string): string | undefined => project,
		},
		'CLAUDE_PROJECT_DIR unset, run from the project root': {
			session: (project: string) => project,
			projectDir: (): string | undefined => undefined,
		},
	}
	for (const [title, testCase] of Object.entries(sessions))
		it(`${title} -> the root's bin ran, from the root`, () => {
			const project = join(parent, 'project')
			mkdirSync(join(project, 'packages/a'), { recursive: true })
			const record = join(parent, 'record.txt')
			writeFakeCli({ folder: project, script: recordingScript(record) })

			const result = runHook({
				cwd: testCase.session(project),
				projectDir: testCase.projectDir(project),
			})

			expect(existsSync(record)).toBe(true)
			expect(recordedRuns(record)).toEqual([
				{ args: ['doctor', '--brief'], cwd: realpathSync(project) },
			])
			expect(result.status).toBe(0)
			expect(existsSync(npxRecord)).toBe(false)
		})

	it('no bin, an npx first on the PATH -> the missing line alone on standard output, exit 0, npx never ran', () => {
		const project = join(parent, 'project')
		mkdirSync(project)

		const result = runHook({ cwd: project, projectDir: project })

		expect(result.stdout).toBe(MISSING_LINE)
		expect(result.status).toBe(0)
		expect(existsSync(npxRecord)).toBe(false)
	})

	it("no bin in the project, a cli in the parent folder's node_modules -> the missing line, the parent's cli never ran", () => {
		const project = join(parent, 'project')
		mkdirSync(project)
		const record = join(parent, 'record.txt')
		writeFakeCli({ folder: parent, script: recordingScript(record) })

		const result = runHook({ cwd: project, projectDir: project })

		expect(result.stdout).toBe(MISSING_LINE)
		expect(result.status).toBe(0)
		expect(existsSync(record)).toBe(false)
	})

	const unrunnable = {
		'a dangling .bin/dialecte': (project: string) => writeBinLink({ folder: project }),
		'a bin without the execute bit': (project: string) => {
			writeFakeCli({ folder: project, script: '#!/usr/bin/env node\nconsole.log("ran")\n' })
			chmodSync(join(project, FAKE_CLI_SCRIPT_PATH), 0o644)
		},
	}
	for (const [title, install] of Object.entries(unrunnable))
		it(`${title} -> the missing line, exit 0`, () => {
			const project = join(parent, 'project')
			mkdirSync(project)
			install(project)

			const result = runHook({ cwd: project, projectDir: project })

			expect(result.stdout).toBe(MISSING_LINE)
			expect(result.status).toBe(0)
		})
})

describe('a hook an older release wrote is replaced', () => {
	const BEFORE = '{\n  "permissions": {\n    "allow": ["Bash(ls)"]\n  }\n}\n'
	const CUT =
		'{\n  "permissions": {\n    "allow": ["Bash(ls)"]\n  },\n  "hooks": {\n    "SessionStart": []\n  }\n}\n'
	const OLDER_ADDED = {
		'npx --no-install': {
			file: '{\n  "permissions": {\n    "allow": ["Bash(ls)"]\n  },\n  "hooks": {\n    "SessionStart": [\n      {\n        "matcher": "startup|resume",\n        "hooks": [\n          {\n            "type": "command",\n            "command": "npx --no-install @dialecte/cli doctor --brief",\n            "timeout": 30\n          }\n        ]\n      }\n    ]\n  }\n}\n',
			inserted:
				',\n  "hooks": {\n    "SessionStart": [\n      {\n        "matcher": "startup|resume",\n        "hooks": [\n          {\n            "type": "command",\n            "command": "npx --no-install @dialecte/cli doctor --brief",\n            "timeout": 30\n          }\n        ]\n      }\n    ]\n  }',
		},
		npx: {
			file: '{\n  "permissions": {\n    "allow": ["Bash(ls)"]\n  },\n  "hooks": {\n    "SessionStart": [\n      {\n        "matcher": "startup|resume",\n        "hooks": [\n          {\n            "type": "command",\n            "command": "npx @dialecte/cli doctor --brief",\n            "timeout": 30\n          }\n        ]\n      }\n    ]\n  }\n}\n',
			inserted:
				',\n  "hooks": {\n    "SessionStart": [\n      {\n        "matcher": "startup|resume",\n        "hooks": [\n          {\n            "type": "command",\n            "command": "npx @dialecte/cli doctor --brief",\n            "timeout": 30\n          }\n        ]\n      }\n    ]\n  }',
		},
	}
	const OLDER_BESIDE_CURRENT =
		'{\n  "permissions": {\n    "allow": ["Bash(ls)"]\n  },\n  "hooks": {\n    "SessionStart": [\n      {\n        "matcher": "startup|resume",\n        "hooks": [\n          {\n            "type": "command",\n            "command": "npx --no-install @dialecte/cli doctor --brief",\n            "timeout": 30\n          },\n          {\n            "type": "command",\n            "command": ' +
		JSON.stringify(SESSION_CHECK_COMMAND) +
		',\n            "timeout": 30\n          }\n        ]\n      }\n    ]\n  }\n}\n'

	function manifestOf(inserted: string | undefined): string {
		return JSON.stringify({ installed: [], sessionCheck: true, sessionCheckInserted: inserted })
	}

	const rows = {
		'npx --no-install, with its inserted bytes -> the file before the older add': {
			file: OLDER_ADDED['npx --no-install'].file,
			manifest: manifestOf(OLDER_ADDED['npx --no-install'].inserted),
			afterDisable: BEFORE,
		},
		'npx, with its inserted bytes -> the file before the older add': {
			file: OLDER_ADDED.npx.file,
			manifest: manifestOf(OLDER_ADDED.npx.inserted),
			afterDisable: BEFORE,
		},
		'npx --no-install, a manifest without the inserted bytes -> the lone group cut to an empty list':
			{
				file: OLDER_ADDED['npx --no-install'].file,
				manifest: manifestOf(undefined),
				afterDisable: CUT,
			},
		'an older handler beside a current one in the same group, the inserted bytes no longer whole -> one current handler, then the whole group cut':
			{
				file: OLDER_BESIDE_CURRENT,
				manifest: manifestOf(OLDER_ADDED['npx --no-install'].inserted),
				afterDisable: CUT,
			},
	}
	it.each(Object.entries(rows))('%s', (_title, row) => {
		write(SETTINGS, row.file)
		write('.claude/skills/.dialecte-skills.json', row.manifest)

		expect(syncSessionCheck({ cwd: root, enabled: true })).toBe('updated')

		expect(commandsOf()).toEqual([SESSION_CHECK_COMMAND])
		const manifest = readSyncManifest(join(root, '.claude/skills'))
		expect(manifest.sessionCheck).toBe(true)
		expect(manifest.sessionCheckInserted).toContain(JSON.stringify(SESSION_CHECK_COMMAND))
		expect(manifest.sessionCheckInserted).not.toContain('npx')

		expect(syncSessionCheck({ cwd: root, enabled: false })).toBe('removed')

		expect(readFileSync(join(root, SETTINGS), 'utf8')).toBe(row.afterDisable)
	})

	const OLDER_HOOK =
		'{"matcher":"startup|resume","hooks":[{"type":"command","command":"npx --no-install @dialecte/cli doctor --brief","timeout":30}]}'
	const MINE = '{"matcher":"x","hooks":[{"type":"command","command":"echo mine"}]}'

	it('a settings file sync created, holding only an older hook -> updated with settingsCreated kept, then removed and the file gone', () => {
		write(
			SETTINGS,
			'{\n  "hooks": {\n    "SessionStart": [\n      {\n        "matcher": "startup|resume",\n        "hooks": [\n          {\n            "type": "command",\n            "command": "npx --no-install @dialecte/cli doctor --brief",\n            "timeout": 30\n          }\n        ]\n      }\n    ]\n  }\n}\n',
		)
		write(
			'.claude/skills/.dialecte-skills.json',
			JSON.stringify({
				installed: [],
				sessionCheck: true,
				settingsCreated: true,
				sessionCheckInserted:
					'\n  "hooks": {\n    "SessionStart": [\n      {\n        "matcher": "startup|resume",\n        "hooks": [\n          {\n            "type": "command",\n            "command": "npx --no-install @dialecte/cli doctor --brief",\n            "timeout": 30\n          }\n        ]\n      }\n    ]\n  }\n',
			}),
		)

		expect(syncSessionCheck({ cwd: root, enabled: true })).toBe('updated')

		expect(readSyncManifest(join(root, '.claude/skills')).settingsCreated).toBe(true)
		expect(syncSessionCheck({ cwd: root, enabled: false })).toBe('removed')

		expect(existsSync(join(root, SETTINGS))).toBe(false)
	})

	it('a recorded current hook, then an npx group the user added -> kept-older, nothing written', () => {
		const current = JSON.stringify(SESSION_CHECK_COMMAND)
		const inserted = `,\n  "hooks": {\n    "SessionStart": [\n      {\n        "matcher": "startup|resume",\n        "hooks": [\n          {\n            "type": "command",\n            "command": ${current},\n            "timeout": 30\n          }\n        ]\n      }\n    ]\n  }`
		const edited = `{\n  "permissions": {\n    "allow": ["Bash(ls)"]\n  },\n  "hooks": {\n    "SessionStart": [\n      {\n        "matcher": "startup|resume",\n        "hooks": [\n          {\n            "type": "command",\n            "command": ${current},\n            "timeout": 30\n          }\n        ]\n      },\n      {\n        "matcher": "mine",\n        "hooks": [\n          {\n            "type": "command",\n            "command": "npx --no-install @dialecte/cli doctor --brief"\n          }\n        ]\n      }\n    ]\n  }\n}\n`
		const manifest = JSON.stringify({
			installed: [],
			sessionCheck: true,
			sessionCheckInserted: inserted,
		})
		write(SETTINGS, edited)
		write('.claude/skills/.dialecte-skills.json', manifest)

		expect(syncSessionCheck({ cwd: root, enabled: true })).toBe('kept-older')

		expect(readFileSync(join(root, SETTINGS), 'utf8')).toBe(edited)
		expect(readFileSync(join(root, '.claude/skills/.dialecte-skills.json'), 'utf8')).toBe(manifest)
	})

	it('a recorded older hook in a file holding duplicate hooks keys -> not-updated, the file untouched, still recorded', () => {
		// duplicate "hooks" keys: the parser keeps the last, a tree walk meets the first
		const edited = `{"hooks":{"SessionStart":[${MINE}]},"hooks":{"SessionStart":[${OLDER_HOOK}]}}`
		write(SETTINGS, edited)
		write(
			'.claude/skills/.dialecte-skills.json',
			JSON.stringify({ installed: [], sessionCheck: true }),
		)

		expect(syncSessionCheck({ cwd: root, enabled: true })).toBe('not-updated')

		expect(readFileSync(join(root, SETTINGS), 'utf8')).toBe(edited)
		expect(readSyncManifest(join(root, '.claude/skills')).sessionCheck).toBe(true)
	})

	it('an older hook the user wrote, not recorded -> kept-older, the file untouched, nothing recorded', () => {
		const written = `{"hooks":{"SessionStart":[${OLDER_HOOK}]}}`
		write(SETTINGS, written)

		expect(syncSessionCheck({ cwd: root, enabled: true })).toBe('kept-older')

		expect(readFileSync(join(root, SETTINGS), 'utf8')).toBe(written)
		const manifest = readSyncManifest(join(root, '.claude/skills'))
		expect(manifest.sessionCheck).toBeUndefined()
		expect(manifest.sessionCheckInserted).toBeUndefined()
	})
})
