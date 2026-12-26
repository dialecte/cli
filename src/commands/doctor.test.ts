import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { findPackageFolder } from '../lib/find-package-folder.ts'
import { readCliVersion } from '../lib/read-cli-version.ts'
import { run, runDoctor } from './doctor.ts'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../lib/find-package-folder.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../lib/find-package-folder.ts')>()
	return { findPackageFolder: vi.fn(actual.findPackageFolder) }
})
vi.mock('../lib/read-cli-version.ts', () => ({ readCliVersion: vi.fn(() => '0.2.0') }))

let parent: string
let app: string

function write(path: string, content: string): void {
	mkdirSync(dirname(join(app, path)), { recursive: true })
	writeFileSync(join(app, path), content)
}

function brief(): ReturnType<typeof runDoctor> {
	return runDoctor({
		argv: ['--brief'],
		cwd: app,
		dialecteRoot: undefined,
		cliVersion: '0.2.0',
	})
}

beforeEach(() => {
	// its own parent folder: the checkouts scan of the parent never meets another test's folders
	parent = mkdtempSync(join(tmpdir(), 'dialecte-cli-doctor-brief-'))
	app = join(parent, 'app')
	mkdirSync(app)
})

afterEach(() => {
	vi.restoreAllMocks()
	process.exitCode = undefined
	rmSync(parent, { recursive: true, force: true })
})

describe('runDoctor --brief', () => {
	it('everything in sync -> prints nothing, exit 0', () => {
		write('package.json', JSON.stringify({ name: 'app', dependencies: {} }))

		expect(brief()).toEqual({ output: '', exitCode: 0 })
	})

	it('a problem -> one line with its fix, still exit 0', () => {
		write('package.json', JSON.stringify({ dependencies: { '@dialecte/core': '0.7.0' } }))

		const result = brief()

		expect(result.exitCode).toBe(0)
		expect(result.output.trimEnd().split('\n')).toEqual([
			'⚠️  @dialecte/core  not installed - fix: npm install',
		])
	})

	it('no package.json -> prints nothing, exit 0 (a session start never fails)', () => {
		expect(brief()).toEqual({ output: '', exitCode: 0 })
	})

	it('a package.json that is not JSON -> prints nothing, exit 0', () => {
		write('package.json', '{ nope')

		expect(brief()).toEqual({ output: '', exitCode: 0 })
	})

	it('run(["--brief"]) with a cli version that cannot be read -> nothing printed, exit code 0', async () => {
		write('package.json', JSON.stringify({ name: 'app', dependencies: {} }))
		vi.mocked(readCliVersion).mockImplementation(() => {
			throw new Error('no package.json for the cli')
		})
		vi.spyOn(process, 'cwd').mockReturnValue(app)
		const printed = vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
		process.exitCode = undefined

		await run(['--brief'])

		expect(printed.mock.calls.filter(([chunk]) => chunk !== '')).toEqual([])
		expect(process.exitCode ?? 0).toBe(0)
	})

	it('run(["--brief"]) with a running package folder that cannot be found -> nothing printed, exit code 0', async () => {
		write('package.json', JSON.stringify({ name: 'app', dependencies: {} }))
		vi.mocked(readCliVersion).mockImplementation(() => '0.2.0')
		vi.mocked(findPackageFolder).mockImplementationOnce(() => {
			throw new Error('no package.json above the cli')
		})
		vi.spyOn(process, 'cwd').mockReturnValue(app)
		const printed = vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
		process.exitCode = undefined

		await expect(run(['--brief'])).resolves.toBeUndefined()

		expect(printed.mock.calls.filter(([chunk]) => chunk !== '')).toEqual([])
		expect(process.exitCode ?? 0).toBe(0)
	})

	// Relies on the repo's `skills/` holding only skills a consumer sync installs besides
	// `dialecte-contributing` (audience contributor): a new user-audience skill there needs this manifest updated.
	it('run with no dependency shipping the skill and a copy synced from the running cli -> skills in sync', async () => {
		write('package.json', JSON.stringify({ name: 'app', dependencies: {} }))
		const version = JSON.parse(
			readFileSync(join(import.meta.dirname, '../../package.json'), 'utf8'),
		).version
		write(
			'.claude/skills/.dialecte-skills.json',
			JSON.stringify({
				installed: ['dialecte-lot'],
				versions: { 'dialecte-lot': { package: '@dialecte/cli', version, kind: 'running' } },
			}),
		)
		write('.claude/skills/dialecte-lot/SKILL.md', '---\n')
		vi.mocked(readCliVersion).mockImplementation(() => version)
		vi.spyOn(process, 'cwd').mockReturnValue(app)
		const printed = vi.spyOn(process.stdout, 'write').mockImplementation(() => true)

		await run(['--json'])

		const lines = JSON.parse(printed.mock.calls.map(([chunk]) => String(chunk)).join('')).lines
		expect(lines.filter((line: { subject: string }) => line.subject === 'skills')).toEqual([
			{ status: 'ok', subject: 'skills', detail: '.claude/skills in sync with node_modules' },
		])
	})

	it('without --brief the same problem still exits 1 and prints the ok lines too', () => {
		write('package.json', JSON.stringify({ dependencies: { '@dialecte/core': '0.7.0' } }))

		const result = runDoctor({
			argv: [],
			cwd: app,
			dialecteRoot: undefined,
			cliVersion: '0.2.0',
		})

		expect(result.exitCode).toBe(1)
		expect(result.output).toContain('✅ dialecte')
	})
})

