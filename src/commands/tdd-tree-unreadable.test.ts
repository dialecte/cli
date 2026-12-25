/**
 * A tdd run that cannot read the tree again before its ledger write (git fails while its tests are collected: a test
 * file points the worktree's `.git` file at nothing, only while the environment names it) refuses with the
 * unreadable-tree line, exit 1, and its step ends with exit 1 (not the tree-moved outcome), for red and for green.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { COLLECTION_EDIT_PROLOGUE } from '../../test/collection-edit.constants.ts'
import { eventsOfStep } from '../../test/step-events-lot.ts'
import {
	ADD_CODE,
	ADD_FILE,
	ADD_TEST,
	ADD_TEST_FILE,
	TDD_NOW,
} from '../../test/step-events-tdd.constants.ts'
import { createTddLot } from '../../test/step-events-tdd.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const GIT_BREAKING_VARIABLE = 'TREE_UNREADABLE_ROW_BREAKS_THIS_GIT_FILE'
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

function tdd(params: { cwd: string; argv: string[] }) {
	return runTdd({ cwd: params.cwd, argv: params.argv, now: () => TDD_NOW })
}

describe('tdd refuses a tree it cannot read', { timeout: HELPER_SCENARIO_TIMEOUT }, () => {
	it.each(['red', 'green'])(
		'a git failure when tdd %s reads the tree again before its write (runTdd) → exit 1 with the unreadable-tree line, the step ends with exit 1 and no outcome',
		async (mode) => {
			const lot = createTddLot()
			writeFileSync(join(lot.worktree, ADD_TEST_FILE), `${COLLECTION_EDIT_PROLOGUE}${ADD_TEST}`)
			writeFileSync(join(lot.worktree, GIT_BREAKING_FILE), GIT_BREAKING_TEST)
			if (mode === 'green') {
				await tdd({ cwd: lot.worktree, argv: ['red'] })
				writeFileSync(join(lot.worktree, ADD_FILE), ADD_CODE)
			}
			vi.stubEnv(GIT_BREAKING_VARIABLE, join(lot.worktree, '.git'))

			// a throw is an answer of its own here: it fails the assertion below, never the act
			const result = await tdd({ cwd: lot.worktree, argv: [mode] }).catch((error: Error) => ({
				exitCode: -1,
				output: `threw: ${error.message}`,
			}))
			const [end] = eventsOfStep({ lot, step: `tdd-${mode}` })
				.filter((event) => event.kind === 'step.end')
				.slice(-1)

			expect({
				exitCode: result.exitCode,
				line: new RegExp(
					`^tdd ${mode}: the tree could not be read before the write \\(.+\\); nothing was recorded; run it again$`,
					'm',
				).test(result.output),
				endExit: end?.exit,
				endOutcome: end?.outcome,
			}).toEqual({ exitCode: 1, line: true, endExit: 1, endOutcome: undefined })
		},
	)
})
