/** `dialecte config` is a registered command: it runs from the cli entry, the help names its usage and notes. */
import { spawnSync } from 'node:child_process'
import { realpathSync } from 'node:fs'

import { CONFIG_USAGE_LINES } from '../../test/config-call.constants.ts'
import { createSetWorkspace } from '../../test/config-call.ts'
import { CLI_SOURCE } from '../../test/handover-store-scenario.constants.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import {
	KEPT_VARIABLES,
	MESSAGE_WORD,
	NO_SETTINGS_PATTERN,
	CONFIG_NOTES,
	CONFIG_SUMMARY,
} from './config-registered.constants.ts'
import { failureLineOf } from './config.ts'

import { describe, expect, it } from 'vitest'

import type { SettingsWorkspace } from '../lib/config/__tests__/settings-workspace.types.ts'

/** The cli run as a process in `cwd` with a cleaned environment: the kept variables, a scratch home and config folder. */
function runCli(params: { argv: string[]; workspace: SettingsWorkspace }) {
	const { workspace } = params
	const kept = KEPT_VARIABLES.flatMap((name) =>
		process.env[name] === undefined ? [] : [[name, process.env[name]] as const],
	)
	const result = spawnSync(process.execPath, [CLI_SOURCE, ...params.argv], {
		encoding: 'utf8',
		cwd: workspace.root,
		env: {
			...Object.fromEntries(kept),
			HOME: temporaryFolder('dialecte-cli-home-'),
			XDG_CONFIG_HOME: workspace.environment.XDG_CONFIG_HOME,
			GIT_CONFIG_NOSYSTEM: '1',
		},
	})
	return { status: result.status, stdout: result.stdout, stderr: result.stderr }
}

/** The text with every run of whitespace one space. */
function collapsed(text: string): string {
	return text.replace(/\s+/g, ' ').trim()
}

describe('config from the cli entry', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('config list in a repository with no settings → exit 0 and the no-settings line naming the repository file and the personal file', () => {
		const workspace = createSetWorkspace()

		const run = runCli({ argv: ['config', 'list'], workspace })

		const match = NO_SETTINGS_PATTERN.exec(run.stdout.trimEnd())
		expect({
			status: run.status,
			projectFolder: match && realpathSync.native(match[1]),
			personalFolder: match && realpathSync.native(match[2]),
		}).toEqual({
			status: 0,
			projectFolder: realpathSync.native(workspace.root),
			personalFolder: realpathSync.native(workspace.environment.XDG_CONFIG_HOME ?? ''),
		})
	})

	it('config --help → the summary, the four usage lines and the four notes exactly as the map writes them (whitespace collapsed), exit 0', () => {
		const workspace = createSetWorkspace()

		const run = runCli({ argv: ['config', '--help'], workspace })

		const text = collapsed(run.stdout)
		expect({
			status: run.status,
			summary: text.includes(collapsed(`config - ${CONFIG_SUMMARY}`)),
			usage: CONFIG_USAGE_LINES.map((line) => text.includes(collapsed(line))),
			notes: CONFIG_NOTES.map((note) => text.includes(collapsed(note))),
		}).toEqual({
			status: 0,
			summary: true,
			usage: CONFIG_USAGE_LINES.map(() => true),
			notes: CONFIG_NOTES.map(() => true),
		})
	})
})

describe('the line printed for an unexpected failure', () => {
	const CASES: { name: string; error: unknown; line: string }[] = [
		{
			name: 'an Error holding a word of the value',
			error: new Error(MESSAGE_WORD),
			line: 'config: unexpected failure (Error)',
		},
		{
			name: 'a TypeError holding a word of the value',
			error: new TypeError(MESSAGE_WORD),
			line: 'config: unexpected failure (TypeError)',
		},
		{
			name: 'a thrown string holding a word of the value',
			error: MESSAGE_WORD,
			line: 'config: unexpected failure (unknown)',
		},
		{
			name: 'a thrown object whose name is not a string',
			error: { name: 3 },
			line: 'config: unexpected failure (unknown)',
		},
	]

	it.each(CASES)('$name → one line naming its kind, the word absent', ({ error, line }) => {
		expect(failureLineOf(error)).toBe(line)
	})
})

describe('the no-settings line pattern, on either path separator', () => {
	const CASES = [
		{
			name: 'posix paths',
			line: 'no settings (project /work/repo/.dialecterc, personal /home/me/dialecte/config.yml)',
			folders: ['/work/repo', '/home/me'],
		},
		{
			name: 'windows paths',
			line: 'no settings (project C:\\work\\repo\\.dialecterc, personal C:\\Users\\me\\dialecte\\config.yml)',
			folders: ['C:\\work\\repo', 'C:\\Users\\me'],
		},
	]

	it.each(CASES)('$name → both folders are captured', ({ line, folders }) => {
		const match = NO_SETTINGS_PATTERN.exec(line)

		expect(match && [match[1], match[2]]).toEqual(folders)
	})
})
