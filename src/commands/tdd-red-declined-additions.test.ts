/**
 * `tdd red` over revised cases the base cannot run on what a lot adds to a declined constants file: recorded revised
 * under an exact entry, refused naming the exact-entry route under a file entry.
 */
import { tddIn } from '../../test/carry-tdd-workspace.ts'
import {
	cannotJudgeRouteOf,
	caseLineOf,
	escaped,
	linesUnderCaseOf,
	lotSymbolEvidenceLineOf,
	receiptsOfCase,
	statusLineOf,
} from '../../test/red-b-lot-lines.ts'
import { lotNameAt } from '../../test/tdd-ran-green-route.ts'
import {
	ADD_AND_MULTIPLY_TEXT,
	CANNOT_RUN_CHANGES,
	LIMITS_BASE_TEXT,
	LIMITS_FILE,
	LIMITS_LOT_TEXT,
	PASSING_TEST_TEXT,
	SAMPLE_FILE,
	SAMPLE_TEXT,
	TABLE_TEST_TEXT,
} from '../../test/tdd-red-declined-additions.constants.ts'
import {
	ADD_CASE,
	BASE_RED_SCENARIO_TIMEOUT,
	REVISION_REASON,
} from '../../test/tdd-runners-base-red-workspace.constants.ts'
import { createBaseRedPackage } from '../../test/tdd-runners-base-red-workspace.ts'
import {
	ADD_FILE,
	ADD_SUBTRACTING_TEXT,
	ADD_TEST_FILE,
} from '../../test/tdd-runners-node-workspace.constants.ts'
import { RED_ON_BASE_FLAG } from '../lib/tdd/tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

// the workspaces stub XDG_STATE_HOME into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The base's words of each row of `CANNOT_RUN_CHANGES`, which its exact entry records. */
const CANNOT_RUN_WORDS: Record<string, string> = {
	'a helper throwing on a new export of a file that also removes one, an exact entry → revised, the line names the helper':
		'the base gives no answer (error (not a red): FRESH missing on the base)',
	'a load failure on a new key of a declined file, an exact entry → revised, the line names the key':
		'the base gives no answer (type-error (not a red): RULES.next is not a function)',
	'a message built from a new key of a declined file, an exact entry → revised, the line names the key':
		"the base gives no answer (type-error (not a red): Cannot read properties of undefined (reading 'replace'))",
}

const COMMITTED = { [ADD_FILE]: ADD_SUBTRACTING_TEXT, [LIMITS_FILE]: LIMITS_BASE_TEXT }
const TABLE_WRITTEN = {
	[ADD_FILE]: ADD_AND_MULTIPLY_TEXT,
	[LIMITS_FILE]: LIMITS_LOT_TEXT,
	[SAMPLE_FILE]: SAMPLE_TEXT,
	[ADD_TEST_FILE]: TABLE_TEST_TEXT,
}
const MULTIPLYING_ROW = `${ADD_TEST_FILE}::row 1`

/** Whether each receipt of the case is a red judged on the base. */
function redOnBaseOf(params: { root: string; id: string }): (boolean | undefined)[] {
	return receiptsOfCase(params).map((receipt) => receipt.flags?.includes(RED_ON_BASE_FLAG))
}

describe(
	'tdd red: a case the base cannot run on what a lot adds to a declined file',
	{ timeout: BASE_RED_SCENARIO_TIMEOUT },
	() => {
		it('a row calling a new export with a new declined name, an exact entry → revised with both evidence lines, its neighbours red on base, exit 0', async () => {
			const root = await createBaseRedPackage({
				runner: 'vitest',
				committed: COMMITTED,
				written: TABLE_WRITTEN,
				revised: [ADD_TEST_FILE, MULTIPLYING_ROW],
			})

			const red = await tddIn({ cwd: root, argv: ['red'] })

			expect({
				exitCode: red.exitCode,
				line: caseLineOf({ output: red.output, id: MULTIPLYING_ROW }),
				evidence: linesUnderCaseOf({ output: red.output, id: MULTIPLYING_ROW, count: 2 }),
				first: redOnBaseOf({ root, id: `${ADD_TEST_FILE}::row 0` }),
				third: redOnBaseOf({ root, id: `${ADD_TEST_FILE}::row 2` }),
			}).toEqual({
				exitCode: 0,
				line: statusLineOf({
					label: 'revised',
					id: MULTIPLYING_ROW,
					detail: `${REVISION_REASON}  the base gives no answer (missing-export (not a red): multiply is not a function)`,
				}),
				evidence: [
					lotSymbolEvidenceLineOf({ file: ADD_TEST_FILE, names: 'multiply', target: ADD_FILE }),
					lotSymbolEvidenceLineOf({ file: ADD_TEST_FILE, names: 'FRESH', target: LIMITS_FILE }),
				],
				first: [true],
				third: [true],
			})
		})

		it.each(Object.entries(CANNOT_RUN_CHANGES))('%s', async (name, change) => {
			const root = await createBaseRedPackage({
				runner: 'vitest',
				committed: change.committed,
				written: change.written,
				revised: [ADD_CASE],
			})

			const red = await tddIn({ cwd: root, argv: ['red'] })

			expect({
				exitCode: red.exitCode,
				line: caseLineOf({ output: red.output, id: ADD_CASE }),
				evidence: linesUnderCaseOf({
					output: red.output,
					id: ADD_CASE,
					count: change.evidence.length,
				}),
			}).toEqual({
				exitCode: 0,
				line: statusLineOf({
					label: 'revised',
					id: ADD_CASE,
					detail: `${REVISION_REASON}  ${CANNOT_RUN_WORDS[name]}`,
				}),
				evidence: change.evidence.map(lotSymbolEvidenceLineOf),
			})
		})

		it('the same row under a file entry only → refused, naming the exact-entry route', async () => {
			const root = await createBaseRedPackage({
				runner: 'vitest',
				committed: COMMITTED,
				written: TABLE_WRITTEN,
				revised: [ADD_TEST_FILE],
			})

			await tddIn({ cwd: root, argv: ['red'] })
			const route = cannotJudgeRouteOf({ id: MULTIPLYING_ROW, lot: lotNameAt(root) })

			expect(receiptsOfCase({ root, id: MULTIPLYING_ROW }).at(-1)?.reason).toMatch(
				new RegExp(`^[a-z-]+ \\(not a red\\): [^;]+; ${escaped(route)}$`),
			)
		})

		it('an exact entry on a case that passes on the base → refused, it passes on the base too', async () => {
			const root = await createBaseRedPackage({
				runner: 'vitest',
				committed: COMMITTED,
				written: {
					[LIMITS_FILE]: LIMITS_LOT_TEXT,
					[ADD_TEST_FILE]: PASSING_TEST_TEXT,
				},
				revised: [ADD_CASE],
			})

			await tddIn({ cwd: root, argv: ['red'] })

			expect(
				receiptsOfCase({ root, id: ADD_CASE }).map(({ kind, reason }) => ({ kind, reason })),
			).toEqual([{ kind: 'refused', reason: expect.stringContaining('passes on the base too') }])
		})
	},
)
