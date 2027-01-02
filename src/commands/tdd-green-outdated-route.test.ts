/**
 * The route out of an outdated red (design RDB-1a D4, D8; step 3 rows 3.11-3.14): a sibling's red run froze the file
 * after a case's red, `tdd green` refuses the case naming `lot revised`, `tdd red` without an entry refuses it again,
 * and with the entry the base judges it: red on the base and green, `revised` when the base cannot load the
 * file under an exact entry, or still outdated when the base passes it too.
 */
import { greenLineOf, redOutdatedLineOf } from '../../test/red-b-green.ts'
import {
	cannotJudgeRouteOf,
	caseLineOf,
	escaped,
	redOnBaseLineOf,
	statusLineOf,
	testCodeChangedLineOf,
} from '../../test/red-b-lot-lines.ts'
import {
	PASSES_ON_BASE_PIN,
	SUM_CASE_ID,
	SUM_RIGHT,
	SUM_TEST_FILE,
	SUM_WRONG,
} from '../../test/red-b-lot.constants.ts'
import { greenAtStep, lastFreezeOf, redAtStep, runTimeOf } from '../../test/red-b-outdated.ts'
import {
	CASE_ID_DONE,
	CASE_ID_FILE_AFTER,
	CASE_ID_FILE_BEFORE,
	CASE_ID_MODULE,
	CASE_ID_ONLY_A,
	CASE_ID_STUB,
	CASE_ID_TEST,
	KEEPS_ID,
	KIND_FILE_AFTER,
	KIND_FILE_BEFORE,
	MAPS_ID,
	NOT_A_RED_PREFIX,
	SIBLING_EDIT_REASON,
	SUM_ZERO_ONLY,
	ZERO_FILE_AFTER,
	ZERO_FILE_BEFORE,
	ZERO_ID,
	ZERO_ON_BASE,
} from '../../test/red-b-route.constants.ts'
import { editedFileLot } from '../../test/red-b-route.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import {
	handToImplementer,
	reviseEntries,
	reviseInStation,
} from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

// the lots stub XDG_STATE_HOME and git's config into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe(
	'a sibling’s edit outdated the red of a case that passes at head',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('3.11 green refuses it naming the route, red without an entry refuses it again, with an entry the base judges it red and green finishes (Q-M1)', async () => {
			const { root, lot } = await editedFileLot({
				before: ZERO_FILE_BEFORE,
				after: ZERO_FILE_AFTER,
				sum: SUM_ZERO_ONLY,
			})
			const edited = await redAtStep({ root, step: 1 })
			const firstGreen = await greenAtStep({ root, step: 2 })
			const withoutEntry = await redAtStep({ root, step: 3 })
			await reviseInStation({
				root,
				lot,
				entries: [{ case: ZERO_ID, reason: SIBLING_EDIT_REASON }],
			})
			const judged = await redAtStep({ root, step: 4 })
			const froze = lastFreezeOf(root)
			await handToImplementer({ root })
			writeFiles({ root, files: { 'src/sum.ts': SUM_RIGHT } })
			const finished = await greenAtStep({ root, step: 5 })

			expect({
				editedLine: caseLineOf({ output: edited.output, id: ZERO_ID }),
				firstGreen: {
					exitCode: firstGreen.exitCode,
					line: caseLineOf({ output: firstGreen.output, id: ZERO_ID }),
				},
				withoutEntry: caseLineOf({ output: withoutEntry.output, id: ZERO_ID }),
				judgedLine: caseLineOf({ output: judged.output, id: ZERO_ID }),
				frozeAt: froze?.at,
				frozeFile: Object.keys(froze?.files ?? {}).includes(SUM_TEST_FILE),
				finished: {
					exitCode: finished.exitCode,
					lines: [SUM_CASE_ID, ZERO_ID].map((id) => caseLineOf({ output: finished.output, id })),
				},
			}).toEqual({
				editedLine: testCodeChangedLineOf({ id: ZERO_ID, files: [SUM_TEST_FILE], lot: lot.name }),
				firstGreen: {
					exitCode: 1,
					line: redOutdatedLineOf({ id: ZERO_ID, step: 1, files: [SUM_TEST_FILE], lot: lot.name }),
				},
				withoutEntry: testCodeChangedLineOf({ id: ZERO_ID, files: [SUM_TEST_FILE], lot: lot.name }),
				judgedLine: redOnBaseLineOf({ id: ZERO_ID, detail: ZERO_ON_BASE }),
				frozeAt: runTimeOf(4).toISOString(),
				frozeFile: true,
				finished: { exitCode: 0, lines: [greenLineOf(SUM_CASE_ID), greenLineOf(ZERO_ID)] },
			})
		})

		it('3.12 the case passes on the base too → refused there (J4), and green still refuses it RED_OUTDATED: the stated residual', async () => {
			const { root, lot } = await editedFileLot({
				before: KIND_FILE_BEFORE,
				after: KIND_FILE_AFTER,
				sum: SUM_WRONG,
			})
			await redAtStep({ root, step: 1 })
			await reviseInStation({
				root,
				lot,
				entries: [{ case: ZERO_ID, reason: SIBLING_EDIT_REASON }],
			})
			const judged = await redAtStep({ root, step: 2 })
			await handToImplementer({ root })
			writeFiles({ root, files: { 'src/sum.ts': SUM_RIGHT } })
			const green = await greenAtStep({ root, step: 3 })

			expect({
				judgedLine: caseLineOf({ output: judged.output, id: ZERO_ID }),
				greenExitCode: green.exitCode,
				greenLine: caseLineOf({ output: green.output, id: ZERO_ID }),
			}).toEqual({
				judgedLine: statusLineOf({ label: 'refused', id: ZERO_ID, detail: PASSES_ON_BASE_PIN }),
				greenExitCode: 1,
				greenLine: redOutdatedLineOf({
					id: ZERO_ID,
					step: 1,
					files: [SUM_TEST_FILE],
					lot: lot.name,
				}),
			})
		})
	},
)

