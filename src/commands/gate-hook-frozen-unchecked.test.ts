/**
 * `gate --hook` when the frozen test code cannot be fully checked against the lot's last station end: what is left
 * unsettled is one `!` line under the tdd step, whatever that step answers, a declared partial commit's skip included;
 * a read that fails fails the step, naming the read and the route.
 */
import { appendFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { writeStoreLot } from '../../test/brief-workspace.ts'
import { gatedLot } from '../../test/design-workspace.ts'
import { STORE_LOT_SCOPE } from '../../test/handover-store-scenario.constants.ts'
import { headOf, storeOf } from '../../test/handover-store-scenario.ts'
import { ADD_TEST } from '../../test/hook-tdd-package.constants.ts'
import { redThenGreen } from '../../test/hook-tdd-package.ts'
import { git } from '../../test/scratch-repository.ts'
import { recordingLiveOutput } from '../../test/tdd-runners-progress-workspace.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { computeStateTree } from '../lib/gate-records/state-hash.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { hashText, ledgerPath, readLedger } from '../lib/tdd/tdd-files.ts'
import { runGate } from './gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A two-entry commit list: the case's files, then a file left for the second commit. */
const TWO_ENTRIES = [
	{ paths: ['src/add.ts', 'src/add.test.ts'], message: 'feat: the sum' },
	{ paths: ['src/later.ts'], message: 'feat: later' },
]

const END_RUN = 'ev-hook-run'
const END_AT = '2026-12-25T10:00:00.000Z'
const END_NAME = `the end of run ${END_RUN} (${END_AT})`

const TEST_FILE = 'src/add.test.ts'
/** The test asserting another sum, with no red of it: the tdd step fails on its own. */
const UNPROVEN_TEST = ADD_TEST.replace('toBe(3)', 'toBe(4)')

/** Another production that passes the case, with no green of it: the case is no longer proven. */
const REFACTORED =
	'export function add(left: number, right: number): number {\n\treturn right + left\n}\n'

const NOT_CHECKED =
	'! gate --hook: not checked: whether frozen test code changed since the last station end: '
const NO_COUNT = `${NOT_CHECKED}${END_NAME} recorded no ledger count; test code changed after it: ${TEST_FILE}`
const OTHER_LEDGER = `${NOT_CHECKED}the tdd ledger is not the one ${END_NAME} read`
const DAMAGED = `${NOT_CHECKED}1 line(s) of events.jsonl cannot be read, one of them may be the last end`

const TDD_PROVEN = 'ok    tdd  1 case(s) of the change: 1 red then green'
const TDD_NO_CASE = 'ok    tdd  no test case of the change'
const TDD_DECLARED_SKIP =
	"skip  tdd  entry 1 of 2 of the brief's commit list: the receipts prove the lot's last commit"
const FROZEN_EDIT_LINE =
	'FAIL  tdd  test code a red froze or left open changed after the last station end, outside a test-writer station'
const FROZEN_UNREAD_LINE =
	'FAIL  tdd  whether test code a red froze or left open changed is not known'

type GivenLot = { root: string; lotFolder: string; name: string; tree: string }

/** How the end stands to the ledger on disk: it recorded it, recorded no count, or read another one. */
type EndLedger = 'recorded' | 'no count' | 'another'

/** The lot's folder written again with the brief's commit list, as `lot start` publishes it. */
function declareCommitList(lot: { root: string; lotFolder: string; name: string }): void {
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
		brief: { lots: TWO_ENTRIES },
	})
}

/** The ledger fields the end of a lot records, by how it stands to the ledger on disk. */
function ledgerFieldsOf(params: { root: string; ledger: EndLedger }): Record<string, unknown> {
	if (params.ledger === 'no count') return {}
	const read = readLedger(params.root)
	const entries = 'entries' in read ? read.entries : []
	if (params.ledger === 'recorded')
		return { ledgerEntries: entries.length, ledgerTail: hashText(JSON.stringify(entries.at(-1))) }
	// an end that read another ledger counted an entry at least, whose tail this one does not hold
	return { ledgerEntries: Math.max(entries.length, 1), ledgerTail: hashText('another entry') }
}

/** A station end of the lot handing over the package as it is now. */
function endStation(params: {
	lot: { root: string; lotFolder: string; name: string }
	ledger: EndLedger
}): GivenLot {
	const { lot } = params
	const tree = computeStateTree(lot.root)
	const line = {
		schema: 1,
		id: 'ev-hook-end',
		at: END_AT,
		pid: 1,
		cli: '0.0.0',
		by: 'host',
		simulated: false,
		hostEvent: null,
		lot: lot.name,
		kind: 'station.end',
		station: 'implementer',
		run: END_RUN,
		stateTree: tree,
		...ledgerFieldsOf({ root: lot.root, ledger: params.ledger }),
	}
	appendFileSync(join(lot.lotFolder, STORE_FILES.events), `${JSON.stringify(line)}\n`)
	return { root: lot.root, lotFolder: lot.lotFolder, name: lot.name, tree }
}

