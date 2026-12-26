/** `run` and `fixture` stopped by a package.json that does not parse print no piece of its text. */
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

import { createScratchRepository, temporaryFolder } from '../../test/scratch-repository.ts'
import { CLI_SURFACE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { describe, expect, it } from 'vitest'

/** The cli's entry in the sources: Node runs it with its type stripping. */
const CLI_SOURCE = join(import.meta.dirname, '..', 'cli.ts')

/** A manifest that is not JSON, its value a fake one. */
const BROKEN = '{ "name": "x", "Setting": FAKE-VALUE }\n'

describe(
	'a command that loads packages, over a broken manifest',
	{ timeout: CLI_SURFACE_CASE_TIMEOUT },
	() => {
		it.each([
			{
				name: 'P5: package.json not JSON, run → exit 2, JSON syntax error',
				argv: ['run', 'x.ts'],
			},
			{
				name: 'P6: package.json not JSON, fixture → exit 2, JSON syntax error',
				argv: ['fixture', 'x'],
			},
		])('$name', ({ argv }) => {
			const root = createScratchRepository({ 'package.json': BROKEN })

			const run = spawnSync(process.execPath, [CLI_SOURCE, ...argv], {
				cwd: root,
				encoding: 'utf8',
				env: { ...process.env, DIALECTE_CACHE_DIR: temporaryFolder('dialecte-error-text-cache-') },
			})

			expect({ status: run.status, stdout: run.stdout, stderr: run.stderr }).toEqual({
				status: 2,
				stdout: '',
				stderr: 'JSON syntax error\n',
			})
		})
	},
)
