/** A command stopped by a settings file or a reference pattern that does not parse prints no piece of its text. */
import { spawnSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { join } from 'node:path'

import {
	createScratchRepository,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { CLI_SURFACE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { describe, expect, it } from 'vitest'

/** The cli's entry in the sources: Node runs it with its type stripping. */
const CLI_SOURCE = join(import.meta.dirname, '..', 'cli.ts')

/** A manifest that is not JSON, its value a fake one. */
const BROKEN = '{ "name": "x", "Setting": FAKE-VALUE }\n'

const CONTRIBUTOR = {
	name: 'x',
	dialecte: { profile: 'contributor', referencePatterns: ['(FAKE-VALUE'] },
}

describe(
	'a command stopped by a file that does not parse',
	{ timeout: CLI_SURFACE_CASE_TIMEOUT },
	() => {
		it.each<{
			name: string
			committed: Record<string, string>
			added: Record<string, string>
			argv: string[]
			expected: { status: number; stdout: string; stderr: string }
		}>([
			{
				name: 'P1: package.json not JSON, skills check → JSON syntax error',
				committed: { 'package.json': BROKEN },
				added: {},
				argv: ['skills', 'check'],
				expected: { status: 1, stdout: '', stderr: 'JSON syntax error\n' },
			},
			{
				name: 'P2: package.json not JSON, members → JSON syntax error',
				committed: { 'package.json': BROKEN },
				added: {},
				argv: ['members', 'A'],
				expected: { status: 1, stdout: '', stderr: 'JSON syntax error\n' },
			},
			{
				name: 'P3: dialecte.json not JSON, gate --fast → the refusal names the kind only',
				committed: { 'dialecte.json': '{ "gate": FAKE-VALUE }\n' },
				added: {},
				argv: ['gate', '--fast'],
				expected: {
					status: 2,
					stdout: 'gate: dialecte.json: not valid JSON (JSON syntax error)\n',
					stderr: '',
				},
			},
			{
				name: 'P4: a reference pattern that does not compile, rules → the setting and the entry',
				committed: { 'package.json': `${JSON.stringify(CONTRIBUTOR)}\n` },
				added: { 'new.ts': 'export const one = 1\n' },
				argv: ['rules'],
				expected: {
					status: 1,
					stdout: '',
					stderr: 'dialecte.referencePatterns, entry #0 is not a valid regular expression\n',
				},
			},
			{
				name: 'P7: package.json not JSON, contrib → the refusal names the file and no text of it',
				committed: { 'package.json': BROKEN },
				added: {},
				argv: ['contrib'],
				expected: {
					status: 2,
					stdout:
						'contrib: <root>/package.json cannot be read: it is not JSON; fix it, then run the command again\n',
					stderr: '',
				},
			},
			{
				name: 'P8: package.json not JSON, mutants run → the refusal names the file and no text of it',
				committed: { 'package.json': BROKEN },
				added: {},
				argv: ['mutants', 'run'],
				expected: {
					status: 1,
					stdout: '',
					stderr:
						'mutants run: <root>/package.json cannot be read: it is not JSON; fix it, then run the command again\n',
				},
			},
		])('$name', ({ committed, added, argv, expected }) => {
			const root = createScratchRepository(committed)
			writeFiles({ root, files: added })

			const run = spawnSync(process.execPath, [CLI_SOURCE, ...argv], {
				cwd: root,
				encoding: 'utf8',
				env: { ...process.env, DIALECTE_CACHE_DIR: temporaryFolder('dialecte-error-text-cache-') },
			})

			function inPlace(text: string): string {
				return text.replaceAll(realpathSync(root), '<root>')
			}
			expect({
				status: run.status,
				stdout: inPlace(run.stdout),
				stderr: inPlace(run.stderr),
			}).toEqual(expected)
		})
	},
)