describe('runDoctor profile', () => {
	function doctor(): ReturnType<typeof runDoctor> {
		return runDoctor({ argv: [], cwd: app, dialecteRoot: undefined, cliVersion: '0.2.0' })
	}

	it('a consumer without a field → profile consumer (default)', () => {
		write('package.json', JSON.stringify({ name: 'app', dependencies: {} }))

		expect(doctor().output).toContain('✅ profile  consumer (default)\n')
	})

	it('a consumer with allowReferences → the warning allowReferences is the consumer default: remove it', () => {
		write(
			'package.json',
			JSON.stringify({
				name: 'app',
				dependencies: {},
				dialecte: { allowReferences: ['ticket number'] },
			}),
		)

		const result = doctor()

		expect(result.output).toContain('allowReferences is the consumer default: remove it')
		expect(result.exitCode).toBe(1)
	})

	it('a contributor → profile contributor', () => {
		write(
			'package.json',
			JSON.stringify({ name: 'app', dependencies: {}, dialecte: { profile: 'contributor' } }),
		)

		expect(doctor().output).toContain('profile  contributor\n')
	})

	it('a contributor whose dialecte.gate.full holds docs → the warning to move it to dialecte.contrib.steps', () => {
		write(
			'package.json',
			JSON.stringify({
				name: 'app',
				dependencies: {},
				dialecte: {
					profile: 'contributor',
					gate: { full: [{ name: 'docs', run: 'npm run doc:build' }] },
				},
			}),
		)

		const result = doctor()

		expect(result.output).toContain('dialecte.contrib.steps')
		expect(result.exitCode).toBe(1)
	})

	it('a contributor whose skills manifest is not contributing → the warning with dialecte skills sync', () => {
		write(
			'package.json',
			JSON.stringify({ name: 'app', dependencies: {}, dialecte: { profile: 'contributor' } }),
		)
		write('.claude/skills/.dialecte-skills.json', JSON.stringify({ installed: ['dialecte'] }))

		const result = doctor()

		expect(result.output).toContain('dialecte skills sync')
		expect(result.exitCode).toBe(1)
	})

	it('an invalid profile → an error line naming the key, not a crash', () => {
		write(
			'package.json',
			JSON.stringify({ name: 'app', dependencies: {}, dialecte: { profile: 'Contributer' } }),
		)

		const result = doctor()

		expect(result.output).toMatch(
			/^❌ profile .*dialecte\.profile: not a profile; profiles: contributor, consumer$/m,
		)
		expect(result.exitCode).not.toBe(0)
	})

	it('an invalid profile with --brief → the ❌ line naming the key printed, exit 0', () => {
		write(
			'package.json',
			JSON.stringify({ name: 'app', dependencies: {}, dialecte: { profile: 'Contributer' } }),
		)

		const result = brief()

		expect(result.output).toMatch(
			/^❌ profile .*dialecte\.profile: not a profile; profiles: contributor, consumer$/m,
		)
		expect(result.exitCode).toBe(0)
	})

	it('a contributor whose dialecte.gate.full holds type-bench → the warning to move it to dialecte.contrib.steps', () => {
		write(
			'package.json',
			JSON.stringify({
				name: 'app',
				dependencies: {},
				dialecte: {
					profile: 'contributor',
					gate: { full: [{ name: 'type-bench', run: 'npm run type-bench:check' }] },
				},
			}),
		)

		const result = doctor()

		expect(result.output).toContain('dialecte.contrib.steps')
		expect(result.exitCode).toBe(1)
	})

	it('a plain contributor → no dialecte.contrib.steps warning', () => {
		write(
			'package.json',
			JSON.stringify({ name: 'app', dependencies: {}, dialecte: { profile: 'contributor' } }),
		)

		const result = doctor()

		expect(result.output).toContain('profile  contributor\n')
		expect(result.output).not.toContain('dialecte.contrib.steps')
	})
})
