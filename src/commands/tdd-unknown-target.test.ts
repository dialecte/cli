/**
 * The cases a `tdd` target names, by their whole ids: a `$name` row past vitest's default cut is named whole and runs
 * alone; an id that names no case, or only cases the run skipped, refuses the run with nothing recorded; a name with no
 * suffix speaks for every project, and a name ending in a literal bracketed word is read as a whole name and as a name
 * in the project it spells.
 */
import {
	caseLinesOf,
	duplicatePackage,
	readDuplicateLedger,
	receiptLinesOf,
} from '../../test/rule-gaps-duplicate-ids.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import {
	ADD_FILE,
	ADD_ONE_TEST_TEXT,
	ADD_STUB_TEXT,
	ADD_TEST_FILE,
} from '../../test/tdd-runners-node-workspace.constants.ts'
import { createNodePackage } from '../../test/tdd-runners-node-workspace.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { shellWord } from '../lib/shell-quote.ts'
import {
	CASE_ID_FILE_NOT_RUN,
	CASE_ID_NEAREST,
	CASE_ID_SKIPPED,
	CASE_ID_UNKNOWN,
	CASE_ID_UNKNOWN_UNLISTED,
	CASE_ID_UNLISTED_FILE,
} from '../lib/tdd/case-id.constants.ts'
import { SKIPPED_AT_THIS_RUN, ZERO_CASE_REASONS } from '../lib/tdd/tdd.constants.ts'
import {
	BRACKET_FILE,
	BRACKET_NAME,
	BRACKET_TEXT,
	CUT_ROW_CUT_TITLE,
	ERROR_MARK,
	CUT_ROW_FILE,
	CUT_ROW_TEXT,
	CUT_ROW_TITLE,
	LONG_ROW_FILE,
	LONG_ROW_TEXT,
	LONG_ROW_TITLE,
	MOVED_SKIP_ADD,
	MOVED_SKIP_ADD_CHANGED,
	MOVED_SKIP_FILE,
	MOVED_SKIP_FROM,
	MOVED_SKIP_NAME,
	MOVED_SKIP_TEXT,
	MOVED_SKIP_VARIABLE,
	NOW,
	PROJECT_READING_FILE,
	PROJECT_READING_NAME,
	PROJECT_READING_TARGET,
	PROJECT_READING_TEXT,
	QUOTED_CURLY_NAME,
	QUOTED_FILE,
	QUOTED_NAME,
	QUOTED_TEXT,
	RUNTIME_SKIP_NAME,
	RUNTIME_SKIP_VARIABLE,
	SHARED_FILE,
	SHARED_NAME,
	SHARED_TEXT,
	SKIPS_FILE,
	SKIPS_TEXT,
	THROWING_ERROR,
	THROWING_FILE,
	THROWING_NAME,
	THROWING_TEXT,
	TWO_PROJECTS_CONFIG,
	UNRUN_CONFIG,
	UNRUN_FILE,
	UNRUN_NAME,
	UNRUN_TEXT,
	WRITTEN_SKIP_NAME,
	WRONG_NODE_NAME,
	X_PROJECT_CONFIG,
} from './tdd-unknown-target.constants.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