/**
 * A lot whose package holds the case, with a last station end: after its commit, or `beforeCase`, so that the case's
 * test file is uncommitted test code changed after that end.
 */
async function endedLot(params: {
	ledger: EndLedger
	beforeCase?: boolean
	commitList?: boolean
}): Promise<GivenLot> {
	const lot = gatedLot({ declared: [], hook: true })
	if (params.commitList) declareCommitList(lot)
	const early = params.beforeCase ? endStation({ lot, ledger: params.ledger }) : undefined
	await redThenGreen(lot.root)
	if (early) {
		// the lot's link is no file of the commit: left staged, the working files would not be the commit
		git({ root: lot.root, args: ['reset', '-q', '--', '.dialecte'] })
		return early
	}
	git({ root: lot.root, args: ['commit', '-q', '-m', 'the case'] })
	return endStation({ lot, ledger: params.ledger })
}

/** The test file written as `text`, staged. */
function stageTest(lot: GivenLot, text: string): GivenLot {
	writeFileSync(join(lot.root, TEST_FILE), text)
	git({ root: lot.root, args: ['add', TEST_FILE] })
	return lot
}

/** The production written as `text`, staged. */
function stageProduction(lot: GivenLot, text: string): GivenLot {
	writeFileSync(join(lot.root, 'src/add.ts'), text)
	git({ root: lot.root, args: ['add', 'src/add.ts'] })
	return lot
}

/** A file of the second entry of the commit list, left out of the first commit. */
function leaveSecondEntry(lot: GivenLot): GivenLot {
	writeFileSync(join(lot.root, 'src/later.ts'), 'export const later = 1\n')
	return lot
}

function noCountLot(): Promise<GivenLot> {
	return endedLot({ ledger: 'no count', beforeCase: true })
}

/** `noCountLot` with a two-entry commit list: the case staged is its first entry, the second left out. */
async function noCountPartialLot(): Promise<GivenLot> {
	const lot = await endedLot({ ledger: 'no count', beforeCase: true, commitList: true })
	return leaveSecondEntry(lot)
}

/** The `!` lines of `lines`, their indent dropped. */
function markedOf(lines: readonly string[]): string[] {
	return lines.map((line) => line.trim()).filter((line) => line.startsWith('!'))
}

/** The tdd step's line of the output and the line right under it, trimmed. */
function tddStepOf(output: string): string[] {
	const lines = output.split('\n').map((line) => line.trim())
	const at = lines.findIndex((line) => line.includes(' tdd  '))
	return lines.slice(at, at + 2)
}

/** The lines the hook prints under a failure: after the marker of the tdd step's last lines. */
function tailOf(output: string): string[] {
	const lines = output.split('\n')
	const marker = lines.indexOf('--- last lines of tdd ---')
	return marker === -1 ? [] : lines.slice(marker + 1)
}

type NamedRow = {
	name: string
	given: () => Promise<GivenLot>
	step: string
	line: string
}

