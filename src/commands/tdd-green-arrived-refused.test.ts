/**
 * The arrived test files an untargeted `tdd green` refuses without the lot's own helpers over the base, and when it
 * cannot know or judge them: a file that cannot load, a case the lot's test support change breaks, an identity with
 * no cut, a case the base cannot judge (an input it lacks, a timeout), a run that fails as a whole. A lot with no test
 * file of its own, whose whole green runs its hook parts, judges them too.
 */
import { MOVED_BASE_NOW } from '../../test/moved-base-lot.constants.ts'
import {
	arrivedViewOf,
	createMovedBaseLot,
	createProductionOnlyLot,
	landOnMain,
	mergeMain,
	recordCut,
} from '../../test/moved-base-lot.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { testFileOf } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { MovedBaseLot } from '../../test/moved-base-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const ARRIVED_BREAKS =
	"arrived with the base and fails against this lot's change (it passes on the base)"

const ARRIVED_NO_CUT =
	"the lot's identity records no cut, so the test files that arrived with the base are not known"

const ARRIVED_ROUTE =
	"route: the lot's change breaks a test that arrived with the base, and that test is now the lot's to change: in a test-writer station edit each case to the lot's behaviour (a file that cannot run: its imports), record lot revised <file>::<case> \"<reason>\" for each (a file: lot revised <file>), run tdd red (each is recorded revised: a case the base holds owes no red), then tdd green"

const ARRIVED_RUN_FAILED = 'the test files that arrived with the base could not be run'

const ARRIVED_SUMMARY =
	'; arrived with the base since {from}: {files} file(s), {passed} passed, {refused} refused, {baseFails} failing on the base too'

const ARRIVED_UNJUDGED = 'arrived with the base and fails here; the base cannot judge it'

const ARRIVED_UNJUDGED_ROUTE =
	'route: the arrived run or its base judge did not finish (the reason on each line): a timeout or a busy machine, run tdd green again; a base copy that cannot be made, an input the base copy lacks (a git-ignored file), or a cut the identity does not record, report the line: the lot cannot fix it'

const ARRIVED_UNLISTED = "arrived with the base and cannot run against this lot's change"

/**
 * A test file that kills the runner's main process (its worker's parent): the arrived run fails as a whole. Only from
 * a worker process of its own: in a thread the parent would be the process running these tests.
 */
const KILLS_THE_RUNNER = [
	"import { isMainThread } from 'node:worker_threads'",
	"import { it } from 'vitest'",
	"if (isMainThread) process.kill(process.ppid, 'SIGKILL')",
	"it('never reported', () => {})",
	'',
].join('\n')

const HANGS = [
	"import { describe, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('hangs', () => new Promise(() => {}), 50)",
	'})',
	'',
].join('\n')

type Row = {
	title: string
	arrived: Record<string, string>
	/** What is done last, once every verb the lot needs ran, before the green under test. */
	prepare: (lot: MovedBaseLot['lot']) => void
	lines: string[]
}

function keepIdentity(): void {}

function forgetCut(lot: MovedBaseLot['lot']): void {
	recordCut({ lot, commit: null })
}

/** A killed runner leaves its own temporary folder behind: the green's goes into one the test removes. */
function isolateTemporaryFolder(): void {
	vi.stubEnv('TMPDIR', temporaryFolder('dlt-kill-'))
}

