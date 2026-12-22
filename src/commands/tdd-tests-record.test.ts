/**
 * The tdd part of a lot's `tests.json` (33CI CI2a): `tdd green` in the lot's worktree writes the cases of the change
 * with their status, as `tdd status` reads them after the run, and the tree they were read on; `tdd red` writes none. The package is a scratch one that
 * tests with the cli's own vitest (the receipts need a real run).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeRecordOf } from '../../test/gate-record-fixtures.ts'
import { git } from '../../test/scratch-repository.ts'
import { commonGitDirOf } from '../../test/scratch-tree.ts'
import { ADD_CODE, ADD_FILE, ADD_TEST_FILE, TDD_NOW } from '../../test/step-events-tdd.constants.ts'
import { createTddLot } from '../../test/step-events-tdd.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import {
	GATE_SEQUENCE_DAMAGED,
	GATE_SEQUENCE_FILE,
} from '../lib/gate-records/gate-sequence.constants.ts'
import { computeStateHash } from '../lib/gate-records/state-hash.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { TESTS_RECORD_SCHEMA } from '../lib/tdd/tests-record.constants.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** `dialecte tdd <argv>` in `cwd` at the cases' time. */
function tdd(params: { cwd: string; argv: string[] }) {
	return runTdd({ cwd: params.cwd, argv: params.argv, now: () => TDD_NOW })
}

/** The lot folder's `tests.json` read as JSON; undefined without the file. */
function testsRecordOf(lotFolder: string): unknown {
	const file = join(lotFolder, STORE_FILES.tests)
	return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined
}

describe('tdd - tests.json', { timeout: HELPER_SCENARIO_TIMEOUT }, () => {
	it('tdd red, the code, tdd green -> the tdd part: the case green, its count, the time and tree of the run', async () => {
		const lot = createTddLot()
		await tdd({ cwd: lot.worktree, argv: ['red'] })
		writeFileSync(join(lot.worktree, ADD_FILE), ADD_CODE)

		await tdd({ cwd: lot.worktree, argv: ['green'] })

		expect(testsRecordOf(lot.lotFolder)).toEqual({
			schema: TESTS_RECORD_SCHEMA,
			tdd: {
				at: TDD_NOW.toISOString(),
				head: git({ root: lot.worktree, args: ['rev-parse', 'HEAD'] }).trim(),
				stateHash: computeStateHash(lot.worktree),
				cases: [{ file: ADD_TEST_FILE, name: 'add > one plus two → three', status: 'green' }],
				counts: { green: 1 },
			},
		})
	})

	it('tdd red alone -> no tests.json', async () => {
		const lot = createTddLot()

		await tdd({ cwd: lot.worktree, argv: ['red'] })

		expect(testsRecordOf(lot.lotFolder)).toBeUndefined()
	})

	it('a tests.json that cannot be written -> the green stands: exit 0, then the ! line', async () => {
		const lot = createTddLot()
		await tdd({ cwd: lot.worktree, argv: ['red'] })
		writeFileSync(join(lot.worktree, ADD_FILE), ADD_CODE)
		mkdirSync(join(lot.lotFolder, STORE_FILES.tests, 'blocked'), { recursive: true })

		const result = await tdd({ cwd: lot.worktree, argv: ['green'] })

		expect({
			exitCode: result.exitCode,
			last: result.output.trimEnd().split('\n').at(-1),
		}).toEqual({
			exitCode: 0,
			last: expect.stringMatching(/^! tests\.json not written: /),
		})
	})

	it('a tests.json that cannot be written, tdd green --json -> exit 0, the ! line as its warning field', async () => {
		const lot = createTddLot()
		await tdd({ cwd: lot.worktree, argv: ['red'] })
		writeFileSync(join(lot.worktree, ADD_FILE), ADD_CODE)
		mkdirSync(join(lot.lotFolder, STORE_FILES.tests, 'blocked'), { recursive: true })

		const result = await tdd({ cwd: lot.worktree, argv: ['green', '--json'] })

		expect({
			exitCode: result.exitCode,
			warning: (JSON.parse(result.output) as { warning?: unknown }).warning,
		}).toEqual({
			exitCode: 0,
			warning: expect.stringMatching(/^! tests\.json not written: /),
		})
	})

	it('T-2: a tests.json that does not read and a numbered gate record in the worktree, tdd green -> the seeded gate part numbered as that record', async () => {
		const lot = createTddLot()
		await tdd({ cwd: lot.worktree, argv: ['red'] })
		writeFileSync(join(lot.worktree, ADD_FILE), ADD_CODE)
		const record = writeRecordOf({ root: lot.worktree, record: { mode: 'fast' } })
		writeFileSync(join(lot.lotFolder, STORE_FILES.tests), 'not json')

		await tdd({ cwd: lot.worktree, argv: ['green'] })

		const written = testsRecordOf(lot.lotFolder) as { gate?: { seq?: unknown } } | undefined
		expect({ seq: written?.gate?.seq }).toEqual({ seq: record.seq })
	})

	it('T-1: the repository counter damaged, tdd green -> the green stands: exit 0, then the ! line naming the counter, tests.json as before', async () => {
		const lot = createTddLot()
		await tdd({ cwd: lot.worktree, argv: ['red'] })
		writeFileSync(join(lot.worktree, ADD_FILE), ADD_CODE)
		const counter = join(commonGitDirOf(lot.worktree), GATE_SEQUENCE_FILE)
		writeFileSync(counter, 'abc')
		const before = testsRecordOf(lot.lotFolder)

		const result = await tdd({ cwd: lot.worktree, argv: ['green'] })

		const why = fillMessage({
			template: GATE_SEQUENCE_DAMAGED,
			values: { file: counter, highest: '0' },
		})
		expect({
			exitCode: result.exitCode,
			last: result.output.trimEnd().split('\n').at(-1),
			record: testsRecordOf(lot.lotFolder),
		}).toEqual({
			exitCode: 0,
			last: `! ${STORE_FILES.tests} not written: ${why}`,
			record: before,
		})
	})
})
