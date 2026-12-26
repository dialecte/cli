/** A setting a command refuses for its value is named by its key, never by the value. */
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

import { createScratchRepository, temporaryFolder } from '../../test/scratch-repository.ts'
import { CLI_SURFACE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { describe, expect, it } from 'vitest'

/** The cli's entry in the sources: Node runs it with its type stripping. */
const CLI_SOURCE = join(import.meta.dirname, '..', 'cli.ts')

describe(
	'a command refusing a setting for its value',
	{ timeout: CLI_SURFACE_CASE_TIMEOUT },
	() => {
		it.each([
			{
				name: 'V1: a profile that is none, rules → the key and the profiles',
				manifest: { name: 'x', dialecte: { profile: 'FAKE-VALUE' } },
				argv: ['rules'],
				expected: {
					status: 1,
					stdout: '',
					stderr: 'dialecte.profile: not a profile; profiles: contributor, consumer\n',
				},
			},
			{
				name: 'V2: a standard that is no string, schema → the skipped dialecte, the key',
				manifest: {
					name: 'x',
					dependencies: { '@dialecte/core': '1' },
					dialecte: { standard: { k: 'FAKE-VALUE' } },
				},
				argv: ['schema', 'X'],
				expected: {
					status: 1,
					stdout:
						'no installed dialecte holds "X" (skipped x: dialecte.standard must be a non-empty string)\n',
					stderr: '',
				},
			},
			{
				name: 'V3: a fast step with no name, gate --fast → the step by its position',
				manifest: { name: 'x', dialecte: { gate: { fast: [{ run: 'TOKEN=FAKE-VALUE x' }] } } },
				argv: ['gate', '--fast'],
				expected: {
					status: 2,
					stdout: 'gate: dialecte.gate.fast, step #0: no "name" (a non-empty string)\n',
					stderr: '',
				},
			},
		])('$name', ({ manifest, argv, expected }) => {
			const root = createScratchRepository({ 'package.json': `${JSON.stringify(manifest)}\n` })

			const run = spawnSync(process.execPath, [CLI_SOURCE, ...argv], {
				cwd: root,
				encoding: 'utf8',
				env: {
					...process.env,
					DIALECTE_CACHE_DIR: temporaryFolder('dialecte-refused-value-cache-'),
				},
			})

			expect({ status: run.status, stdout: run.stdout, stderr: run.stderr }).toEqual(expected)
		})
	},
)
