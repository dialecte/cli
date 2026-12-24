import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import { lotCommand } from '../../test/lot-command.ts'
import { initializeRepository, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import {
	REVISED_IN_STATION_AT,
	TEST_WRITER_START,
} from '../../test/tdd-store-lot-package.constants.ts'
import {
	acceptOnEvidence,
	createLotVitestPackage,
	reviseInStation,
	startTestWriter,
} from '../../test/tdd-store-lot-package.ts'
import {
	LOT_TDD_SCENARIO_TIMEOUT,
	VITEST_START_BOUND_MS,
} from '../../test/test-timing.constants.ts'
import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { shellWord } from '../lib/shell-quote.ts'
import { ACCEPT_OUTSIDE_LOT_WORKTREE } from './lot.constants.ts'
import { runLot } from './lot.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

const CASE_A = 'src/a.test.ts::a > one'
const CASE_B = 'src/a.test.ts::a > two'

/** A package folder (its package.json marks the root). */
function packageRoot(): string {
	return initializeRepository({
		root: temporaryFolder('dialecte-lot-'),
		files: { 'package.json': '{}\n' },
	})
}

function lotFile(root: string): string {
	return join(root, '.dialecte', 'lot.json')
}

/** The text `lot` writes: tab-indented JSON, a final newline. */
function lotText(value: unknown): string {
	return `${JSON.stringify(value, null, '\t')}\n`
}

/** The lot store's files `lot accept` and `lot revised` append their lines to. */
const ACCEPTS_FILE = 'accepts.jsonl'
const REVISIONS_FILE = 'revisions.jsonl'

/** When the refused verbs run and the red they rest on was taken: after the test-writer station started. */
const VERB_AT = new Date('2026-10-01T10:00:00.000Z')

/** The production of the lot base and a test file whose one case, `CASE_A`, passes on it: a base verdict at its red. */
const A_SOURCE = 'export function a(): number {\n\treturn 1\n}\n'
const A_TEST = [
	"import { a } from './a.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('a', () => {",
	"\tit('one', () => { expect(a()).toBe(1) })",
	'})',
	'',
].join('\n')

/** The one line the sync `runLot` answers for `verb`, a verb only the async `runLotCommand` runs. */
function notRunByRunLot(verb: string): string {
	return `lot ${verb}: it reads the cases in process; run it through runLotCommand, the async entry of dialecte lot`
}

/** The bytes of the lot file and of the lot store's accept and revision lines, each by its name; null when absent. */
function writtenIn(params: { root: string; lotFolder: string }): Record<string, string | null> {
	return Object.fromEntries(
		[
			{ name: 'lot.json', path: lotFile(params.root) },
			{ name: ACCEPTS_FILE, path: join(params.lotFolder, ACCEPTS_FILE) },
			{ name: REVISIONS_FILE, path: join(params.lotFolder, REVISIONS_FILE) },
		].map(({ name, path }) => [name, existsSync(path) ? readFileSync(path, 'utf8') : null]),
	)
}

/** The test file written in the lot worktree and `tdd red` run: `CASE_A` ran green, refused with the base verdict. */
async function holdBaseVerdict(params: { root: string }): Promise<void> {
	writeFiles({ root: params.root, files: { 'src/a.test.ts': A_TEST } })
	await runTdd({ cwd: params.root, argv: ['red'], now: () => VERB_AT })
}

/** `CASE_A` accepted on its base verdict: the lot file and the store hold its entry. */
async function acceptOnBaseVerdict(params: { root: string }): Promise<void> {
	await holdBaseVerdict(params)
	await acceptOnEvidence({ root: params.root, testCase: CASE_A, reason: 'a reason', now: VERB_AT })
}

/** The test file declared revised in the lot's running test-writer station: the lot file and the store hold it. */
async function reviseTestFile(params: { root: string; lot: StationLot }): Promise<void> {
	await reviseInStation({
		root: params.root,
		lot: params.lot,
		entries: [{ case: 'src/a.test.ts', reason: 'a reason' }],
	})
}

describe('dialecte lot', { timeout: 60_000 }, () => {
	// the lot worktrees stub XDG_STATE_HOME and git's config into the test's folder; restored after each case
	afterEach(function restoreEnvironment() {
		vi.unstubAllEnvs()
	})

	it('exempt <reason> → .dialecte/lot.json holds the exemption, as tab-indented JSON with a final newline', () => {
		const root = packageRoot()

		expect(runLot({ cwd: root, argv: ['exempt', 'a rename'] }).exitCode).toBe(0)

		expect(readFileSync(lotFile(root), 'utf8')).toBe(lotText({ tdd: 'exempt: a rename' }))
	})

	// an accept needs engine evidence, a revision a running test-writer station of a lot; a bare package holds neither
	// (the writing of entries through a lot is pinned below)
	for (const { verb, line } of [
		{
			verb: 'accept',
			line: fillMessage({
				template: ACCEPT_OUTSIDE_LOT_WORKTREE,
				values: { case: shellWord(CASE_A) },
			}),
		},
		{ verb: 'revised', line: "lot revised changes a lot's tests: run it in a lot worktree" },
	])
		it(`${verb} of a case in a package outside any lot → refused (exit 2) with the line ${line}, the lot file untouched`, async () => {
			const root = packageRoot()
			writeFiles({ root, files: { '.dialecte/lot.json': lotText({ tdd: 'exempt: a rename' }) } })

			const result = await lotCommand({ cwd: root, argv: [verb, CASE_A, 'a reason'] })

			expect({
				exitCode: result.exitCode,
				lines: result.output.split('\n').filter((text) => text === line),
				file: readFileSync(lotFile(root), 'utf8'),
			}).toEqual({ exitCode: 2, lines: [line], file: lotText({ tdd: 'exempt: a rename' }) })
		})

	// accept and revised read the cases in process: only the async entry runs them; the sync runLot answers with a usage
	// exit naming that entry, so a caller that reaches it by mistake learns where to go and nothing is written. Each row
	// is built where the verb, run, would write: a lot worktree holding what it needs (a base verdict, a running
	// test-writer station, the entry to drop)
	for (const { title, argv, arrange } of [
		{ title: 'accept of a case', argv: ['accept', CASE_A, 'a reason'], arrange: holdBaseVerdict },
		{
			title: 'accept --remove of an entry the file holds',
			argv: ['accept', '--remove', CASE_A],
			arrange: acceptOnBaseVerdict,
		},
		{
			title: 'revised of a file',
			argv: ['revised', 'src/a.test.ts', 'a reason'],
			arrange: startTestWriter,
		},
		{
			title: 'revised --remove of an entry the file holds',
			argv: ['revised', '--remove', 'src/a.test.ts'],
			arrange: reviseTestFile,
		},
	])
		it(
			`runLot with ${title} → not run: usage exit 2 naming runLotCommand, the lot file untouched`,
			async () => {
				const { root, lot } = createLotVitestPackage({ files: { 'src/a.ts': A_SOURCE } })
				await arrange({ root, lot })
				const before = writtenIn({ root, lotFolder: lot.lotFolder })

				const result = runLot({ cwd: root, argv, now: VERB_AT })

				expect({ result, written: writtenIn({ root, lotFolder: lot.lotFolder }) }).toEqual({
					result: { exitCode: 2, output: notRunByRunLot(argv[0]) },
					written: before,
				})
			},
			LOT_TDD_SCENARIO_TIMEOUT,
		)

	it('run from a subfolder → the file is written at the package root (the nearest package.json above), not in the subfolder', () => {
		const root = packageRoot()
		const deep = join(root, 'src', 'deep')
		mkdirSync(deep, { recursive: true })

		expect(runLot({ cwd: deep, argv: ['gone', 'src/a.test.ts', 'a reason'] }).exitCode).toBe(0)

		expect(readFileSync(lotFile(root), 'utf8')).toBe(
			lotText({ gone: [{ file: 'src/a.test.ts', reason: 'a reason' }] }),
		)
		expect(existsSync(join(deep, '.dialecte'))).toBe(false)
	})

	it('no package.json above the folder → refused, nothing written', () => {
		const root = temporaryFolder('dialecte-lot-')

		expect(runLot({ cwd: root, argv: ['exempt', 'a rename'] })).toEqual({
			exitCode: 1,
			output: expect.stringMatching(/^lot: no package\.json (at or )?above /),
		})
		expect(existsSync(lotFile(root))).toBe(false)
	})

	it('accept without a reason → usage, exit 2, nothing written', async () => {
		const root = packageRoot()
		const result = await lotCommand({ cwd: root, argv: ['accept', CASE_A] })

		expect(result).toEqual({
			exitCode: 2,
			output: expect.stringMatching(/^lot: /),
		})
		expect(existsSync(lotFile(root))).toBe(false)
	})

	it('an existing lot file that is not JSON → refused naming it, the file untouched', () => {
		const root = packageRoot()
		writeFiles({ root, files: { '.dialecte/lot.json': '{ not json' } })

		expect(runLot({ cwd: root, argv: ['exempt', 'a rename'] })).toEqual({
			exitCode: 1,
			output: expect.stringContaining('.dialecte/lot.json'),
		})
		expect(readFileSync(lotFile(root), 'utf8')).toBe('{ not json')
	})

	for (const content of ['null', '[]', '"text"'])
		it(`a lot file holding ${content} → refused with a plain message naming it, the file untouched`, async () => {
			const root = packageRoot()
			writeFiles({ root, files: { '.dialecte/lot.json': content } })
			const result = await lotCommand({ cwd: root, argv: ['accept', CASE_A, 'a reason'] })

			expect(result).toEqual({
				exitCode: 1,
				output: expect.stringMatching(/^lot: .*\.dialecte\/lot\.json.* (an )?object/),
			})
			expect(readFileSync(lotFile(root), 'utf8')).toBe(content)
		})

	it('accept with a case not shaped <file>::<name> → refused at write, nothing written', async () => {
		const root = packageRoot()
		const result = await lotCommand({ cwd: root, argv: ['accept', 'src/a.test.ts', 'a reason'] })

		expect(result).toEqual({
			exitCode: 2,
			output: expect.stringMatching(/^lot: .*<file>::<name>/),
		})
		expect(existsSync(lotFile(root))).toBe(false)
	})

	it('revised with a file, then with a glob, outside any lot → refused, run it in a lot worktree; accept with the same glob, revised with an empty argument and gone naming a case → refused, nothing written', async () => {
		const root = packageRoot()
		const NO_LOT = "lot revised changes a lot's tests: run it in a lot worktree"

		const revisedFile = await lotCommand({
			cwd: root,
			argv: ['revised', 'src/a.test.ts', 'a reason'],
		})
		const revisedGlob = await lotCommand({
			cwd: root,
			argv: ['revised', 'scripts/**/*.test.ts', 'another reason'],
		})
		const acceptedGlob = await lotCommand({
			cwd: root,
			argv: ['accept', 'scripts/**/*.test.ts', 'a reason'],
		})
		const revisedEmpty = await lotCommand({ cwd: root, argv: ['revised', '', 'a reason'] })
		const goneCase = runLot({ cwd: root, argv: ['gone', 'src/a.test.ts::a > one', 'a reason'] })

		expect({
			revisedFile,
			revisedGlob,
			acceptedGlob: acceptedGlob.exitCode,
			revisedEmpty: revisedEmpty.exitCode,
			goneCase: goneCase.exitCode,
		}).toEqual({
			revisedFile: { exitCode: 2, output: expect.stringContaining(NO_LOT) },
			revisedGlob: { exitCode: 2, output: expect.stringContaining(NO_LOT) },
			acceptedGlob: 2,
			revisedEmpty: 2,
			goneCase: 2,
		})
		expect(existsSync(lotFile(root))).toBe(false)
	})

	it('gone <file> and gone <glob> → "gone" entries { file, reason }; the same file again → its reason replaced; the other keys stay', () => {
		const root = packageRoot()
		writeFiles({ root, files: { '.dialecte/lot.json': lotText({ tdd: 'exempt: a rename' }) } })

		expect(runLot({ cwd: root, argv: ['gone', 'src/a.test.ts', 'a reason'] }).exitCode).toBe(0)
		expect(
			runLot({ cwd: root, argv: ['gone', 'scripts/**/*.test.ts', 'another reason'] }).exitCode,
		).toBe(0)
		expect(runLot({ cwd: root, argv: ['gone', 'src/a.test.ts', 'a better reason'] }).exitCode).toBe(
			0,
		)

		expect(readFileSync(lotFile(root), 'utf8')).toBe(
			lotText({
				tdd: 'exempt: a rename',
				gone: [
					{ file: 'src/a.test.ts', reason: 'a better reason' },
					{ file: 'scripts/**/*.test.ts', reason: 'another reason' },
				],
			}),
		)
	})

	it('gone without a reason → usage naming the gone verb, exit 2, nothing written', () => {
		const root = packageRoot()

		expect(runLot({ cwd: root, argv: ['gone', 'src/a.test.ts'] })).toEqual({
			exitCode: 2,
			output: expect.stringMatching(/^lot: .* gone /),
		})
		expect(existsSync(lotFile(root))).toBe(false)
	})

	it('an unknown verb → usage, exit 2', () => {
		const root = packageRoot()

		expect(runLot({ cwd: root, argv: ['bless', 'x'] })).toEqual({
			exitCode: 2,
			output: renderLotUsage(),
		})
	})
})

describe('dialecte lot accept and revised in a lot: each entry merged into the lot file', () => {
	afterEach(function restoreEnvironment() {
		vi.unstubAllEnvs()
	})

	/** The lot file's entry the merge must leave alone. */
	const GONE = { gone: [{ file: 'src/old.test.ts', reason: 'the table call was rewritten' }] }

	/** The declarations in their order: two cases, then the first again with a better reason. */
	const DECLARED = [
		{ testCase: CASE_A, reason: 'a reason' },
		{ testCase: CASE_B, reason: 'another reason' },
		{ testCase: CASE_A, reason: 'a better reason' },
	]

	/** The change's test file holding both declared cases, `CASE_A` and `CASE_B`, each passing on `A_SOURCE`. */
	const TWO_CASES_TEST = A_TEST.replace(
		"\tit('one', () => { expect(a()).toBe(1) })",
		"\tit('one', () => { expect(a()).toBe(1) })\n\tit('two', () => { expect(a() + a()).toBe(2) })",
	)

	// four vitest starts at most: a case listing per revised, and the lot's making
	it(
		'revised twice in the test-writer station with two cases the change holds → both entries; the same case again → its reason replaced, no duplicate; the other keys stay',
		async () => {
			const { root, lot } = createLotVitestPackage({
				files: {
					'src/a.ts': A_SOURCE,
					// the gone entry's file: on the lot base, removed in the change
					'src/old.test.ts': "import { it } from 'vitest'\nit('old', () => {})\n",
				},
			})
			rmSync(join(root, 'src/old.test.ts'))
			writeFiles({
				root,
				files: { 'src/a.test.ts': TWO_CASES_TEST, '.dialecte/lot.json': lotText(GONE) },
			})

			const started = runLot({
				cwd: root,
				argv: ['station', lot.name, 'start', 'test-writer', '--step', '1'],
				now: TEST_WRITER_START,
			})
			const exitCodes = [started.exitCode]
			for (const entry of DECLARED) {
				const revised = await lotCommand({
					cwd: root,
					argv: ['revised', entry.testCase, entry.reason],
					now: REVISED_IN_STATION_AT,
				})
				exitCodes.push(revised.exitCode)
			}

			expect({ exitCodes, file: readFileSync(lotFile(root), 'utf8') }).toEqual({
				exitCodes: [0, 0, 0, 0],
				file: lotText({
					...GONE,
					revised: [
						{ case: CASE_A, reason: 'a better reason' },
						{ case: CASE_B, reason: 'another reason' },
					],
				}),
			})
		},
		4 * VITEST_START_BOUND_MS,
	)

	// six vitest starts at most: the red (a run, then the lot base's run for its two ran-green cases), three accepts (a
	// case listing each), and the lot's making
	it(
		"accept twice on the lot base's verdict with two cases → both entries, each reason prefixed; the same case again → its reason replaced, no duplicate; the other keys stay",
		async () => {
			const prefix = 'existing behaviour (passes on the lot base): '
			const { root } = createLotVitestPackage({
				files: {
					'src/a.ts': 'export function a(): number {\n\treturn 1\n}\n',
					// the gone entry's file: on the lot base, removed in the change
					'src/old.test.ts': "import { it } from 'vitest'\nit('old', () => {})\n",
				},
			})
			rmSync(join(root, 'src/old.test.ts'))
			writeFiles({
				root,
				files: {
					'src/a.test.ts': [
						"import { a } from './a.ts'",
						"import { describe, expect, it } from 'vitest'",
						"describe('a', () => {",
						"\tit('one', () => { expect(a()).toBe(1) })",
						"\tit('two', () => { expect(a() + a()).toBe(2) })",
						'})',
						'',
					].join('\n'),
					'.dialecte/lot.json': lotText(GONE),
				},
			})
			const now = new Date('2026-10-01T10:00:00.000Z')
			await runTdd({ cwd: root, argv: ['red'], now: () => now })

			const exitCodes: number[] = []
			for (const entry of DECLARED) {
				const accepted = await lotCommand({
					cwd: root,
					argv: ['accept', entry.testCase, entry.reason],
					now,
				})
				exitCodes.push(accepted.exitCode)
			}

			expect({ exitCodes, file: readFileSync(lotFile(root), 'utf8') }).toEqual({
				exitCodes: [0, 0, 0],
				file: lotText({
					...GONE,
					accept: [
						{ case: CASE_A, reason: `${prefix}a better reason` },
						{ case: CASE_B, reason: `${prefix}another reason` },
					],
				}),
			})
		},
		6 * VITEST_START_BOUND_MS,
	)
})
