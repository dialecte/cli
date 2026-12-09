import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { createVitestPackage } from '../../../test/scratch-vitest-package.ts'
import {
	BASE_RED_SCENARIO_TIMEOUT,
	VITEST_CONFIG_FILE,
	VITEST_CONFIG_TEXT,
	VITEST_REVISED_TEST_TEXT,
} from '../../../test/tdd-runners-base-red-workspace.constants.ts'
import {
	ADD_FILE,
	ADD_SUBTRACTING_TEXT,
	ADD_TEST_FILE,
} from '../../../test/tdd-runners-node-workspace.constants.ts'
import { VITEST_START_BOUND_MS } from '../../../test/test-timing.constants.ts'
import { readPackageJson } from '../package-json.ts'
import { formatDuration } from '../progress/format-duration.ts'
import { BASE_RUN_TIMED_OUT } from './base-red.constants.ts'
import { baseRunBoundOf, runCaseOnBase, runCasesOnBase, selectBaseOverlay } from './base-red.ts'
import { BASE_RUN_CAP_MS, BASE_RUN_FLOOR_MS, BASE_RUN_MULTIPLE } from './tdd.constants.ts'
import { changedTestCodeOf } from './test-code-presence.ts'

import { describe, expect, it } from 'vitest'

import type { PackageJson } from '../package-json.types.ts'
import type { BaseOverlay } from './base-red.types.ts'
import type { SyncOutputs } from './tdd.types.ts'

describe('selectBaseOverlay', () => {
	const CASES: Record<
		string,
		{
			changed: string[]
			deleted: string[]
			packageJson?: PackageJson
			overlay: BaseOverlay
		}
	> = {
		'a changed test file → laid over the base at its current bytes': {
			changed: ['src/add.test.ts'],
			deleted: [],
			overlay: { write: ['src/add.test.ts'], remove: [] },
		},
		'a changed production file → left as the base has it': {
			changed: ['src/add.ts'],
			deleted: [],
			overlay: { write: [], remove: [] },
		},
		'a changed helper in a test folder → laid over': {
			changed: ['test/expected.ts'],
			deleted: [],
			overlay: { write: ['test/expected.ts'], remove: [] },
		},
		'a changed fixture and a changed snapshot → both laid over': {
			changed: ['src/fixtures/values.ts', 'src/__snapshots__/add.test.ts.snap'],
			deleted: [],
			overlay: {
				write: ['src/fixtures/values.ts', 'src/__snapshots__/add.test.ts.snap'],
				remove: [],
			},
		},
		'a changed conftest and a changed pytest file → both laid over': {
			changed: ['tests/conftest.py', 'tests/test_add.py'],
			deleted: [],
			overlay: { write: ['tests/conftest.py', 'tests/test_add.py'], remove: [] },
		},
		'production and test code changed together → only the test code laid over': {
			changed: ['src/add.ts', 'src/add.test.ts', 'README.md'],
			deleted: [],
			overlay: { write: ['src/add.test.ts'], remove: [] },
		},
		'a deleted test file → removed from the base copy': {
			changed: [],
			deleted: ['src/old.test.ts'],
			overlay: { write: [], remove: ['src/old.test.ts'] },
		},
		'a deleted helper and a deleted fixture → both removed from the base copy': {
			changed: [],
			deleted: ['test/expected.ts', 'src/fixtures/values.ts'],
			overlay: { write: [], remove: ['test/expected.ts', 'src/fixtures/values.ts'] },
		},
		'a new test file the lot adds → laid over, the base has none to replace': {
			changed: ['src/new.test.ts'],
			deleted: [],
			overlay: { write: ['src/new.test.ts'], remove: [] },
		},
		'a deleted production file → kept in the base copy, the base is its truth': {
			changed: [],
			deleted: ['src/old.ts'],
			overlay: { write: [], remove: [] },
		},
		'a helper under a folder the package declares production → left as the base has it': {
			changed: ['src/test/engine.ts', 'src/test/engine.test.ts'],
			deleted: [],
			packageJson: { dialecte: { tdd: { production: ['src/test'] } } },
			overlay: { write: ['src/test/engine.test.ts'], remove: [] },
		},
		'the lot file → never laid over': {
			changed: ['.dialecte/lot.json'],
			deleted: [],
			overlay: { write: [], remove: [] },
		},
	}

	for (const [title, testCase] of Object.entries(CASES))
		it(title, () => {
			expect(
				selectBaseOverlay({
					root: temporaryFolder('dialecte-base-overlay-'),
					packageJson: testCase.packageJson ?? {},
					changed: testCase.changed,
					deleted: testCase.deleted,
				}),
			).toEqual(testCase.overlay)
		})
})