const ROWS: Row[] = [
	{
		title: 'A4 a file that imports a module the lot deleted, refused',
		arrived: {
			'src/uses-old.test.ts': testFileOf({
				name: 'OLD',
				from: './old.ts',
				calls: { old: "expect(OLD).toBe('old')" },
			}),
		},
		prepare: keepIdentity,
		lines: [`refused  src/uses-old.test.ts  ${ARRIVED_UNLISTED}`, ARRIVED_ROUTE],
	},
	{
		title: 'A6 a case reading a helper the lot changed, judged on the plain base',
		arrived: {
			'src/words-main.test.ts': testFileOf({
				name: 'WORDS',
				from: '../test/words.ts',
				calls: { words: "expect(WORDS).toEqual(['one'])" },
			}),
		},
		prepare: keepIdentity,
		lines: [`refused  src/words-main.test.ts::add > words  ${ARRIVED_BREAKS}`, ARRIVED_ROUTE],
	},
	{
		title: 'A7 an identity that records no cut, refused',
		arrived: {
			'src/sum.test.ts': testFileOf({
				name: 'existsSync',
				from: 'node:fs',
				calls: { here: "expect(existsSync('package.json')).toBe(true)" },
			}),
		},
		prepare: forgetCut,
		lines: [`refused  ${ARRIVED_NO_CUT}`, ARRIVED_UNJUDGED_ROUTE],
	},
	{
		title: 'A10 a case reading a file that neither tree holds, the base cannot judge it',
		arrived: {
			'src/reads-main.test.ts': testFileOf({
				name: 'readFileSync',
				from: 'node:fs',
				calls: { reads: "expect(readFileSync('nowhere.txt', 'utf8')).toBe('x')" },
			}),
		},
		prepare: keepIdentity,
		lines: [
			`refused  src/reads-main.test.ts::add > reads  ${ARRIVED_UNJUDGED}`,
			ARRIVED_UNJUDGED_ROUTE,
		],
	},
	{
		title: 'A11 an arrived run that fails as a whole',
		arrived: { 'src/kills-main.test.ts': KILLS_THE_RUNNER },
		prepare: isolateTemporaryFolder,
		lines: [`refused  arrived test files  ${ARRIVED_RUN_FAILED}`, ARRIVED_UNJUDGED_ROUTE],
	},
	{
		title: 'A12 a case that times out on both trees, the base cannot judge it',
		arrived: { 'src/hangs-main.test.ts': HANGS },
		prepare: keepIdentity,
		lines: [
			`refused  src/hangs-main.test.ts::add > hangs  ${ARRIVED_UNJUDGED}`,
			ARRIVED_UNJUDGED_ROUTE,
		],
	},
]

describe(
	'tdd green over arrived test files it refuses',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each(ROWS)('$title', async (row) => {
			const { root, lot } = await createMovedBaseLot()
			landOnMain({ root, files: row.arrived })
			mergeMain({ root })
			row.prepare(lot)

			const answered = await runTdd({ cwd: root, argv: ['green'], now: () => MOVED_BASE_NOW })

			const view = arrivedViewOf({
				output: answered.output,
				files: Object.keys(row.arrived),
				prefixes: row.lines,
			})
			expect({ exitCode: answered.exitCode, lines: view.lines }).toEqual({
				exitCode: 1,
				lines: row.lines,
			})
		})
	},
)

const PRODUCTION_ONLY_ROWS: Array<{
	title: string
	arrived: Record<string, string>
	exitCode: number
	lines: string[]
	/** The summary's arrived suffix, `from` the lot's short cut. */
	suffix: (from: string) => unknown
}> = [
	{
		title: 'A13 no test file of the lot, a case that pins the value the lot changed, refused',
		arrived: {
			'src/status-main.test.ts': testFileOf({
				name: 'status',
				from: './status.ts',
				calls: { one: "expect(status()).toBe('one')" },
			}),
		},
		exitCode: 1,
		lines: [`refused  src/status-main.test.ts::add > one  ${ARRIVED_BREAKS}`, ARRIVED_ROUTE],
		suffix: () => expect.any(String),
	},
	{
		title: 'A14 no test file of the lot, an arrived case that passes, counted with no line',
		arrived: {
			'src/here.test.ts': testFileOf({
				name: 'existsSync',
				from: 'node:fs',
				calls: { here: "expect(existsSync('package.json')).toBe(true)" },
			}),
		},
		exitCode: 0,
		lines: [],
		suffix: (from) =>
			fillMessage({
				template: ARRIVED_SUMMARY,
				values: { from, files: '1', passed: '1', refused: '0', baseFails: '0' },
			}),
	},
]

describe(
	'tdd green of a lot with no test file of its own, over the arrived test files',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each(PRODUCTION_ONLY_ROWS)('$title', async (row) => {
			const { root, cut } = createProductionOnlyLot()
			landOnMain({ root, files: row.arrived })
			mergeMain({ root })

			const answered = await runTdd({ cwd: root, argv: ['green'], now: () => MOVED_BASE_NOW })

			const view = arrivedViewOf({
				output: answered.output,
				files: Object.keys(row.arrived),
				prefixes: row.lines,
			})
			expect({ exitCode: answered.exitCode, ...view }).toEqual({
				exitCode: row.exitCode,
				lines: row.lines,
				suffix: row.suffix(cut.slice(0, 12)),
			})
		})
	},
)
