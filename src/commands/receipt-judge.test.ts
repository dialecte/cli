/**
 * Every receipt names the build that judged it: the tdd entries, a gate record and the origin of a reused one, the
 * rules and quality records, and a started lot's identity.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { gitPathOf, readRecordFile } from '../../test/gate-records.ts'
import { createStartWorkspace, recordOf } from '../../test/lot-start-workspace.ts'
import { LOT_NAME, START_NOW } from '../../test/lot-start.constants.ts'
import {
	FAST_RECORD_FILE,
	SCRATCH_REPOSITORY_TIMEOUT,
} from '../../test/scratch-checks.constants.ts'
import {
	countingStep,
	createCounter,
	createGatePackage,
	runGateIn,
} from '../../test/scratch-checks.ts'
import {
	createScratchRepository,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { commonGitDirOf, treeOfWorkingFiles } from '../../test/scratch-tree.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { SCRATCH_GIT_CASE_TIMEOUT, STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readTreeRecords } from '../lib/gate-records/check-store.ts'
import { CHECK_STORE_FOLDER } from '../lib/gate-records/gate-records.constants.ts'
import { runningJudge } from '../lib/judge/running-judge.ts'
import { runLot } from './lot.ts'
import { runRules } from './rules.ts'
import { runTdd } from './tdd.ts'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Judge } from '../lib/judge/judge.types.ts'

vi.mock('../lib/judge/running-judge.ts', function mockedRunningJudge() {
	return { runningJudge: vi.fn() }
})

const JUDGE: Judge = { version: 1, commit: 'a'.repeat(40), dirty: false, from: 'source' }
const LATER_JUDGE: Judge = { version: 1, commit: 'b'.repeat(40), dirty: false, from: 'source' }

beforeEach(function judgedByFirstBuild() {
	vi.mocked(runningJudge).mockReturnValue(JUDGE)
})

/** A record or entry as a reader of its judge takes it. */
type Judged = { judge?: Judge; reused?: { judge?: Judge } }

function judgeOf(judged: object | undefined): Judge | undefined {
	return (judged as Judged | undefined)?.judge
}

function now(): Date {
	return START_NOW
}

describe('tdd entries', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('J1 tdd red then tdd green over a ledger holding an unstamped entry -> each new entry names the judge, the old one unchanged, version 3', async () => {
		const stub =
			"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
		const root = createVitestPackage({})
		writeFiles({
			root,
			files: {
				'src/add.ts': stub,
				'src/add.test.ts': [
					"import { add } from './add.ts'",
					"import { describe, expect, it } from 'vitest'",
					"describe('add', () => {",
					"\tit('one plus two', () => { expect(add(1, 2)).toBe(3) })",
					'})',
					'',
				].join('\n'),
			},
		})
		const unstamped = { kind: 'freeze', files: {}, at: '2026-01-01T00:00:00.000Z' }
		const ledger = join(root, '.git', 'dialecte-tdd.json')
		writeFileSync(ledger, JSON.stringify({ version: 3, entries: [unstamped] }))
		await runTdd({ cwd: root, argv: ['red'], now })
		writeFiles({
			root,
			files: {
				'src/add.ts':
					'export function add(left: number, right: number): number {\n\treturn left + right\n}\n',
			},
		})

		await runTdd({ cwd: root, argv: ['green'], now })

		const written = JSON.parse(readFileSync(ledger, 'utf8')) as {
			version: number
			entries: Array<Judged & { kind: string }>
		}
		const [old, ...added] = written.entries
		expect({
			version: written.version,
			old,
			kinds: [...new Set(added.map((entry) => entry.kind))],
			judges: added.map(judgeOf),
		}).toEqual({
			version: 3,
			old: unstamped,
			kinds: ['red', 'freeze', 'green'],
			judges: added.map(() => JUDGE),
		})
	})
})

/** A package whose `--fast` gate holds the one counting step. */
function gatedPackage(): string {
	return createGatePackage({
		fast: [countingStep({ counter: createCounter() })],
		files: { 'src/a.ts': 'export {}\n' },
	})
}