// the skip row sets an environment value; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('tdd targets by whole case ids', { timeout: HELPER_SCENARIO_TIMEOUT }, () => {
	it('tdd red file::<whole id> of a sixty-character $name row → that row alone runs and is recorded under its whole name', async () => {
		const root = duplicatePackage({ tests: { [LONG_ROW_FILE]: LONG_ROW_TEXT } })

		const red = await runTdd({
			cwd: root,
			argv: ['red', `${LONG_ROW_FILE}::${LONG_ROW_TITLE}`],
			now: () => NOW,
		})

		expect({ exitCode: red.exitCode, receipts: receiptLinesOf(root) }).toEqual({
			exitCode: 0,
			receipts: [`red ${LONG_ROW_TITLE}`],
		})
	})

	it('tdd red file::<cut id> of a long $name row → no such case id with the whole id first, no receipt and no ledger line', async () => {
		const root = duplicatePackage({ tests: { [CUT_ROW_FILE]: CUT_ROW_TEXT } })
		const written = `${CUT_ROW_FILE}::${CUT_ROW_CUT_TITLE}`

		const red = await runTdd({ cwd: root, argv: ['red', written], now: () => NOW })

		expect({
			exitCode: red.exitCode,
			refusal: linesOf({ output: red.output }).filter((line) => line.startsWith('no such case id')),
			ledger: readDuplicateLedger(root).entries,
		}).toEqual({
			exitCode: 2,
			refusal: [unknownLineOf({ written, nearest: [`${CUT_ROW_FILE}::${CUT_ROW_TITLE}`] })],
			ledger: [],
		})
	})

	it('tdd red file::<wrong name> over a node package → this runner reports only the cases it ran, nothing recorded', async () => {
		const root = createNodePackage({
			written: { [ADD_FILE]: ADD_STUB_TEXT, [ADD_TEST_FILE]: ADD_ONE_TEST_TEXT },
		})
		const written = `${ADD_TEST_FILE}::${WRONG_NODE_NAME}`

		const red = await runTdd({ cwd: root, argv: ['red', written], now: () => NOW })

		expect({
			exitCode: red.exitCode,
			refusal: linesOf({ output: red.output }).filter((line) => line.startsWith('no such case id')),
			ledger: readDuplicateLedger(root).entries,
		}).toEqual({
			exitCode: 2,
			refusal: [
				fillMessage({
					template: CASE_ID_UNKNOWN_UNLISTED,
					values: { written: shellWord(written) },
				}),
			],
			ledger: [],
		})
	})

	// pin: today's behaviour, which the build keeps
	it('pin: tdd red file::name with no suffix, in a file two projects run → both projects run the case and both are recorded', async () => {
		const root = duplicatePackage({
			tests: { [SHARED_FILE]: SHARED_TEXT, 'vitest.config.ts': TWO_PROJECTS_CONFIG },
		})

		const red = await runTdd({
			cwd: root,
			argv: ['red', `${SHARED_FILE}::${SHARED_NAME}`],
			now: () => NOW,
		})

		expect({ exitCode: red.exitCode, receipts: receiptsOf({ root }) }).toEqual({
			exitCode: 0,
			receipts: [
				{ kind: 'red', name: SHARED_NAME, project: 'alpha' },
				{ kind: 'red', name: SHARED_NAME, project: 'beta' },
			],
		})
	})

	// pin: a name ending in a literal ` [x]` is read both as a whole name and as a name in project x; it runs today
	it('pin: tdd red file::<name ending in a literal [x]> → the case runs and is recorded under its whole name', async () => {
		const root = duplicatePackage({ tests: { [BRACKET_FILE]: BRACKET_TEXT } })

		const red = await runTdd({
			cwd: root,
			argv: ['red', `${BRACKET_FILE}::${BRACKET_NAME}`],
			now: () => NOW,
		})

		expect({ exitCode: red.exitCode, receipts: receiptsOf({ root }) }).toEqual({
			exitCode: 0,
			receipts: [{ kind: 'red', name: BRACKET_NAME, project: '' }],
		})
	})

	it('tdd red file::<name> [x] naming a case of project x by its project reading → the filter holds every reading, the case runs and is recorded', async () => {
		const root = duplicatePackage({
			tests: { [PROJECT_READING_FILE]: PROJECT_READING_TEXT, 'vitest.config.ts': X_PROJECT_CONFIG },
		})

		const red = await runTdd({
			cwd: root,
			argv: ['red', `${PROJECT_READING_FILE}::${PROJECT_READING_TARGET}`],
			now: () => NOW,
		})

		expect({ exitCode: red.exitCode, receipts: receiptsOf({ root }) }).toEqual({
			exitCode: 0,
			receipts: [{ kind: 'red', name: PROJECT_READING_NAME, project: 'x' }],
		})
	})

	it('tdd red file::<case skipped at run time> → the case is named as skipped and nothing is recorded; a case skipped as written keeps today’s handling', async () => {
		const root = duplicatePackage({ tests: { [SKIPS_FILE]: SKIPS_TEXT } })
		vi.stubEnv(RUNTIME_SKIP_VARIABLE, '1')
		const written = `${SKIPS_FILE}::${RUNTIME_SKIP_NAME}`

		const red = await runTdd({ cwd: root, argv: ['red', written], now: () => NOW })
		const ledgerAfterRuntimeSkip = readDuplicateLedger(root).entries
		// the skip as written alone is under test now: no run-time skip adds a cause
		vi.unstubAllEnvs()
		const writtenSkip = await runTdd({
			cwd: root,
			argv: ['red', `${SKIPS_FILE}::${WRITTEN_SKIP_NAME}`],
			now: () => NOW,
		})

		expect({
			exitCode: red.exitCode,
			refusal: linesOf({ output: red.output }).filter((line) =>
				line.includes('which the run skipped'),
			),
			ledgerAfterRuntimeSkip,
			writtenSkip: {
				exitCode: writtenSkip.exitCode,
				output: writtenSkip.output,
				receipts: receiptsOf({ root }),
			},
		}).toEqual({
			exitCode: 2,
			refusal: [
				fillMessage({
					template: CASE_ID_SKIPPED,
					values: { written: shellWord(written), ids: shellWord(written) },
				}),
			],
			ledgerAfterRuntimeSkip: [],
			// a case skipped as written keeps today's handling: the file is refused as skipped throughout
			writtenSkip: {
				exitCode: 1,
				output: [
					`refused  ${SKIPS_FILE}  ${ZERO_CASE_REASONS.allSkipped}`,
					'tdd red: 0 red, 0 unchanged, 0 kept, 0 accepted, 0 revised, 1 refused; nothing frozen',
				].join('\n'),
				receipts: [{ kind: 'refused', name: '', project: '' }],
			},
		})
	})

	it('tdd red file::<case> of a changed file whose top level throws → its cases cannot be listed with the load error named, exit 2, nothing recorded', async () => {
		const root = duplicatePackage({ tests: { [THROWING_FILE]: THROWING_TEXT } })
		const written = `${THROWING_FILE}::${THROWING_NAME}`
		const [before, after] = fillMessage({
			template: CASE_ID_UNLISTED_FILE,
			values: { file: THROWING_FILE, error: ERROR_MARK },
		}).split(ERROR_MARK)

		const red = await runTdd({ cwd: root, argv: ['red', written], now: () => NOW })

		const line = linesOf({ output: red.output }).find((each) => each.startsWith(before))
		expect({
			exitCode: red.exitCode,
			line: { named: line?.includes(THROWING_ERROR), closed: line?.endsWith(after) },
			ledger: readDuplicateLedger(root).entries,
		}).toEqual({ exitCode: 2, line: { named: true, closed: true }, ledger: [] })
	})

	it('tdd red file::<case> of a changed file the config does not run → the run never named its file, exit 2, nothing recorded', async () => {
		const root = duplicatePackage({
			tests: { [UNRUN_FILE]: UNRUN_TEXT, 'vitest.config.ts': UNRUN_CONFIG },
		})
		const written = `${UNRUN_FILE}::${UNRUN_NAME}`

		const red = await runTdd({ cwd: root, argv: ['red', written], now: () => NOW })

		expect({
			exitCode: red.exitCode,
			refusal: linesOf({ output: red.output }).filter((line) =>
				line.includes('the run never named'),
			),
			ledger: readDuplicateLedger(root).entries,
		}).toEqual({
			exitCode: 2,
			refusal: [
				fillMessage({ template: CASE_ID_FILE_NOT_RUN, values: { written: shellWord(written) } }),
			],
			ledger: [],
		})
	})

	it('tdd red file::<id typed with curly quotes> for a case titled with straight quotes → it runs and is recorded under its straight label', async () => {
		const root = duplicatePackage({ tests: { [QUOTED_FILE]: QUOTED_TEXT } })

		const red = await runTdd({
			cwd: root,
			argv: ['red', `${QUOTED_FILE}::${QUOTED_CURLY_NAME}`],
			now: () => NOW,
		})

		expect({ exitCode: red.exitCode, receipts: receiptsOf({ root }) }).toEqual({
			exitCode: 0,
			receipts: [{ kind: 'red', name: QUOTED_NAME, project: '' }],
		})
	})

	it('tdd green file::<cut id> after a red → no such case id with the whole id first, exit 2, no green receipt and no freeze, the ledger as the red left it', async () => {
		const root = duplicatePackage({ tests: { [CUT_ROW_FILE]: CUT_ROW_TEXT } })
		const written = `${CUT_ROW_FILE}::${CUT_ROW_CUT_TITLE}`
		await runTdd({ cwd: root, argv: ['red'], now: () => NOW })
		const ledgerBefore = readDuplicateLedger(root).entries

		const green = await runTdd({ cwd: root, argv: ['green', written], now: () => NOW })

		expect({
			exitCode: green.exitCode,
			refusal: linesOf({ output: green.output }).filter((line) =>
				line.startsWith('no such case id'),
			),
			ledgerUnchanged: readDuplicateLedger(root).entries,
		}).toEqual({
			exitCode: 2,
			refusal: [unknownLineOf({ written, nearest: [`${CUT_ROW_FILE}::${CUT_ROW_TITLE}`] })],
			ledgerUnchanged: ledgerBefore,
		})
		expect(ledgerBefore.length).toBeGreaterThan(0)
	})

	it('tdd green file::<case skipped at run time> of a file moved with its bytes → the judgement an untargeted green gives that case, never the skipped refusal', async () => {
		const untargeted = await movedSkipGreen({ argv: ['green'] })
		const targeted = await movedSkipGreen({
			argv: ['green', `${MOVED_SKIP_FILE}::${MOVED_SKIP_NAME}`],
		})

		expect(targeted).toEqual(untargeted)
		expect(untargeted.lines).toEqual([
			`unchanged  ${MOVED_SKIP_FILE}::${MOVED_SKIP_NAME}  ${SKIPPED_AT_THIS_RUN}`,
		])
	})
})

