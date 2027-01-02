import { ADD_KEPT_AND_MULTIPLY_TEXT } from '../../test/base-red-lot-symbol.constants.ts'
/**
 * `tdd red` over a new case that ran green and that the lot base cannot run, with no `lot revised` entry: the refusal
 * names the exact-entry route (on a lot only, since the route needs one), and following it records the case revised.
 */
import { cannotJudgeRouteOf, receiptsOfCase, statusLineOf } from '../../test/red-b-lot-lines.ts'
import { LACKS_INPUT_PIN } from '../../test/red-b-lot.constants.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { PRINTED_ROUTE_REASON } from '../../test/tdd-ran-green-route.constants.ts'
import {
	cannotJudgeAloneReasonPattern,
	followPrintedRoute,
	lotNameAt,
} from '../../test/tdd-ran-green-route.ts'
import {
	ADDED_MODULE,
	ADDED_MODULE_TEXT,
	ADD_READING_ADDED_MODULE_TEST_TEXT,
	CANNOT_JUDGE_HEAD,
	WAITING_ON_MISSING_NAME_TEST_TEXT,
} from '../../test/tdd-red-lot-symbol.constants.ts'
import {
	ADD_CASE,
	IGNORED_VALUES_FILE,
	IGNORED_VALUES_TEXT,
	IGNORING_VALUES_GITIGNORE_TEXT,
	TOTAL_FILE,
	TOTAL_TEXT,
	VITEST_TOTAL_TEST_TEXT,
} from '../../test/tdd-runners-base-red-workspace.constants.ts'
import { createBaseRedPackage } from '../../test/tdd-runners-base-red-workspace.ts'
import {
	ADD_FILE,
	ADD_IMPLEMENTED_TEXT,
	ADD_SUBTRACTING_TEXT,
	ADD_TEST_FILE,
} from '../../test/tdd-runners-node-workspace.constants.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

// the lots stub XDG_STATE_HOME and git's config into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The change whose new case runs green and reads a module the lot adds, so that the base cannot load its file. */
const ADDED_MODULE_CHANGE = {
	[ADD_FILE]: ADD_IMPLEMENTED_TEXT,
	[ADDED_MODULE]: ADDED_MODULE_TEXT,
	[ADD_TEST_FILE]: ADD_READING_ADDED_MODULE_TEST_TEXT,
}

/** `tdd red` in `root` now: after the verbs the lot fixtures date. */
function redIn(root: string) {
	return runTdd({ cwd: root, argv: ['red'], now: () => new Date() })
}

describe(
	'tdd red: a ran-green case the base cannot run, no revised entry',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('a git-ignored input the base copy lacks → refused, the missing input, then the exact-entry route', async () => {
			const root = await createBaseRedPackage({
				runner: 'vitest',
				committed: { '.gitignore': IGNORING_VALUES_GITIGNORE_TEXT, [TOTAL_FILE]: TOTAL_TEXT },
				written: {
					[IGNORED_VALUES_FILE]: IGNORED_VALUES_TEXT,
					[ADD_TEST_FILE]: VITEST_TOTAL_TEST_TEXT,
				},
			})

			await redIn(root)

			expect(receiptsOfCase({ root, id: ADD_CASE }).at(-1)?.reason).toBe(
				`${CANNOT_JUDGE_HEAD}${LACKS_INPUT_PIN}; ${cannotJudgeRouteOf({
					id: ADD_CASE,
					lot: lotNameAt(root),
				})}`,
			)
		})

		it('a module the lot adds, on a branch with no lot → refused, the reason ending at the outcome', async () => {
			const root = createVitestPackage({ files: { [ADD_FILE]: ADD_SUBTRACTING_TEXT } })
			writeFiles({ root, files: ADDED_MODULE_CHANGE })

			await redIn(root)

			expect(receiptsOfCase({ root, id: ADD_CASE }).at(-1)?.reason).toMatch(
				cannotJudgeAloneReasonPattern(),
			)
		})

		it('a case that times out on the base, on a lot → refused, the reason ending at the outcome', async () => {
			const root = await createBaseRedPackage({
				runner: 'vitest',
				committed: { [ADD_FILE]: ADD_SUBTRACTING_TEXT },
				written: {
					[ADD_FILE]: ADD_KEPT_AND_MULTIPLY_TEXT,
					[ADD_TEST_FILE]: WAITING_ON_MISSING_NAME_TEST_TEXT,
				},
			})

			await redIn(root)

			expect(receiptsOfCase({ root, id: ADD_CASE }).at(-1)?.reason).toMatch(
				cannotJudgeAloneReasonPattern(),
			)
		})

		it('the verbs read from the printed route, then tdd red → the case is revised, exit 0', async () => {
			const root = await createBaseRedPackage({
				runner: 'vitest',
				committed: { [ADD_FILE]: ADD_SUBTRACTING_TEXT },
				written: ADDED_MODULE_CHANGE,
			})
			const refused = await redIn(root)

			const verbs = await followPrintedRoute({ root, output: refused.output })
			const red = await redIn(root)

			expect({
				verbs,
				exitCode: red.exitCode,
				line: red.output.split('\n').find((line) => line.includes(`  ${ADD_CASE}`)),
				kinds: receiptsOfCase({ root, id: ADD_CASE }).map((receipt) => receipt.kind),
			}).toEqual({
				verbs: [0, 0],
				exitCode: 0,
				line: statusLineOf({
					label: 'revised',
					id: ADD_CASE,
					detail: `${PRINTED_ROUTE_REASON}  the base can't load src/total.ts`,
				}),
				kinds: ['refused', 'revised'],
			})
		})
	},
)
