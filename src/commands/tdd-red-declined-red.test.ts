/**
 * `tdd red` over revised cases judged on the base beside a declined constants file: only the case that reads its new
 * name is refused, naming the read and the route that works.
 */
import { tddIn } from '../../test/carry-tdd-workspace.ts'
import { declinedRedReasonOf } from '../../test/declined-red.ts'
import { receiptsOfCase } from '../../test/red-b-lot-lines.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import {
	LIMITS_BASE_TEXT,
	LIMITS_FILE,
	LIMITS_LOT_TEXT,
	NAMING_TEST_TEXT,
	SAMPLE_FILE,
	SAMPLE_TEXT,
	TABLE_TEST_TEXT,
	WRITTEN_VALUE_TEST_TEXT,
} from '../../test/tdd-red-declined-red.constants.ts'
import {
	ADD_CASE,
	BASE_RED_SCENARIO_TIMEOUT,
} from '../../test/tdd-runners-base-red-workspace.constants.ts'
import { createBaseRedPackage } from '../../test/tdd-runners-base-red-workspace.ts'
import {
	ADD_FILE,
	ADD_IMPLEMENTED_TEXT,
	ADD_SUBTRACTING_TEXT,
	ADD_TEST_FILE,
} from '../../test/tdd-runners-node-workspace.constants.ts'
import { RED_ON_BASE_FLAG } from '../lib/tdd/tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

// the workspaces stub XDG_STATE_HOME into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const COMMITTED = { [ADD_FILE]: ADD_SUBTRACTING_TEXT, [LIMITS_FILE]: LIMITS_BASE_TEXT }
const NAMED_REASON = declinedRedReasonOf(`FRESH of ${LIMITS_FILE}`)

/** The receipts of one case: each kind, whether it is a red judged on the base, and its refusal. */
function judgementsOf(params: { root: string; id: string }) {
	return receiptsOfCase(params).map((receipt) => ({
		kind: receipt.kind,
		redOnBase: receipt.flags?.includes(RED_ON_BASE_FLAG) ?? false,
		reason: receipt.reason,
	}))
}

const RED_ON_BASE = { kind: 'red', redOnBase: true, reason: undefined }
const REFUSED_NAMING_THE_READ = { kind: 'refused', redOnBase: false, reason: NAMED_REASON }

describe(
	'tdd red: a case reading a new name of a declined file',
	{ timeout: BASE_RED_SCENARIO_TIMEOUT },
	() => {
		it('a literal table under a file entry → every other row red on base, the reading row refused, the run refused', async () => {
			const root = await createBaseRedPackage({
				runner: 'vitest',
				committed: COMMITTED,
				written: {
					[ADD_FILE]: ADD_IMPLEMENTED_TEXT,
					[LIMITS_FILE]: LIMITS_LOT_TEXT,
					[SAMPLE_FILE]: SAMPLE_TEXT,
					[ADD_TEST_FILE]: TABLE_TEST_TEXT,
				},
				revised: [ADD_TEST_FILE],
			})

			const red = await tddIn({ cwd: root, argv: ['red'] })

			expect({
				exitCode: red.exitCode,
				first: judgementsOf({ root, id: `${ADD_TEST_FILE}::row 0` }),
				second: judgementsOf({ root, id: `${ADD_TEST_FILE}::row 1` }),
				third: judgementsOf({ root, id: `${ADD_TEST_FILE}::row 2` }),
			}).toEqual({
				exitCode: 1,
				first: [RED_ON_BASE],
				second: [REFUSED_NAMING_THE_READ],
				third: [RED_ON_BASE],
			})
		})

		it('an exact entry on the asserting case → refused naming the read, never revised', async () => {
			const root = await createBaseRedPackage({
				runner: 'vitest',
				committed: COMMITTED,
				written: {
					[ADD_FILE]: ADD_IMPLEMENTED_TEXT,
					[LIMITS_FILE]: LIMITS_LOT_TEXT,
					[ADD_TEST_FILE]: NAMING_TEST_TEXT,
				},
				revised: [ADD_CASE],
			})

			const red = await tddIn({ cwd: root, argv: ['red'] })

			expect({ exitCode: red.exitCode, judged: judgementsOf({ root, id: ADD_CASE }) }).toEqual({
				exitCode: 1,
				judged: [REFUSED_NAMING_THE_READ],
			})
		})

		it('the refusal followed, the value written in the test, then tdd red → red on base, exit 0', async () => {
			const root = await createBaseRedPackage({
				runner: 'vitest',
				committed: COMMITTED,
				written: {
					[ADD_FILE]: ADD_IMPLEMENTED_TEXT,
					[LIMITS_FILE]: LIMITS_LOT_TEXT,
					[ADD_TEST_FILE]: NAMING_TEST_TEXT,
				},
				revised: [ADD_CASE],
			})
			await tddIn({ cwd: root, argv: ['red'] })
			writeFiles({ root, files: { [ADD_TEST_FILE]: WRITTEN_VALUE_TEST_TEXT } })

			const red = await tddIn({ cwd: root, argv: ['red'] })

			expect({ exitCode: red.exitCode, judged: judgementsOf({ root, id: ADD_CASE }) }).toEqual({
				exitCode: 0,
				judged: [REFUSED_NAMING_THE_READ, RED_ON_BASE],
			})
		})
	},
)