describe('selectBaseOverlay: the production files the lot adds', () => {
	const NO_SYNC_OUTPUTS: SyncOutputs = { owned: [], tracked: new Set() }
	const CONSTANTS = 'src/limits.constants.ts'
	const TYPES = 'src/limits.types.ts'
	const BEHAVIOUR = 'src/limits.ts'
	const TEST = 'src/limits.test.ts'
	const TEST_CONSTANTS = 'test/limits.constants.ts'
	const CASES: Record<
		string,
		{
			changed: string[]
			added: string[]
			owned?: string[]
			write: string[]
			overlaid: string[] | undefined
		}
	> = {
		'an added constants file → laid over and named overlaid': {
			changed: [CONSTANTS],
			added: [CONSTANTS],
			write: [CONSTANTS],
			overlaid: [CONSTANTS],
		},
		'an added types file → laid over and named overlaid': {
			changed: [TYPES],
			added: [TYPES],
			write: [TYPES],
			overlaid: [TYPES],
		},
		'an added behaviour module → in neither list (its import stays a missing module)': {
			changed: [BEHAVIOUR],
			added: [BEHAVIOUR],
			write: [],
			overlaid: undefined,
		},
		'a modified constants file → in neither list (the base keeps its own bytes)': {
			changed: [CONSTANTS],
			added: [],
			write: [],
			overlaid: undefined,
		},
		'an added constants file in a test folder (test code) → laid over once, never named overlaid': {
			changed: [TEST_CONSTANTS],
			added: [TEST_CONSTANTS],
			write: [TEST_CONSTANTS],
			overlaid: undefined,
		},
		'an added constants file the skills sync owns → in neither list': {
			changed: [CONSTANTS],
			added: [CONSTANTS],
			owned: [CONSTANTS],
			write: [],
			overlaid: undefined,
		},
		'an added constants file and the test importing it → both laid over, only the constants file named overlaid':
			{
				changed: [TEST, CONSTANTS],
				added: [TEST, CONSTANTS],
				write: [TEST, CONSTANTS],
				overlaid: [CONSTANTS],
			},
	}

	for (const [title, testCase] of Object.entries(CASES))
		it(title, () => {
			const overlay = selectBaseOverlay({
				root: temporaryFolder('dialecte-base-overlay-'),
				packageJson: {},
				changed: testCase.changed,
				deleted: [],
				added: testCase.added,
				syncOutputs: { owned: testCase.owned ?? [], tracked: NO_SYNC_OUTPUTS.tracked },
			})

			expect({
				write: overlay.write,
				overlaid: overlay.overlaid,
				overlaidKeyPresent: 'overlaid' in overlay,
			}).toEqual({
				write: testCase.write,
				overlaid: testCase.overlaid,
				overlaidKeyPresent: testCase.overlaid !== undefined,
			})
		})
})

describe('runCaseOnBase', { timeout: BASE_RED_SCENARIO_TIMEOUT }, () => {
	it("a vitest base run of a package with a TypeScript vitest config → Vite's caches written in the throwaway, the lot's node_modules as it was", async () => {
		const root = createVitestPackage({
			files: {
				[VITEST_CONFIG_FILE]: VITEST_CONFIG_TEXT,
				[ADD_FILE]: ADD_SUBTRACTING_TEXT,
				[ADD_TEST_FILE]: VITEST_REVISED_TEST_TEXT,
			},
		})
		const before = readdirSync(join(root, 'node_modules')).sort()

		const verdict = await runCaseOnBase({
			root,
			base: 'HEAD',
			presence: changedTestCodeOf({ root, base: 'HEAD' }),
			packageJson: readPackageJson(root),
			testCase: {
				file: ADD_TEST_FILE,
				name: 'add > one',
				project: '',
				body: '',
				state: 'passed',
				caseHash: '',
				ofChange: true,
				ofBase: false,
			},
		})

		expect(verdict).toMatchObject({ kind: 'red' })
		expect(readdirSync(join(root, 'node_modules')).sort()).toEqual(before)
	})
})