function fastRecordOf(root: string): Judged | undefined {
	return readRecordFile<Judged>({ root, name: FAST_RECORD_FILE })
}

/** A record with no judge: as a build before the first judge wrote it. */
function unjudged(record: object): object {
	return Object.fromEntries(Object.entries(record).filter(([key]) => key !== 'judge'))
}

/** Rewrites the fast record and every stored record of the repository as written with no judge. */
function writtenWithNoJudge(root: string): void {
	const worktree = gitPathOf({ root, name: FAST_RECORD_FILE })
	writeFileSync(worktree, JSON.stringify(unjudged(JSON.parse(readFileSync(worktree, 'utf8')))))
	const store = join(commonGitDirOf(root), CHECK_STORE_FOLDER)
	for (const file of readdirSync(store)) {
		const records = JSON.parse(readFileSync(join(store, file), 'utf8')) as object[]
		writeFileSync(join(store, file), JSON.stringify(records.map(unjudged)))
	}
}

describe('gate records', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('J3 a gate run -> its record names the judge, in the worktree and in the check store', async () => {
		const root = gatedPackage()

		await runGateIn({ cwd: root, argv: [] })

		const stored = readTreeRecords({ root, tree: treeOfWorkingFiles(root) })
		expect({ worktree: judgeOf(fastRecordOf(root)), stored: stored.map(judgeOf) }).toEqual({
			worktree: JUDGE,
			stored: [JUDGE],
		})
	})

	it("J4 a second run under another judge, answered by that record -> its own judge, and the first's as the reused one", async () => {
		const root = gatedPackage()
		await runGateIn({ cwd: root, argv: [] })
		vi.mocked(runningJudge).mockReturnValue(LATER_JUDGE)

		await runGateIn({ cwd: root, argv: [] })

		const second = fastRecordOf(root)
		expect({ judge: judgeOf(second), reused: second?.reused?.judge }).toEqual({
			judge: LATER_JUDGE,
			reused: JUDGE,
		})
	})

	it('J4 a second run answered by a record naming no judge -> its own judge, and a reused one naming none', async () => {
		const root = gatedPackage()
		await runGateIn({ cwd: root, argv: [] })
		writtenWithNoJudge(root)
		vi.mocked(runningJudge).mockReturnValue(LATER_JUDGE)

		await runGateIn({ cwd: root, argv: [] })

		const second = fastRecordOf(root)
		expect({ judge: judgeOf(second), reused: Object.keys(second?.reused ?? {}).sort() }).toEqual({
			judge: LATER_JUDGE,
			reused: ['at', 'head', 'seq'],
		})
	})
})

describe('rules and quality records', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	const ROWS = [
		{ name: 'J5 a rules run -> its record names the judge', record: 'dialecte-rules.json' },
		{ name: 'J5 a quality run -> its record names the judge', record: 'dialecte-quality.json' },
	]

	it.each(ROWS)('$name', ({ record }) => {
		const root = createScratchRepository({
			'package.json': `${JSON.stringify({ name: 'demo', dialecte: { profile: 'contributor' } })}\n`,
		})
		writeFiles({ root, files: { 'src/lib/one.ts': 'export function one() {\n\treturn 1\n}\n' } })

		runRules({
			cwd: root,
			argv: [],
			environment: { XDG_CONFIG_HOME: temporaryFolder('dialecte-config-') },
		})

		expect(judgeOf(readRecordFile<Judged>({ root, name: record }))).toEqual(JUDGE)
	})
})

describe('a started lot', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('J6 lot start -> identity.json names the judge', () => {
		const start = createStartWorkspace()

		runLot({ cwd: start.cwd, argv: ['start', start.workspace.briefPath], now: START_NOW })

		const identity = recordOf({ folder: join(start.store, LOT_NAME), name: 'identity.json' })
		expect(judgeOf(identity as object)).toEqual(JUDGE)
	})
})
