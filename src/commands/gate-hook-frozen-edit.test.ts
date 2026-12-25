/**
 * The commit hook's backstop for FRZ-W: `gate --hook` fails its tdd step while a test-code file differs from the
 * freeze the lot's ledger held at the last station end, unless a test-writer station is open; outside a lot, and in
 * a merge commit, the step runs as before.
 */
import { appendFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { writeStoreLot } from '../../test/brief-workspace.ts'
import { gatedLot } from '../../test/design-workspace.ts'
import { runHookIn } from '../../test/gate-hook.ts'
import { STORE_LOT_SCOPE } from '../../test/handover-store-scenario.constants.ts'
import { headOf, storeOf } from '../../test/handover-store-scenario.ts'
import { ADD_TEST } from '../../test/hook-tdd-package.constants.ts'
import { hookPackage, redThenGreen, tdd } from '../../test/hook-tdd-package.ts'
import { git } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { computeStateTree } from '../lib/gate-records/state-hash.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { hashText, readLedger } from '../lib/tdd/tdd-files.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A two-entry commit list: the case's files, then a file left for the second commit. */
const TWO_ENTRIES = [
	{ paths: ['src/add.ts', 'src/add.test.ts'], message: 'feat: the sum' },
	{ paths: ['src/later.ts'], message: 'feat: later' },
]

/** The run of the test-writer station the rows open. */
const WRITER_RUN = 'ev-hook-writer-run'

/** The time every event of a row's lot carries. */
const ANCHOR_AT = '2026-12-25T10:00:00.000Z'

/** The one test file the red froze, and the same test asserting another sum: red against the implementation. */
const FROZEN_TEST = 'src/add.test.ts'
const EDITED_TEST = ADD_TEST.replace('toBe(3)', 'toBe(4)')

/** The production the edited test passes against. */
const EDITED_PRODUCTION =
	'export function add(left: number, right: number): number {\n\treturn left + right + 1\n}\n'

/** What the hook's tdd step says when it refuses an edit of a frozen test: the failure reason. */
const FROZEN_REASON =
	'FAIL  tdd  test code a red froze or left open changed after the last station end, outside a test-writer station'

/** A package holding the red then green of one case, committed; the lot linked to it, when it is one. */
type GivenPackage = {
	root: string
	lot?: { lotFolder: string; name: string }
	/** The last station end the lot's records hold: its run, its time and the tree it handed over. */
	anchor?: { run: string; at: string; tree: string }
}

/** A station event of the lot written to its events file. */
function appendStationEvent(params: { lotFolder: string; line: Record<string, unknown> }): void {
	appendFileSync(
		join(params.lotFolder, STORE_FILES.events),
		`${JSON.stringify({
			schema: 1,
			at: ANCHOR_AT,
			pid: 1,
			cli: '0.0.0',
			by: 'host',
			simulated: false,
			hostEvent: null,
			...params.line,
		})}\n`,
	)
}

/** The red then green of the case, committed. */
async function commitCase(root: string): Promise<void> {
	await redThenGreen(root)
	git({ root, args: ['commit', '-q', '-m', 'the case'] })
}

/** A station end of `run` in the lot handing over the package as it is now, with the ledger's count and tail. */
function endStation(params: { given: GivenPackage; run: string; station: string }): GivenPackage {
	const { given, run, station } = params
	if (given.lot === undefined) throw new Error('no lot to end a station in')
	const ledger = readLedger(given.root)
	const entries = 'entries' in ledger ? ledger.entries : []
	const tree = computeStateTree(given.root)
	appendStationEvent({
		lotFolder: given.lot.lotFolder,
		line: {
			id: `ev-hook-end-${run}`,
			lot: given.lot.name,
			kind: 'station.end',
			station,
			run,
			stateTree: tree,
			ledgerEntries: entries.length,
			...(entries.length > 0 && { ledgerTail: hashText(JSON.stringify(entries.at(-1))) }),
		},
	})
	return { ...given, anchor: { run, at: ANCHOR_AT, tree } }
}

/** The lot's folder written again with the brief's commit list `entries`, as `lot start` publishes it. */
function declareCommitList(params: {
	lot: { root: string; lotFolder: string; name: string }
	entries: { paths: string[]; message: string }[]
}): void {
	const { lot, entries } = params
	rmSync(lot.lotFolder, { recursive: true })
	writeStoreLot({
		workspace: {
			workspace: lot.root,
			repository: lot.root,
			briefFolder: lot.root,
			briefPath: join(lot.root, 'brief.json'),
			store: dirname(lot.lotFolder),
			registry: storeOf(lot.root),
			commit: headOf(lot.root),
			storeList: join(lot.root, 'lot-stores'),
		},
		name: lot.name,
		scope: [...STORE_LOT_SCOPE],
		branch: git({ root: lot.root, args: ['symbolic-ref', '--short', 'HEAD'] }).trim(),
		repository: lot.root,
		worktree: lot.root,
		brief: { lots: entries },
	})
}

/** A lot whose package holds the committed case and whose last station end handed that state over. */
async function lotAfterEnd(
	params: { entries?: { paths: string[]; message: string }[] } = {},
): Promise<GivenPackage> {
	const lot = gatedLot({ declared: [], hook: true })
	if (params.entries !== undefined) declareCommitList({ lot, entries: params.entries })
	await commitCase(lot.root)
	const given = { root: lot.root, lot: { lotFolder: lot.lotFolder, name: lot.name } }
	return endStation({ given, run: 'ev-hook-run', station: 'implementer' })
}

/** A package that is no lot, holding the committed case. */
async function packageWithoutLot(): Promise<GivenPackage> {
	const { root } = hookPackage({ declared: true })
	await commitCase(root)
	return { root }
}

/** The frozen test edited and frozen again by a plain red, the production adapted, the change staged. */
async function editFrozenTest(given: GivenPackage): Promise<GivenPackage> {
	const { root } = given
	writeFileSync(join(root, FROZEN_TEST), EDITED_TEST)
	await tdd({ root, argv: ['red'] })
	writeFileSync(join(root, 'src/add.ts'), EDITED_PRODUCTION)
	await tdd({ root, argv: ['green'] })
	git({ root, args: ['add', '-A'] })
	return given
}

/** A test-writer station opened in the lot. */
function openTestWriter(given: GivenPackage): GivenPackage {
	if (given.lot === undefined) throw new Error('no lot to open a station in')
	appendStationEvent({
		lotFolder: given.lot.lotFolder,
		line: {
			id: 'ev-hook-writer',
			lot: given.lot.name,
			kind: 'station.start',
			station: 'test-writer',
			run: WRITER_RUN,
		},
	})
	return given
}

/** The second entry of the commit list: a file the first commit leaves out. */
function leaveSecondEntry(given: GivenPackage): GivenPackage {
	writeFileSync(join(given.root, 'src/later.ts'), 'export const later = 1\n')
	return given
}

/** A merge in progress in the package. */
function startMerge(given: GivenPackage): GivenPackage {
	const { root } = given
	writeFileSync(
		join(root, '.git', 'MERGE_HEAD'),
		`${git({ root, args: ['rev-parse', 'HEAD'] }).trim()}\n`,
	)
	return given
}

/** A row: how its package is made, whether the hook's tdd step refuses the frozen edit, and the lines under the reason. */
type HookRow = {
	name: string
	given: () => Promise<GivenPackage>
	refused: boolean
	tail: (given: GivenPackage) => string[]
}

/** The lines the hook prints under a failure: after the marker of the tdd step's last lines. */
function tailOf(output: string): string[] {
	const lines = output.split('\n')
	const marker = lines.indexOf('--- last lines of tdd ---')
	return marker === -1 ? [] : lines.slice(marker + 1)
}

/** The lines under the refusal of the commit: the head naming the last end, the file, the route. */
function refusalTailOf(given: GivenPackage): string[] {
	const { lot, anchor } = given
	return [
		`gate --hook: the commit of ${lot?.name} is refused: test code a red froze or left open changed after the end of run ${anchor?.run} (${anchor?.at}), with no test-writer station open:`,
		`  frozen: ${FROZEN_TEST}`,
		`route: undo each edit (a file reads as it was with \`git show ${anchor?.tree}:<file>\`), commit again; to change a frozen test, run a test-writer station with \`lot revised\``,
	]
}

/** No line under the failure: the hook did not refuse. */
function noTail(): string[] {
	return []
}

describe(
	'gate --hook: the frozen test code of a lot (FRZ-W)',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each<HookRow>([
			{
				name: 'H1: a frozen test edited and re-frozen by a plain red, no station between, its own commit route, a red froze or left open, refused not held',
				given: async () => {
					const lot = await lotAfterEnd()
					return editFrozenTest(lot)
				},
				refused: true,
				tail: refusalTailOf,
			},
			{
				name: 'H2: H1 with a test-writer station open before the edit',
				given: async () => {
					const lot = await lotAfterEnd()
					return editFrozenTest(openTestWriter(lot))
				},
				refused: false,
				tail: noTail,
			},
			{
				name: 'H3: H1 in a package that is no lot (main checkout)',
				given: async () => {
					const plain = await packageWithoutLot()
					return editFrozenTest(plain)
				},
				refused: false,
				tail: noTail,
			},
			{ name: 'H4: a clean lot, no edit', given: lotAfterEnd, refused: false, tail: noTail },
			{
				name: 'H5: H1 during a merge in progress',
				given: async () => {
					const lot = await lotAfterEnd()
					const edited = await editFrozenTest(lot)
					return startMerge(edited)
				},
				refused: false,
				tail: noTail,
			},
			{
				name: 'H7: H1 committed as entry 1 of a two-entry commit list -> the frozen refusal, not the declared skip, refused not held',
				given: async () => {
					const lot = await lotAfterEnd({ entries: TWO_ENTRIES })
					const edited = await editFrozenTest(lot)
					return leaveSecondEntry(edited)
				},
				refused: true,
				tail: refusalTailOf,
			},
			{
				name: 'H6: a frozen test edited and re-frozen inside a test-writer that then ended, committed with no station open',
				given: async () => {
					const lot = await lotAfterEnd()
					const edited = await editFrozenTest(openTestWriter(lot))
					return endStation({ given: edited, run: WRITER_RUN, station: 'test-writer' })
				},
				refused: false,
				tail: noTail,
			},
		])(
			'$name -> the refusal and the lines under it are present only when expected',
			async (row) => {
				const given = await row.given()

				const result = await runHookIn({ cwd: given.root })

				expect({
					refused: result.output.split('\n').includes(FROZEN_REASON),
					tail: tailOf(result.output).slice(0, row.tail(given).length),
				}).toEqual({ refused: row.refused, tail: row.tail(given) })
			},
		)
	},
)