describe('baseRunBoundOf', () => {
	const ROWS: Record<
		string,
		{
			params: Parameters<typeof baseRunBoundOf>[0]
			bound: number
		}
	> = {
		'the head time unknown → the floor': { params: {}, bound: BASE_RUN_FLOOR_MS },
		'a small head time → the floor': { params: { headRunMs: 1_000 }, bound: BASE_RUN_FLOOR_MS },
		'a large head time → the multiple of it': {
			params: { headRunMs: 60_000 },
			bound: BASE_RUN_MULTIPLE * 60_000,
		},
		'a very large head time → the cap': {
			params: { headRunMs: 10 * BASE_RUN_CAP_MS },
			bound: BASE_RUN_CAP_MS,
		},
		'internal parameters, the head time unknown → their floor': {
			params: { floorMs: 1_000, multiple: 2, capMs: 10_000 },
			bound: 1_000,
		},
		'internal parameters, a small head time → their floor': {
			params: { headRunMs: 100, floorMs: 1_000, multiple: 2, capMs: 10_000 },
			bound: 1_000,
		},
		'internal parameters, a large head time → their multiple of it': {
			params: { headRunMs: 3_000, floorMs: 1_000, multiple: 2, capMs: 10_000 },
			bound: 6_000,
		},
		'internal parameters, a very large head time → their cap': {
			params: { headRunMs: 9_000, floorMs: 1_000, multiple: 2, capMs: 10_000 },
			bound: 10_000,
		},
	}

	it.each(Object.entries(ROWS))('%s', (_row, { params, bound }) => {
		expect(baseRunBoundOf(params)).toBe(bound)
	})
})

/** The vitest config of the bound scenarios: workers are forked processes, so a case's `process.pid` is a worker's. */
const FORKS_CONFIG_TEXT = [
	"import { defineConfig } from 'vitest/config'",
	"export default defineConfig({ test: { pool: 'forks' } })",
	'',
].join('\n')

/**
 * `{pids}`: a case that records its pid and its parent's pid in this file, then runs a synchronous loop: far past the
 * bound, and capped at twice the bound so that a base run without a bound cannot leave a process spinning.
 */
const LOOPING_TEST_TEMPLATE = [
	"import { writeFileSync } from 'node:fs'",
	"import { describe, expect, it } from 'vitest'",
	"describe('loop', () => {",
	"\tit('never ends', () => {",
	"\t\twriteFileSync('{pids}', JSON.stringify({ pid: process.pid, ppid: process.ppid }))",
	'\t\tconst endsAt = Date.now() + {capMs}',
	'\t\twhile (Date.now() < endsAt) {}',
	'\t\texpect(1).toBe(1)',
	'\t})',
	'})',
	'',
].join('\n')

/** A case that ends after a short sleep, far inside the bound. */
const SLOW_TEST_TEXT = [
	"import { describe, expect, it } from 'vitest'",
	"describe('slow', () => {",
	"\tit('ends', async () => {",
	'\t\tawait new Promise((resolve) => setTimeout(resolve, 1_000))',
	'\t\texpect(1).toBe(1)',
	'\t})',
	'})',
	'',
].join('\n')

const BOUND_TEST_FILE = 'src/bound.test.ts'

/** The bound scenarios' bound: far above vitest's start, far below the scenario's timeout. */
const SCENARIO_BOUND_MS = VITEST_START_BOUND_MS

/** The only case of the bound scenarios' file. */
function boundCaseOf(name: string) {
	return {
		file: BOUND_TEST_FILE,
		name,
		project: '',
		body: '',
		state: 'passed' as const,
		caseHash: '',
		ofChange: true,
		ofBase: false,
	}
}

/** The only case's verdict of a base run of `text` with the internal bound `bound`. */
async function boundedVerdictOf(params: {
	text: string
	name: string
	bound: { floorMs?: number; multiple?: number; capMs?: number }
}) {
	const root = createVitestPackage({
		files: { [VITEST_CONFIG_FILE]: FORKS_CONFIG_TEXT, [BOUND_TEST_FILE]: params.text },
	})
	const verdicts = await runCasesOnBase({
		root,
		base: 'HEAD',
		presence: changedTestCodeOf({ root, base: 'HEAD' }),
		packageJson: readPackageJson(root),
		testCases: [boundCaseOf(params.name)],
		bound: params.bound,
	})
	return verdicts.get(`${BOUND_TEST_FILE}::${params.name}`)
}

/** Whether the process lives (signal 0 reaches it). */
function isAlive(pid: number): boolean {
	if (pid <= 0) return false
	try {
		process.kill(pid, 0)
		return true
	} catch {
		return false
	}
}

/** Waits until the process is gone (the system does not reap a killed process at once), at most 10 s. */
async function waitUntilGone(pid: number): Promise<void> {
	for (let attempt = 0; attempt < 100 && isAlive(pid); attempt += 1)
		await new Promise((resolve) => setTimeout(resolve, 100))
}

