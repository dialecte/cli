/** The real cli, started through a link in an npx cache, against a project that installs its own. */
import { spawnSync } from 'node:child_process'
import { mkdirSync, realpathSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { initializeRepository, temporaryFolder } from '../test/scratch-repository.ts'
import { CLI_SURFACE_CASE_TIMEOUT } from '../test/test-timing.constants.ts'

import { describe, expect, it } from 'vitest'

const CLI_SOURCE = fileURLToPath(new URL('./cli.ts', import.meta.url))

/** Runs the cli source by a link in `_npx/x/node_modules/.bin`, in a repository that depends on the cli. */
function runFromCache(argv: string[]) {
	const base = realpathSync(temporaryFolder('dialecte-cli-cache-'))
	const root = join(base, 'repo')
	initializeRepository({
		root,
		files: { 'package.json': JSON.stringify({ dependencies: { '@dialecte/cli': '1' } }) },
	})
	const link = join(base, '_npx/x/node_modules/.bin/dialecte')
	mkdirSync(join(link, '..'), { recursive: true })
	symlinkSync(CLI_SOURCE, link)
	const result = spawnSync(process.execPath, [link, ...argv], { cwd: root, encoding: 'utf8' })
	const command = argv[0]
	const line = `${command}: this cli was started from ${link} (${realpathSync(CLI_SOURCE)}), in the npx cache, and ${root} installs its own: run npm install in ${root}, then npx --no-install dialecte ${command} …; nothing done\n`
	return { ran: { status: result.status, stdout: result.stdout, stderr: result.stderr }, line }
}

describe('a cli started from the npx cache', { timeout: CLI_SURFACE_CASE_TIMEOUT }, () => {
	it('doctor → exit 2, standard output empty, the line on standard error', () => {
		const { ran, line } = runFromCache(['doctor'])

		expect(ran).toEqual({ status: 2, stdout: '', stderr: line })
	})

	it('doctor --brief → exit 0, the line alone on standard output, standard error empty', () => {
		const { ran, line } = runFromCache(['doctor', '--brief'])

		expect(ran).toEqual({ status: 0, stdout: line, stderr: '' })
	})

	it('lot --brief → exit 2, standard output empty, the line on standard error names lot', () => {
		const { ran, line } = runFromCache(['lot', '--brief'])

		expect(ran).toEqual({ status: 2, stdout: '', stderr: line })
	})

	it('an unknown command → answered as unknown, not the refusal', () => {
		const { ran } = runFromCache(['nope'])

		expect({ ...ran, stdout: ran.stdout.startsWith('dialecte - the Dialecte cli') }).toEqual({
			status: 1,
			stdout: true,
			stderr: 'dialecte: unknown command "nope"\n\n',
		})
	})

	it('doctor --help → the help of doctor, not the refusal', () => {
		const { ran } = runFromCache(['doctor', '--help'])

		expect({ ...ran, stdout: ran.stdout.includes('--brief - the session-start form') }).toEqual({
			status: 0,
			stdout: true,
			stderr: '',
		})
	})
})