/** The lane declares `entry` revised: in a test-writer station it starts for the `first`, in the one already running after. */
async function declareEntry(params: {
	root: string
	lot: StationLot
	entry: string
	first: boolean
}): Promise<void> {
	const entries = [{ case: params.entry, reason: SIBLING_EDIT_REASON }]
	if (params.first) await reviseInStation({ root: params.root, lot: params.lot, entries })
	else await reviseEntries({ root: params.root, entries })
}

type ModuleRow = {
	row: string
	/** The entries the lane declares, in order; a red run follows each. */
	declared: string[]
	/** What the red runs print for the case, in order. */
	redLines: (params: { lot: string }) => unknown[]
}

function notARedLineOf(lot: string): unknown {
	return expect.stringMatching(
		new RegExp(
			`^refused {2}${escaped(KEEPS_ID)} {2}${NOT_A_RED_PREFIX}.+; ${escaped(
				cannotJudgeRouteOf({ id: KEEPS_ID, lot }),
			)}$`,
		),
	)
}
const REVISED_LINE = statusLineOf({
	label: 'revised',
	id: KEEPS_ID,
	detail: `${SIBLING_EDIT_REASON}  the base can't load src/case-id.ts`,
})

const MODULE_ROWS: ModuleRow[] = [
	{
		row: '3.13 an exact entry → the base cannot load the file, the case is recorded revised, and green re-records it revised',
		declared: [KEEPS_ID],
		redLines: () => [REVISED_LINE],
	},
	{
		row: '3.14 a file entry first → refused naming the exact-entry route; then the exact entry → revised',
		declared: [CASE_ID_TEST, KEEPS_ID],
		redLines: ({ lot }) => [notARedLineOf(lot), REVISED_LINE],
	},
]

describe('the lot-added module the base cannot load', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each(MODULE_ROWS)('$row', async ({ declared, redLines }) => {
		const { root, lot } = await editedFileLot({
			before: CASE_ID_FILE_BEFORE,
			after: CASE_ID_FILE_AFTER,
			sum: SUM_WRONG,
			headFiles: { [CASE_ID_MODULE]: CASE_ID_STUB },
			module: { file: CASE_ID_MODULE, text: CASE_ID_ONLY_A },
		})
		await redAtStep({ root, step: 1 })
		const refused = await greenAtStep({ root, step: 2 })
		const reds: Array<string | undefined> = []
		for (const [index, entry] of declared.entries()) {
			await declareEntry({ root, lot, entry, first: index === 0 })
			const red = await redAtStep({ root, step: 3 + index })
			reds.push(caseLineOf({ output: red.output, id: KEEPS_ID }))
		}
		await handToImplementer({ root })
		writeFiles({ root, files: { [CASE_ID_MODULE]: CASE_ID_DONE } })
		const green = await greenAtStep({ root, step: 3 + declared.length })

		expect({
			outdated: caseLineOf({ output: refused.output, id: KEEPS_ID }),
			reds,
			greenExitCode: green.exitCode,
			greenLines: [MAPS_ID, KEEPS_ID].map((id) => caseLineOf({ output: green.output, id })),
		}).toEqual({
			outdated: redOutdatedLineOf({
				id: KEEPS_ID,
				step: 1,
				files: [CASE_ID_TEST],
				lot: lot.name,
			}),
			reds: redLines({ lot: lot.name }),
			greenExitCode: 0,
			greenLines: [
				greenLineOf(MAPS_ID),
				statusLineOf({
					label: 'revised',
					id: KEEPS_ID,
					detail: "the base can't load src/case-id.ts",
				}),
			],
		})
	})
})