function linesOf(params: { output: string }): string[] {
	return params.output.split('\n')
}

/** The receipts of the package's ledger as kind, name and project. */
function receiptsOf(params: {
	root: string
}): Array<{ kind: string; name: string; project: string }> {
	return readDuplicateLedger(params.root).entries.flatMap((entry) =>
		entry.kind === 'freeze' ? [] : [{ kind: entry.kind, name: entry.name, project: entry.project }],
	)
}

/** The refusal line of a written id naming no known case, the nearest whole ids in order. */
function unknownLineOf(params: { written: string; nearest: string[] }): string {
	return fillMessage({
		template: CASE_ID_UNKNOWN,
		values: {
			written: shellWord(params.written),
			nearest: fillMessage({
				template: CASE_ID_NEAREST,
				values: { ids: params.nearest.map(shellWord).join(', ') },
			}),
		},
	})
}

/** A package that commits a file with a run-time skip, moves it with its bytes and changes production; `tdd` runs `argv` in it with the skip set. */
async function movedSkipGreen(params: {
	argv: string[]
}): Promise<{ exitCode: number; lines: string[] }> {
	const root = createVitestPackage({
		files: { 'src/add.ts': MOVED_SKIP_ADD, [MOVED_SKIP_FROM]: MOVED_SKIP_TEXT },
	})
	git({ root, args: ['mv', MOVED_SKIP_FROM, MOVED_SKIP_FILE] })
	writeFiles({ root, files: { 'src/add.ts': MOVED_SKIP_ADD_CHANGED } })
	vi.stubEnv(MOVED_SKIP_VARIABLE, '1')
	const green = await runTdd({ cwd: root, argv: params.argv, now: () => NOW })
	return { exitCode: green.exitCode, lines: caseLinesOf(green.output) }
}