describe(
	'gate --hook: the frozen test code that cannot be checked',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each<NamedRow>([
			{
				name: 'no ledger count on the last end and a test changed',
				given: noCountLot,
				step: TDD_PROVEN,
				line: NO_COUNT,
			},
			{
				name: 'the same as entry 1 of a two-entry commit list',
				given: noCountPartialLot,
				step: TDD_DECLARED_SKIP,
				line: NO_COUNT,
			},
			{
				name: 'the last end read another ledger and no test changed',
				given: () => endedLot({ ledger: 'another' }),
				step: TDD_NO_CASE,
				line: OTHER_LEDGER,
			},
			{
				name: 'a damaged line in events.jsonl and no test changed',
				given: async () => {
					const lot = await endedLot({ ledger: 'recorded' })
					appendFileSync(join(lot.lotFolder, STORE_FILES.events), 'not an event\n')
					return lot
				},
				step: TDD_NO_CASE,
				line: DAMAGED,
			},
		])('$name -> the commit goes on, the line under the tdd step', async (row) => {
			const lot = await row.given()

			const result = await runGate({ cwd: lot.root, argv: ['--hook'] })

			expect({
				exitCode: result.exitCode,
				step: tddStepOf(result.output),
				marked: markedOf(result.output.split('\n')),
			}).toEqual({ exitCode: 0, step: [row.step, row.line], marked: [row.line] })
		})

		it.each<{ name: string; given: () => Promise<GivenLot>; step: string }>([
			{
				name: 'a test changed with no red of it',
				given: async () => {
					const lot = await noCountLot()
					return stageTest(lot, UNPROVEN_TEST)
				},
				step: 'FAIL  tdd  test code changed outside tdd red: src/add.test.ts',
			},
			{
				name: 'the production changed with no new green',
				given: async () => {
					const lot = await noCountLot()
					return stageProduction(lot, REFACTORED)
				},
				step: 'FAIL  tdd  1 case(s) of the lot not proven at the production committed',
			},
		])(
			'no ledger count and $name -> the tdd step fails on its own, the line still printed',
			async (row) => {
				const lot = await row.given()

				const result = await runGate({ cwd: lot.root, argv: ['--hook'] })

				expect({
					exitCode: result.exitCode,
					step: tddStepOf(result.output),
					marked: markedOf(result.output.split('\n')),
				}).toEqual({ exitCode: 1, step: [row.step, NO_COUNT], marked: [NO_COUNT] })
			},
		)

		it.each<{ name: string; given: () => Promise<GivenLot> }>([
			{ name: 'a step that runs', given: noCountLot },
			{ name: "a declared partial commit's skip", given: noCountPartialLot },
		])('$name with a live output -> the line written live, once', async (row) => {
			const lot = await row.given()
			const { live, lines } = recordingLiveOutput()

			const result = await runGate({ cwd: lot.root, argv: ['--hook'], live })

			expect({
				live: markedOf(lines),
				output: markedOf(result.output.split('\n')),
			}).toEqual({ live: [NO_COUNT], output: [] })
		})

		// guard: green at the base too
		it('the ledger of the last end and nothing changed -> no `!` line', async () => {
			const lot = await endedLot({ ledger: 'recorded' })

			const result = await runGate({ cwd: lot.root, argv: ['--hook'] })

			expect({
				exitCode: result.exitCode,
				marked: markedOf(result.output.split('\n')),
			}).toEqual({ exitCode: 0, marked: [] })
		})

		type RefusedRow = {
			name: string
			given: () => Promise<GivenLot>
			step: string
			tail: (lot: GivenLot) => string[]
		}

		// guard: came green with the shared frozen check built earlier in this change; every row fails without it
		it.each<RefusedRow>([
			{
				name: 'the ledger is no JSON',
				given: async () => {
					const lot = await endedLot({ ledger: 'recorded' })
					writeFileSync(ledgerPath(lot.root), '{ not json\n')
					return lot
				},
				step: FROZEN_UNREAD_LINE,
				tail: (lot) => [
					`gate --hook: the commit of ${lot.name} is refused: whether frozen test code changed is not known: the receipts in ${ledgerPath(lot.root)} cannot be read (not JSON); move it aside to start again`,
					'route: repair what that line names, then commit again',
				],
			},
			{
				name: 'the last end read another ledger and a test changed',
				given: async () => endedLot({ ledger: 'another', beforeCase: true }),
				step: FROZEN_EDIT_LINE,
				tail: (lot) => [
					`gate --hook: the commit of ${lot.name} is refused: the tdd ledger is not the one ${END_NAME} read, and test code changed after that end, with no test-writer station open:`,
					`  changed: ${TEST_FILE}`,
					`route: put that ledger back, or undo each edit (a file reads as it was with \`git show ${lot.tree}:<file>\`; one it does not hold is new: take it out), commit again; to keep an edit, undo it, end this station, then make it again in a test-writer station`,
				],
			},
			{
				// on a branch no lot names, the scope step reads no record of the lot: the frozen check is the first to
				name: "the lot's answers cannot be listed, committed on a branch no lot names",
				given: async () => {
					const lot = await endedLot({ ledger: 'recorded' })
					git({ root: lot.root, args: ['switch', '-q', '-c', 'side'] })
					const answers = join(lot.lotFolder, 'answers')
					rmSync(answers, { recursive: true, force: true })
					writeFileSync(answers, '')
					return lot
				},
				step: FROZEN_UNREAD_LINE,
				tail: (lot) => [
					`gate --hook: the commit of ${lot.name} is refused: whether frozen test code changed is not known: ENOTDIR: not a directory, scandir '${join(realpathSync(lot.lotFolder), 'answers')}'`,
					'route: repair what that line names, then commit again',
				],
			},
		])('$name -> the tdd step fails, naming it and the route', async (row) => {
			const lot = await row.given()

			const result = await runGate({ cwd: lot.root, argv: ['--hook'] })

			expect({
				exitCode: result.exitCode,
				step: tddStepOf(result.output)[0],
				tail: tailOf(result.output),
			}).toEqual({ exitCode: 1, step: row.step, tail: row.tail(lot) })
		})
	},
)