describe('runCasesOnBase: the bound', { timeout: BASE_RED_SCENARIO_TIMEOUT }, () => {
	it('a case that loops forever on the base → every case refused as timed out at the bound, and its worker and the vitest process above it gone', async () => {
		const pidFile = join(temporaryFolder('dialecte-bound-pids-'), 'pids.json')
		const bound = { floorMs: SCENARIO_BOUND_MS }
		const recorded: number[] = []

		try {
			const verdict = await boundedVerdictOf({
				text: LOOPING_TEST_TEMPLATE.replace('{pids}', pidFile).replace(
					'{capMs}',
					String(2 * SCENARIO_BOUND_MS),
				),
				name: 'loop > never ends',
				bound,
			})
			const pids = existsSync(pidFile)
				? (JSON.parse(readFileSync(pidFile, 'utf8')) as { pid: number; ppid: number })
				: { pid: 0, ppid: 0 }
			recorded.push(pids.pid)
			await waitUntilGone(pids.pid)
			await waitUntilGone(pids.ppid)

			expect({
				verdict,
				pidFileWritten: existsSync(pidFile),
				workerAlive: isAlive(pids.pid),
				parentIsNotTheTestRunner: pids.ppid !== process.pid,
				parentAlive: pids.ppid !== process.pid && isAlive(pids.ppid),
			}).toEqual({
				verdict: {
					kind: 'refused',
					timedOut: true,
					reason: BASE_RUN_TIMED_OUT.replace('{bound}', formatDuration(SCENARIO_BOUND_MS)),
				},
				pidFileWritten: true,
				workerAlive: false,
				parentIsNotTheTestRunner: true,
				parentAlive: false,
			})
		} finally {
			// a loop that survived: stop only the process this test recorded
			for (const pid of recorded) if (pid > 0 && isAlive(pid)) process.kill(pid, 'SIGKILL')
		}
	})

	it('a slow case that ends inside the bound → still judged: no timed out refusal', async () => {
		const verdict = await boundedVerdictOf({
			text: SLOW_TEST_TEXT,
			name: 'slow > ends',
			bound: { floorMs: 2 * SCENARIO_BOUND_MS },
		})

		expect(verdict).toMatchObject({ kind: 'passes' })
		expect(verdict).not.toHaveProperty('timedOut')
	})

	it('a case that loops forever on the base, killed at the bound → no temporary entry left in the caller TMPDIR', async () => {
		const pidFile = join(temporaryFolder('dialecte-bound-pids-'), 'pids.json')
		const root = createVitestPackage({
			files: {
				[VITEST_CONFIG_FILE]: FORKS_CONFIG_TEXT,
				[BOUND_TEST_FILE]: LOOPING_TEST_TEMPLATE.replace('{pids}', pidFile).replace(
					'{capMs}',
					String(2 * SCENARIO_BOUND_MS),
				),
			},
		})
		const callerTmp = temporaryFolder('dialecte-bound-caller-tmp-')
		const name = 'loop > never ends'
		const sentinel = 'caller-entry.txt'
		writeFileSync(join(callerTmp, sentinel), 'the caller keeps its own entries')
		const systemTmp = process.env.TMPDIR
		let timedOut = false
		let leftovers: string[] = []
		const recorded: number[] = []

		process.env.TMPDIR = callerTmp
		try {
			const verdicts = await runCasesOnBase({
				root,
				base: 'HEAD',
				presence: changedTestCodeOf({ root, base: 'HEAD' }),
				packageJson: readPackageJson(root),
				testCases: [boundCaseOf(name)],
				bound: { floorMs: SCENARIO_BOUND_MS },
			})
			const verdict = verdicts.get(`${BOUND_TEST_FILE}::${name}`)
			timedOut = verdict?.kind === 'refused' && verdict.timedOut === true
			const pids = existsSync(pidFile)
				? (JSON.parse(readFileSync(pidFile, 'utf8')) as { pid: number; ppid: number })
				: { pid: 0, ppid: 0 }
			recorded.push(pids.pid)
			await waitUntilGone(pids.pid)
			await waitUntilGone(pids.ppid)
			leftovers = readdirSync(callerTmp)
		} finally {
			if (systemTmp === undefined) delete process.env.TMPDIR
			else process.env.TMPDIR = systemTmp
			for (const pid of recorded) if (pid > 0 && isAlive(pid)) process.kill(pid, 'SIGKILL')
		}

		expect({ timedOut, leftovers }).toEqual({
			timedOut: true,
			leftovers: [sentinel],
		})
	})
})
