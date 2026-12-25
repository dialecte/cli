/**
 * `tdd red` and `tdd green` record only the tree they judged. A tracked file edited while the run's tests are collected
 * (the test file itself edits it, only while the environment names it: no seam) moves the tree between the start and the
 * ledger write: the run exits 1 with the tree-moved line, appends nothing, folds nothing into `tests.json`, and its
 * step end carries the outcome `tree moved`. A tree that moves only during green's second collect (after the ledger
 * write) leaves green's `tests.json` unfolded with its not-written line.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { COLLECTION_EDIT_PROLOGUE } from '../../test/collection-edit.constants.ts'
import { armCollectionEdit } from '../../test/collection-edit.ts'
import { gitPathOf } from '../../test/gate-records.ts'
import { ledgerKindsOf } from '../../test/step-events-ledger.ts'
import { eventsOfStep } from '../../test/step-events-lot.ts'
import {
	ADD_CODE,
	ADD_FILE,
	ADD_TEST,
	ADD_TEST_FILE,
	TDD_LEDGER_FILE,
	TDD_NOW,
} from '../../test/step-events-tdd.constants.ts'
import { createTddLot } from '../../test/step-events-tdd.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StepLot } from '../../test/step-events-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A tracked file of the lot's package the edit appends to. */
const EDITED_FILE = '.gitignore'

function tdd(params: { cwd: string; argv: string[] }) {
	return runTdd({ cwd: params.cwd, argv: params.argv, now: () => TDD_NOW })
}

/** The lot whose test file edits the target when it is collected (nothing happens until a row arms the variable). */
function editingLot(): StepLot {
	const lot = createTddLot()
	writeFileSync(join(lot.worktree, ADD_TEST_FILE), `${COLLECTION_EDIT_PROLOGUE}${ADD_TEST}`)
	return lot
}

/** The output read as JSON; the text itself when it is not JSON (a row then fails on its assertion, never on a parse). */
function jsonOrText(output: string): unknown {
	try {
		return JSON.parse(output) as unknown
	} catch {
		return output
	}
}

/** The variable that names the `.git` file a collected test file points at nothing, only while it is set. */
const GIT_BREAKING_VARIABLE = 'TREE_ROW_BREAKS_THIS_GIT_FILE'
const GIT_BREAKING_FILE = 'src/dataflow/breaks-git-when-collected.test.ts'

/** A test file that, when collected, points the `.git` file the variable names at a folder that is not there. */
const GIT_BREAKING_TEST = [
	"import { writeFileSync } from 'node:fs'",
	"import { it } from 'vitest'",
	`const target = process.env.${GIT_BREAKING_VARIABLE}`,
	"if (target) writeFileSync(target, 'gitdir: /nonexistent/gitdir\\n')",
	"it('stands for a failing git', () => {})",
	'',
].join('\n')

function testsRecordOf(lot: StepLot): string | null {
	const path = join(lot.lotFolder, 'tests.json')
	return existsSync(path) ? readFileSync(path, 'utf8') : null
}

/** The tree-moved line of `verb`: its words are fixed, the two state hashes are hex. */
function movedLinePattern(verb: string): RegExp {
	return new RegExp(
		`^the tree moved during the run: ${verb} judged [0-9a-f]+, the tree is [0-9a-f]+; nothing was recorded; run it again$`,
		'm',
	)
}

describe('tdd records only the tree it judged', { timeout: HELPER_SCENARIO_TIMEOUT }, () => {
	it.each(['red', 'green'])(
		'a file edited between the tdd %s start and its ledger write (runTdd) → exit 1 with the tree-moved line, ledger and tests.json unchanged, the step ends with outcome tree moved',
		async (mode) => {
			const lot = editingLot()
			if (mode === 'green') {
				await tdd({ cwd: lot.worktree, argv: ['red'] })
				writeFileSync(join(lot.worktree, ADD_FILE), ADD_CODE)
			}
			const kindsBefore = ledgerKindsOf(lot.worktree)
			const recordBefore = testsRecordOf(lot)
			armCollectionEdit({ target: join(lot.worktree, EDITED_FILE) })

			const result = await tdd({ cwd: lot.worktree, argv: [mode] })
			const [, end] = eventsOfStep({ lot, step: `tdd-${mode}` }).slice(-2)

			expect({
				exitCode: result.exitCode,
				line: movedLinePattern(`tdd ${mode}`).test(result.output),
				kinds: ledgerKindsOf(lot.worktree),
				testsRecordUnchanged: testsRecordOf(lot) === recordBefore,
				endOutcome: end?.outcome,
				endExit: end?.exit,
			}).toEqual({
				exitCode: 1,
				line: true,
				kinds: kindsBefore,
				testsRecordUnchanged: true,
				endOutcome: 'tree moved',
				endExit: undefined,
			})
		},
	)

	it("a tree that moves during green's second collect (runTdd) → green prints the tests.json not-written line and folds nothing", async () => {
		const lot = editingLot()
		await tdd({ cwd: lot.worktree, argv: ['red'] })
		writeFileSync(join(lot.worktree, ADD_FILE), ADD_CODE)
		const recordBefore = testsRecordOf(lot)
		armCollectionEdit({
			target: join(lot.worktree, EDITED_FILE),
			ledger: gitPathOf({ root: lot.worktree, name: TDD_LEDGER_FILE }),
		})

		const result = await tdd({ cwd: lot.worktree, argv: ['green'] })

		expect({
			notWritten: result.output
				.split('\n')
				.some((line) => line.startsWith('! tests.json not written')),
			testsRecordUnchanged: testsRecordOf(lot) === recordBefore,
		}).toEqual({ notWritten: true, testsRecordUnchanged: true })
	})

	it('tdd red --json whose tree moved before its ledger write (runTdd) → exit 1 and the shared refusal document: the tree-moved line as error, next null', async () => {
		const lot = editingLot()
		armCollectionEdit({ target: join(lot.worktree, EDITED_FILE) })

		const result = await tdd({ cwd: lot.worktree, argv: ['red', '--json'] })

		expect({ exitCode: result.exitCode, document: jsonOrText(result.output) }).toMatchObject({
			exitCode: 1,
			document: {
				error: expect.stringMatching(movedLinePattern('tdd red')),
				next: null,
			},
		})
	})

	it('a git failure when tdd red reads the tree again before its write (runTdd) → exit 1 with the unreadable-tree line, no throw', async () => {
		const lot = editingLot()
		writeFileSync(join(lot.worktree, GIT_BREAKING_FILE), GIT_BREAKING_TEST)
		vi.stubEnv(GIT_BREAKING_VARIABLE, join(lot.worktree, '.git'))

		// a throw is an answer of its own here: it fails the assertion below, never the act
		const result = await tdd({ cwd: lot.worktree, argv: ['red'] }).catch((error: Error) => ({
			exitCode: -1,
			output: `threw: ${error.message}`,
		}))

		expect({
			exitCode: result.exitCode,
			line: /^tdd red: the tree could not be read before the write \(.+\); nothing was recorded; run it again$/m.test(
				result.output,
			),
		}).toEqual({ exitCode: 1, line: true })
	})
})
