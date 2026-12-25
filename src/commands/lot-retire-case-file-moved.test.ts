/**
 * A person's retirement (`lot gone <case> <reason> --by <who> --lot <lot>`) judges one case: the case's file is hashed
 * before the verb's listing and compared before the line is appended. A listed test file whose collection edits the
 * case's file stands for an edit made during the listing (it edits only while the environment variable names the file).
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { A4_LABEL, RETIRE_FILE } from '../../test/retire-lot.constants.ts'
import { retire, retireWordsOf, retirementLinesOf, strandedLotOf } from '../../test/retire-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const EDIT_VARIABLE = 'RETIRE_ROW_EDITS_THIS_FILE'
const EDITING_FILE = 'src/dataflow/edits-during-listing.test.ts'

/** A test file that, when it is collected, appends a comment to the file the variable names; one passing case. */
const EDITING_TEST = [
	"import { appendFileSync } from 'node:fs'",
	"import { it } from 'vitest'",
	`const target = process.env.${EDIT_VARIABLE}`,
	"if (target) appendFileSync(target, '// edited while the listing ran\\n')",
	"it('stands for the edit', () => {})",
	'',
].join('\n')

describe(
	'lot gone <case> --by: the case file compare',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it("a person's retirement whose case file is edited during its listing (runLotRetire) → exit 1 with the case-file line, nothing appended", async () => {
			const stranded = await strandedLotOf({ accepted: false })
			const { worktree, lotFolder } = stranded.lot
			writeFileSync(join(worktree, EDITING_FILE), EDITING_TEST)
			vi.stubEnv(EDIT_VARIABLE, join(worktree, RETIRE_FILE))

			const result = await retire({
				cwd: stranded.lot.start.repository,
				words: retireWordsOf({ stranded, testCase: A4_LABEL }),
			})

			expect({
				exitCode: result.exitCode,
				line: result.output.includes("the case's file changed during the run: retype the line"),
				retirements: retirementLinesOf({ lotFolder }),
			}).toEqual({ exitCode: 1, line: true, retirements: [] })
		})
	},
)
