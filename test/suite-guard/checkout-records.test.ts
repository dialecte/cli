/**
 * The guard of the checkout's records: what a reading of the two git folders names, and what a run's teardown prints.
 * Each call under test is made inside an assertion, so a fault of its own is the case's failure.
 */
import { realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { format } from 'node:util'

import { REPORT_ENVIRONMENT_VARIABLE } from '../../src/lib/tdd/tdd.constants.ts'
import config from '../../vitest.config.ts'
import { createScratchRepository, git, temporaryFolder, writeFiles } from '../scratch-repository.ts'
import { guardCheckoutRecords } from './checkout-records-guard.setup.ts'
import { changedRecords, recordFingerprints } from './checkout-records.ts'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** A repository by its real path (git answers real paths), and its git folder. */
function repository(): { root: string; gitFolder: string } {
	const root = realpathSync.native(createScratchRepository())
	return { root, gitFolder: join(root, '.git') }
}

/** Expects `changed` to be the records of `root` that `act` makes, rewrites or removes. */
function expectChangedBy(params: { root: string; act: () => void; changed: string[] }): void {
	const reading = { root: params.root, environment: process.env }
	const before: Record<string, string> = {}
	expect(Object.assign(before, recordFingerprints(reading))).toBeTypeOf('object')
	params.act()
	expect(changedRecords({ before, after: recordFingerprints(reading) })).toEqual(params.changed)
}

/** Writes `content` at `path` with a modification time later than any the case made before. */
function rewrite(params: { path: string; content: string }): void {
	writeFileSync(params.path, params.content)
	const later = new Date(Date.now() + 60_000)
	utimesSync(params.path, later, later)
}

describe('the records of a checkout, between two readings', () => {
	it('a dialecte-* entry appears → named', () => {
		const { root, gitFolder } = repository()
		const made = join(gitFolder, 'dialecte-made.json')

		expectChangedBy({
			root,
			act: function makeRecord() {
				writeFileSync(made, '{}\n')
			},
			changed: [made],
		})
	})

	it('one is rewritten with the same bytes → named', () => {
		const { root, gitFolder } = repository()
		const record = join(gitFolder, 'dialecte-kept.json')
		writeFileSync(record, '{}\n')

		expectChangedBy({
			root,
			act: function rewriteRecord() {
				rewrite({ path: record, content: '{}\n' })
			},
			changed: [record],
		})
	})

	it('one is rewritten with other bytes, its old modification time restored → named', () => {
		const { root, gitFolder } = repository()
		const record = join(gitFolder, 'dialecte-resized.json')
		const written = new Date('2020-01-01T00:00:00Z')
		writeFileSync(record, '{}\n')
		utimesSync(record, written, written)

		expectChangedBy({
			root,
			act: function resizeRecord() {
				writeFileSync(record, '{"more":true}\n')
				utimesSync(record, written, written)
			},
			changed: [record],
		})
	})

	it('one goes → named', () => {
		const { root, gitFolder } = repository()
		const record = join(gitFolder, 'dialecte-gone.json')
		writeFileSync(record, '{}\n')

		expectChangedBy({
			root,
			act: function removeRecord() {
				rmSync(record)
			},
			changed: [record],
		})
	})

	it('a file inside a dialecte-* folder changes, at any depth → that file named', () => {
		const { root, gitFolder } = repository()
		writeFiles({ root: gitFolder, files: { 'dialecte-folder/deep/record.json': '{}\n' } })
		const record = join(gitFolder, 'dialecte-folder', 'deep', 'record.json')

		expectChangedBy({
			root,
			act: function rewriteNested() {
				rewrite({ path: record, content: '{"more":true}\n' })
			},
			changed: [record],
		})
	})

	it('git’s own entries change, and an entry of another name appears → nothing named, the record still read', () => {
		const { root, gitFolder } = repository()
		const record = join(gitFolder, 'dialecte-kept.json')
		writeFileSync(record, '{}\n')

		expectChangedBy({
			root,
			act: function changeGitEntries() {
				writeFiles({ root, files: { 'one.txt': 'one\n' } })
				git({ root, args: ['add', 'one.txt'] })
				writeFileSync(join(gitFolder, 'ORIG_HEAD'), 'ref\n')
				writeFileSync(join(gitFolder, 'other.json'), '{}\n')
			},
			changed: [],
		})

		expect(Object.keys(recordFingerprints({ root, environment: process.env }))).toEqual([record])
	})

	it('a linked worktree, another repository in GIT_DIR → its own git folder and the common one are read', () => {
		const main = repository()
		const linked = join(realpathSync.native(temporaryFolder('dialecte-linked-')), 'linked')
		git({ root: main.root, args: ['worktree', 'add', '--quiet', linked] })
		const own = git({ root: linked, args: ['rev-parse', '--absolute-git-dir'] }).trim()
		const inOwn = join(own, 'dialecte-own.json')
		const inCommon = join(main.gitFolder, 'dialecte-common.json')
		writeFileSync(inOwn, '{}\n')
		writeFileSync(inCommon, '{}\n')
		const environment = { ...process.env, GIT_DIR: join(repository().root, '.git') }

		expect(Object.keys(recordFingerprints({ root: linked, environment })).sort()).toEqual(
			[inCommon, inOwn].map((path) => join(path)).sort(),
		)
		// the variables are cleared on a copy: the caller's environment keeps them
		expect(environment.GIT_DIR).toBeDefined()
	})
})

/** Every line printed during a case, by the console or straight to the process's streams. */
const printed: string[] = []

function keepConsoleLine(...values: unknown[]): void {
	printed.push(format(...values))
}

function keepStreamText(text: unknown): boolean {
	printed.push(String(text).replace(/\n$/, ''))
	return true
}

/**
 * The case's own environment for the guard: `CI` as given, and no tdd report file, which this run's own environment
 * names when the case runs under tdd.
 */
function guardEnvironment(params: { ci?: string; report?: string }): NodeJS.ProcessEnv {
	return { ...process.env, CI: params.ci, [REPORT_ENVIRONMENT_VARIABLE]: params.report }
}

describe('the guard of a run', () => {
	let exitCodeBefore: typeof process.exitCode

	beforeEach(function capture() {
		printed.length = 0
		exitCodeBefore = process.exitCode
		process.exitCode = undefined
		vi.spyOn(console, 'log').mockImplementation(keepConsoleLine)
		vi.spyOn(console, 'warn').mockImplementation(keepConsoleLine)
		vi.spyOn(console, 'error').mockImplementation(keepConsoleLine)
		vi.spyOn(process.stdout, 'write').mockImplementation(keepStreamText)
		vi.spyOn(process.stderr, 'write').mockImplementation(keepStreamText)
	})

	afterEach(function restore() {
		vi.restoreAllMocks()
		process.exitCode = exitCodeBefore
	})

	for (const [name, given] of Object.entries({
		'CI unset': {},
		'CI empty': { ci: '' },
		'CI set, in a tdd run (its report file named)': { ci: '1', report: 'report.json' },
	}))
		it(`${name} → nothing read, nothing printed, no fault`, () => {
			// not a repository: a reading would fail, and say so
			const root = temporaryFolder('dialecte-no-repository-')

			expect(
				guardCheckoutRecords({ root, environment: guardEnvironment(given) })?.(),
			).toBeUndefined()

			expect({ printed, exitCode: process.exitCode }).toEqual({
				printed: [],
				exitCode: undefined,
			})
		})

	for (const [name, given] of Object.entries({
		'CI set, nothing changed': { ci: '1' },
		'CI set, the tdd report variable empty': { ci: '1', report: '' },
	}))
		it(`${name} → the compared line, exit code untouched`, () => {
			const { root } = repository()

			expect(
				guardCheckoutRecords({ root, environment: guardEnvironment(given) })?.(),
			).toBeUndefined()

			expect({ printed, exitCode: process.exitCode }).toEqual({
				printed: ['checkout records: compared, none changed'],
				exitCode: undefined,
			})
		})

	it('CI set, two records written → both named on one line, exit code 1, nothing thrown', () => {
		const { root, gitFolder } = repository()
		const first = join(gitFolder, 'dialecte-a.json')
		const second = join(gitFolder, 'dialecte-b.json')
		let teardown: (() => void) | undefined
		expect(
			(teardown = guardCheckoutRecords({ root, environment: guardEnvironment({ ci: 'true' }) })),
		).toBeTypeOf('function')
		writeFileSync(second, '{}\n')
		writeFileSync(first, '{}\n')

		expect(() => teardown?.()).not.toThrow()

		expect({ printed, exitCode: process.exitCode }).toEqual({
			printed: [`checkout records: changed ${first}, ${second}`],
			exitCode: 1,
		})
	})

	it('CI set, the reading fails at teardown → printed, exit code 1, nothing thrown', () => {
		const { root, gitFolder } = repository()
		let teardown: (() => void) | undefined
		expect(
			(teardown = guardCheckoutRecords({ root, environment: guardEnvironment({ ci: '1' }) })),
		).toBeTypeOf('function')
		rmSync(gitFolder, { recursive: true, force: true })
		writeFileSync(gitFolder, 'not a git folder\n')

		expect(() => teardown?.()).not.toThrow()

		expect({ printed, exitCode: process.exitCode }).toEqual({
			printed: [expect.stringMatching(/^checkout records: not compared: [\s\S]+/)],
			exitCode: 1,
		})
	})

	it('CI set, the reading fails at setup → printed, exit code 1, nothing thrown then or at teardown', () => {
		const root = temporaryFolder('dialecte-no-repository-')

		// a throw of the guard or of its teardown fails this assertion's own argument
		expect(
			guardCheckoutRecords({ root, environment: guardEnvironment({ ci: '1' }) })?.(),
		).toBeUndefined()

		expect({ printed, exitCode: process.exitCode }).toEqual({
			printed: [
				expect.stringMatching(/^checkout records: not compared: [\s\S]*not a git repository/),
			],
			exitCode: 1,
		})
	})

	it('the suite’s config → the guard is the second global setup, after the temporary folder’s', () => {
		expect(config.test?.globalSetup).toEqual([
			'./test/suite-guard/temp-folder-guard.setup.ts',
			'./test/suite-guard/checkout-records-guard.setup.ts',
		])
	})
})
