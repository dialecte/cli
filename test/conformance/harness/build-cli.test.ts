/** The built cli the conformance suite runs, and the spawner that takes it. */
import { existsSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { runCliProcess } from '../../forged-cli-run.ts'
import { temporaryFolder } from '../../scratch-repository.ts'
import { buildCli } from './build-cli.ts'

import { describe, expect, it } from 'vitest'

/**
 * The bounds of a case that builds the bundle (3 to 25 s of wall at a load of 22) and of one cli call in it (a few
 * seconds from the sources under load): guards against a hang, never a measure of speed.
 */
const BUILD_CASE_TIMEOUT = 180_000
const CLI_CALL_TIMEOUT = 60_000

/** Each file of the checkout's build with its size and time of writing; none when there is no build. */
function stateOfCheckoutDist(): string[] {
	const dist = join(import.meta.dirname, '..', '..', '..', 'dist')
	if (!existsSync(dist)) return []
	return readdirSync(dist, { recursive: true, encoding: 'utf8' })
		.sort()
		.map(function stateOf(path) {
			const { size, mtimeMs } = statSync(join(dist, path))
			return `${path} ${size} ${mtimeMs}`
		})
}

describe('buildCli', { timeout: BUILD_CASE_TIMEOUT }, () => {
	it('a bundle in a folder of the run, the shipped folders beside it, answers a command', async () => {
		const folder = temporaryFolder('dialecte-built-cli-')
		const elsewhere = temporaryFolder('dialecte-built-cli-cwd-')
		const before = stateOfCheckoutDist()

		await expect(buildCli({ folder })).resolves.toBe(join(folder, 'dist', 'cli.js'))

		expect(realpathSync(join(folder, 'dist', 'cli.js'))).toBe(
			join(realpathSync(folder), 'dist', 'cli.js'),
		)

		const answer = await runCliProcess({
			cli: join(folder, 'dist', 'cli.js'),
			argv: ['--help'],
			cwd: elsewhere,
			timeout: CLI_CALL_TIMEOUT,
		})
		expect(answer).toMatchObject({
			exitCode: 0,
			stdout: expect.stringContaining('dialecte - the Dialecte cli'),
			timedOut: false,
		})
		expect(
			['package.json', 'node_modules', 'templates', 'skills'].filter(function isMissing(entry) {
				return !existsSync(join(folder, entry))
			}),
		).toEqual([])
		expect(stateOfCheckoutDist()).toEqual(before)
	})
})

describe('runCliProcess', { timeout: BUILD_CASE_TIMEOUT }, () => {
	it('runs the cli at the path given, the built bin among them; the sources when none is', async () => {
		const folder = temporaryFolder('dialecte-built-cli-')
		// a script standing for a cli at a given path: it prints a line no cli of the sources does
		const marker = join(folder, 'marker-cli.mjs')
		writeFileSync(marker, "process.stdout.write('the cli at the given path ran\\n')\n")

		await expect(buildCli({ folder })).resolves.toBe(join(folder, 'dist', 'cli.js'))

		const call = { argv: ['--help'], cwd: folder, timeout: CLI_CALL_TIMEOUT }
		await expect(
			runCliProcess({ ...call, cli: join(folder, 'dist', 'cli.js') }),
		).resolves.toMatchObject({
			exitCode: 0,
			stdout: expect.stringContaining('dialecte - the Dialecte cli'),
		})
		await expect(runCliProcess({ ...call, cli: marker })).resolves.toMatchObject({
			exitCode: 0,
			stdout: 'the cli at the given path ran\n',
		})
		await expect(runCliProcess(call)).resolves.toMatchObject({
			exitCode: 0,
			stdout: expect.stringContaining('dialecte - the Dialecte cli'),
		})
	})
})
