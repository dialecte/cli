/**
 * `lot station end` of a station that is no test-writer while a test-code file differs from the freeze the ledger held at
 * the last end (FRZ-W): refused with exit 2, no event, the station left open, the lines naming each file with the state
 * the freeze had then and the route. A frozen file changed under a shorter or a replaced ledger is refused too, naming
 * the file. A test-writer's end, a never-frozen file, a missing anchor field, no end yet and a repeated `--event` end
 * the station; every end that is written carries the ledger's entry count.
 */
import { FROZEN_EDIT_REWRITE } from '../../test/frozen-edit-lot.constants.ts'
import {
	appendLedger,
	createFrozenEditLot,
	createFrozenEditLotAtRound,
	endRun,
	overwriteFile,
	recordReviewerFixEnd,
	refreezeEntry,
	replaceLedger,
	startFixer,
	startStep,
	stripEndFields,
	ledgerEntriesOf,
} from '../../test/frozen-edit-lot.ts'
import { eventsOf, recordWalkUpTo, station, writeStart } from '../../test/lot-station-workspace.ts'
import { RAW_START_ID } from '../../test/runner-attestation.constants.ts'
import { judgingStation, rawRunnerStart } from '../../test/runner-attestation.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { rawEndLines, rawEventLines, recordAnchorEndOf } from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { AnchorVerdict } from '../../test/frozen-edit-lot.types.ts'
import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A file the refusal lists: the state the freeze had at the anchor end and the path. */
type ListedFile = { state: 'frozen' | 'open'; file: string }

/** A station that writes both kinds, ending over a test edit: what its frozen check lets through. */
type FixerRow = { name: string; edit: (lot: StationLot) => void }

type Row = {
	name: string
	/** What the test review before the walk's next station said. */
	anchor: AnchorVerdict
	/** The station that runs after the anchor end. */
	station: 'implementer' | 'test-writer'
	/** The changes made while the station is open. */
	edit: (lot: StationLot) => void
	/** The files the refusal lists; undefined when the end is written. */
	refused?: ListedFile[]
}

const FROZEN_A = 'src/a.test.ts'
const FROZEN_B = 'src/b.test.ts'
const HELPER = 'test/helper.ts'
const OPEN_C = 'src/c.test.ts'
const NEVER_NAMED = 'src/never-named.test.ts'

function rewrite(params: { lot: StationLot; file: string }): void {
	overwriteFile({
		lot: params.lot,
		file: params.file,
		text: FROZEN_EDIT_REWRITE,
	})
}

/** The lines the refusal prints: the head naming the anchor end, one line per file, the route. */
function refusalOf(params: { lot: StationLot; station: string; files: ListedFile[] }): string {
	const [anchor] = rawEndLines({ lot: params.lot }).slice(-1)
	return [
		`lot station: the ${params.station} station of ${params.lot.name} cannot end: test code a red froze or left open changed after the end of run ${String(anchor?.run)} (${String(anchor?.at)}), with no test-writer station open:`,
		...params.files.map((each) => `  ${each.state}: ${each.file}`),
		`route: (an uncommitted merge resolution: commit the merge first) undo each edit (a file reads as it was with \`git show ${String(anchor?.stateTree)}:<file>\`), end this station again; to change a frozen test, run a test-writer station with \`lot revised\``,
	].join('\n')
}

/** How many entries the lot's worktree ledger holds. */
function ledgerCount(lot: StationLot): number {
	const ledger = readLedger(lot.worktree)
	if ('failure' in ledger) throw new Error(ledger.failure)
	return ledger.entries.length
}

const rows: Row[] = [
	{
		name: 'E1: 0731: two frozen test files rewritten (tokens differ) beside a production edit, implementer end -> refused (head: no test-writer station open), both files frozen',
		anchor: 'approve',
		station: 'implementer',
		edit: (lot) => {
			rewrite({ lot, file: FROZEN_A })
			rewrite({ lot, file: FROZEN_B })
			overwriteFile({ lot, file: 'src/a.ts', text: 'export const a = 2\n' })
		},
		refused: [
			{ state: 'frozen', file: FROZEN_A },
			{ state: 'frozen', file: FROZEN_B },
		],
	},
	{
		name: 'E2: E1, src/a.test.ts put back to the freeze bytes, implementer end -> written',
		anchor: 'approve',
		station: 'implementer',
		edit: (lot) => {
			rewrite({ lot, file: FROZEN_A })
			overwriteFile({
				lot,
				file: FROZEN_A,
				text: "import { a } from './a.ts'\nvoid a\n",
			})
		},
	},
	{
		name: 'E3: 0742: a frozen file edited and re-frozen by a plain red, implementer end -> refused (head: no test-writer station open), frozen as of the end before',
		anchor: 'approve',
		station: 'implementer',
		edit: (lot) => {
			rewrite({ lot, file: FROZEN_A })
			appendLedger({
				lot,
				entries: [refreezeEntry({ lot, files: [FROZEN_A] })],
			})
		},
		refused: [{ state: 'frozen', file: FROZEN_A }],
	},
	{
		name: 'E4: a frozen file edited inside a test-writer station, test-writer end -> written',
		anchor: 'back',
		station: 'test-writer',
		edit: (lot) => rewrite({ lot, file: FROZEN_A }),
	},
	{
		name: 'E5: a frozen helper edited, implementer end -> refused (head: no test-writer station open), helper frozen',
		anchor: 'approve',
		station: 'implementer',
		edit: (lot) =>
			overwriteFile({
				lot,
				file: HELPER,
				text: "export const helper = 'other'\n",
			}),
		refused: [{ state: 'frozen', file: HELPER }],
	},
	{
		name: 'E6: a test file a red left open edited, implementer end -> refused (head: no test-writer station open), open',
		anchor: 'approve',
		station: 'implementer',
		edit: (lot) => rewrite({ lot, file: OPEN_C }),
		refused: [{ state: 'open', file: OPEN_C }],
	},
	{
		name: 'E8: production edits only, implementer end -> written',
		anchor: 'approve',
		station: 'implementer',
		edit: (lot) => overwriteFile({ lot, file: 'src/a.ts', text: 'export const a = 3\n' }),
	},
]

const fixerRows: FixerRow[] = [
	{
		name: 'E2b: both frozen files rewritten with whitespace only (tokens equal the freeze) beside a production edit, fixer end -> written',
		edit: (lot) => {
			overwriteFile({
				lot,
				file: FROZEN_A,
				text: "import { a } from './a.ts'\n\n\nvoid a\n\n",
			})
			overwriteFile({
				lot,
				file: FROZEN_B,
				text: "import { a } from './a.ts'\n\nvoid a\n\nvoid 'b'\n\n",
			})
			overwriteFile({ lot, file: 'src/a.ts', text: 'export const a = 2\n' })
		},
	},
	{
		name: 'E7: a test file the ledger never named, new, fixer end -> written',
		edit: (lot) => {
			rewrite({ lot, file: NEVER_NAMED })
			writeFiles({
				root: lot.worktree,
				files: { 'src/never.test.ts': 'export {}\n' },
			})
		},
	},
	{
		name: 'E9: E1 edit, the anchor end has no ledgerEntries, fixer end -> written (end from before this lot)',
		edit: (lot) => {
			stripEndFields({ lot, fields: ['ledgerEntries'] })
			rewrite({ lot, file: FROZEN_A })
		},
	},
]

/** The frozen test rewritten under a ledger that is not the one the anchor end read. */
const otherLedgerRows: Row[] = [
	{
		name: 'E10: E1 edit, the ledger replaced by a shorter one that still freezes the file at its old hash, implementer end -> refused as another ledger, the file named',
		anchor: 'approve',
		station: 'implementer',
		edit: (lot) => {
			const [first] = ledgerEntriesOf({ lot })
			rewrite({ lot, file: FROZEN_A })
			replaceLedger({ lot, entries: first === undefined ? [] : [first] })
		},
	},
	{
		name: 'E10b: E1 edit, the ledger replaced by a fresh one grown past the anchor count (another tail), implementer end -> refused as another ledger, the file named',
		anchor: 'approve',
		station: 'implementer',
		edit: (lot) => {
			const [first, second] = ledgerEntriesOf({ lot })
			rewrite({ lot, file: FROZEN_A })
			const fresh = { ...second, at: '2026-02-01T00:00:00.000Z' }
			replaceLedger({
				lot,
				entries: [first, fresh, refreezeEntry({ lot, files: [] })].filter(
					(each) => each !== undefined,
				),
			})
		},
	},
]

/** The lines of the refusal over another ledger: the head naming the anchor end, the changed file, the route. */
function otherLedgerRefusalOf(params: { lot: StationLot; station: string }): string {
	const [anchor] = rawEndLines({ lot: params.lot }).slice(-1)
	return [
		`lot station: the ${params.station} station of ${params.lot.name} cannot end: the tdd ledger is not the one the end of run ${String(anchor?.run)} (${String(anchor?.at)}) read, and test code changed after that end, with no test-writer station open:`,
		`  changed: ${FROZEN_A}`,
		`route: put that ledger back, or undo each edit (a file reads as it was with \`git show ${String(anchor?.stateTree)}:<file>\`; one it does not hold is new: take it out), end this station again; to keep an edit, undo it, end this station, then make it again in a test-writer station`,
	].join('\n')
}

const refusedRows = rows.filter((row) => row.refused !== undefined)
const writtenRows = rows.filter((row) => row.refused === undefined)

/** The Given of a row: the lot, the anchor end with its verdict, the station started, the edit; the end's answer and what it wrote. */
function endAfter(row: Row): {
	lot: StationLot
	answered: ReturnType<typeof endRun>
	written: number
} {
	const lot = createFrozenEditLot()
	recordAnchorEndOf({ lot, verdict: row.anchor })
	const run = startStep({ lot, name: row.station })
	row.edit(lot)
	const before = eventsOf(lot).length
	const answered = endRun({ lot, name: row.station, run, words: [] })
	return { lot, answered, written: eventsOf(lot).length - before }
}

/** A fixer's start after what the walk recorded, the edit, its end's answer and what it wrote. */
function fixerEndAfter(params: { lot: StationLot; edit: FixerRow['edit'] }): {
	answered: ReturnType<typeof endRun>
	written: number
} {
	const { lot } = params
	const run = writeStart({ lot, station: 'fixer', key: { round: 1 } })
	params.edit(lot)
	const before = eventsOf(lot).length
	const answered = endRun({
		lot,
		name: 'fixer',
		run,
		words: ['--verdict', 'fixed'],
	})
	return { answered, written: eventsOf(lot).length - before }
}

/** The lines this lot's check adds under the frozen refusal for a test file that refusal does not name. */
function addedLinesOf(params: { lot: StationLot; run: string; file: string }): string {
	const { lot, run, file } = params
	const [start] = rawEventLines({ lot }).filter((line) => line.run === run)
	const tree = String(start?.stateTree)
	return [
		`lot station: the implementer station of ${lot.name} wrote files it may not write since its start (run ${run}, tree ${tree}):`,
		`  test ${file}`,
		`route: test code is the test-writer's: undo the change (\`git show ${tree}:./<file>\`; a new file moves out), end this station and start the test-writer`,
		'files a merge brought in are not yours to undo: go back to before that merge, end this station, then merge between stations',
		"a file the gate's own generators wrote is not counted; a gate still running may have written one: wait for its end, then run this call again",
	].join('\n')
}

describe(
	'lot station end: a frozen test file edited since the last end (FRZ-W)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(refusedRows)('$name', (row) => {
			const { lot, answered, written } = endAfter(row)

			expect({
				exitCode: answered.exitCode,
				output: answered.output,
				written,
			}).toEqual({
				exitCode: 2,
				output: refusalOf({
					lot,
					station: row.station,
					files: row.refused ?? [],
				}),
				written: 0,
			})
		})

		it.each(otherLedgerRows)('$name', (row) => {
			const { lot, answered, written } = endAfter(row)

			expect({
				exitCode: answered.exitCode,
				output: answered.output,
				written,
			}).toEqual({
				exitCode: 2,
				output: otherLedgerRefusalOf({ lot, station: row.station }),
				written: 0,
			})
		})

		it.each(fixerRows)('$name', (row) => {
			const lot = createFrozenEditLot()
			recordAnchorEndOf({ lot, verdict: 'approve' })

			const { answered, written } = fixerEndAfter({ lot, edit: row.edit })
			const [end] = rawEndLines({ lot }).slice(-1)

			expect({
				exitCode: answered.exitCode,
				written,
				ledgerEntries: end?.ledgerEntries,
			}).toEqual({
				exitCode: 0,
				written: 1,
				ledgerEntries: ledgerCount(lot),
			})
		})

		it('E10 order: frozen first, the rest added', () => {
			const lot = createFrozenEditLot()
			recordAnchorEndOf({ lot, verdict: 'approve' })
			const run = startStep({ lot, name: 'implementer' })
			rewrite({ lot, file: FROZEN_A })
			writeFiles({
				root: lot.worktree,
				files: { 'src/never.test.ts': 'export {}\n' },
			})
			const before = eventsOf(lot).length
			const frozen = refusalOf({
				lot,
				station: 'implementer',
				files: [{ state: 'frozen', file: FROZEN_A }],
			})

			const answered = endRun({ lot, name: 'implementer', run, words: [] })

			expect({
				exitCode: answered.exitCode,
				output: answered.output,
				written: eventsOf(lot).length - before,
			}).toEqual({
				exitCode: 2,
				output: `${frozen}\n${addedLinesOf({ lot, run, file: 'src/never.test.ts' })}`,
				written: 0,
			})
		})

		it.each(writtenRows)('$name', (row) => {
			const { lot, answered, written } = endAfter(row)
			const [end] = rawEndLines({ lot }).slice(-1)

			expect({
				exitCode: answered.exitCode,
				written,
				ledgerEntries: end?.ledgerEntries,
			}).toEqual({
				exitCode: 0,
				written: 1,
				ledgerEntries: ledgerCount(lot),
			})
		})
	},
)

describe(
	'lot station end: the stations around a test-writer (FRZ-W)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		/** The legitimate flow up to the implementer: a test review back, a test-writer edits and re-freezes a frozen file, its end, a test review approve, the implementer started. */
		function legitimateFlow(): { lot: StationLot; run: string } {
			const lot = createFrozenEditLot()
			recordAnchorEndOf({ lot, verdict: 'back' })
			const writer = startStep({ lot, name: 'test-writer' })
			rewrite({ lot, file: FROZEN_A })
			appendLedger({
				lot,
				entries: [refreezeEntry({ lot, files: [FROZEN_A] })],
			})
			endRun({ lot, name: 'test-writer', run: writer, words: [] })
			recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
			recordAnchorEndOf({ lot, verdict: 'approve' })
			return { lot, run: startStep({ lot, name: 'implementer' }) }
		}

		it('E13: the legitimate flow, the implementer ends having changed nothing -> written (the freeze as of the last end holds the new bytes)', () => {
			const { lot, run } = legitimateFlow()

			const answered = endRun({ lot, name: 'implementer', run, words: [] })
			const [end] = rawEndLines({ lot }).slice(-1)

			expect({
				exitCode: answered.exitCode,
				ledgerEntries: end?.ledgerEntries,
			}).toEqual({
				exitCode: 0,
				ledgerEntries: ledgerCount(lot),
			})
		})

		it('E14: E13, then the implementer rewrites the re-frozen file -> refused (head: no test-writer station open), frozen as read at the last end', () => {
			const { lot, run } = legitimateFlow()
			overwriteFile({ lot, file: FROZEN_A, text: 'export {}\n' })

			const answered = endRun({ lot, name: 'implementer', run, words: [] })

			expect({ exitCode: answered.exitCode, output: answered.output }).toEqual({
				exitCode: 2,
				output: refusalOf({
					lot,
					station: 'implementer',
					files: [{ state: 'frozen', file: FROZEN_A }],
				}),
			})
		})

		it("E15: an implementer open, a frozen file rewritten, a test-writer end naming the implementer's run -> refused for the station of that run, nothing written", () => {
			const lot = createFrozenEditLot()
			recordAnchorEndOf({ lot, verdict: 'approve' })
			const run = startStep({ lot, name: 'implementer' })
			rewrite({ lot, file: FROZEN_A })
			const before = eventsOf(lot).length

			const answered = station(lot, ['end', 'test-writer', '--run', run])

			expect({
				exitCode: answered.exitCode,
				namesStation: answered.output.includes(
					`--run ${run} is the start ${run} of station implementer`,
				),
				written: eventsOf(lot).length - before,
			}).toEqual({ exitCode: 2, namesStation: true, written: 0 })
		})

		it('E15b: E15, then the implementer ends with the file still rewritten -> refused (the refused end left no mark; head: no test-writer station open)', () => {
			const lot = createFrozenEditLot()
			recordAnchorEndOf({ lot, verdict: 'approve' })
			const run = startStep({ lot, name: 'implementer' })
			rewrite({ lot, file: FROZEN_A })
			station(lot, ['end', 'test-writer', '--run', run])
			const before = eventsOf(lot).length

			const answered = endRun({ lot, name: 'implementer', run, words: [] })

			expect({
				exitCode: answered.exitCode,
				output: answered.output,
				written: eventsOf(lot).length - before,
			}).toEqual({
				exitCode: 2,
				output: refusalOf({
					lot,
					station: 'implementer',
					files: [{ state: 'frozen', file: FROZEN_A }],
				}),
				written: 0,
			})
		})

		it('E12: the E1 edit, a repeated --event end of a recorded end -> already, no check, no second event', () => {
			const lot = createFrozenEditLot()
			recordAnchorEndOf({ lot, verdict: 'approve' })
			const run = startStep({ lot, name: 'implementer' })
			const words = ['--event', 'frozen-edit-end']
			const first = endRun({ lot, name: 'implementer', run, words })
			const [recorded] = rawEndLines({ lot }).slice(-1)
			rewrite({ lot, file: FROZEN_A })
			const before = eventsOf(lot).length

			const repeated = endRun({ lot, name: 'implementer', run, words })

			expect({
				first: first.exitCode,
				ledgerEntries: recorded?.ledgerEntries,
				repeated: { exitCode: repeated.exitCode, output: repeated.output },
				written: eventsOf(lot).length - before,
			}).toEqual({
				first: 0,
				ledgerEntries: ledgerCount(lot),
				repeated: {
					exitCode: 0,
					output: `lot station: ${lot.name} implementer end: already recorded, run ${run}`,
				},
				written: 0,
			})
		})

		it('E3r: 0742 on a read-only station: a test-reviewer open, a frozen file edited and re-frozen, its end -> refused (head: no test-writer station open) (no station list)', () => {
			const lot = createFrozenEditLot()
			recordAnchorEndOf({ lot, verdict: 'back' })
			rawRunnerStart({ lot })
			rewrite({ lot, file: FROZEN_A })
			appendLedger({
				lot,
				entries: [refreezeEntry({ lot, files: [FROZEN_A] })],
			})
			const before = eventsOf(lot).length

			const answered = judgingStation({
				lot,
				words: ['end', 'test-reviewer', '--run', RAW_START_ID, '--verdict', 'approve'],
			})

			expect({
				exitCode: answered.exitCode,
				output: answered.output,
				written: eventsOf(lot).length - before,
			}).toEqual({
				exitCode: 2,
				output: refusalOf({
					lot,
					station: 'test-reviewer',
					files: [{ state: 'frozen', file: FROZEN_A }],
				}),
				written: 0,
			})
		})

		it('E3b: a fixer open (a review round asked a fix), a frozen file edited, fixer end -> refused (head: no test-writer station open) (a fixer writes no frozen test)', () => {
			const lot = createFrozenEditLotAtRound({ round: 1 })
			recordReviewerFixEnd({ lot, round: 1 })
			const run = startFixer({ lot, round: 1 })
			rewrite({ lot, file: FROZEN_A })

			const answered = endRun({
				lot,
				name: 'fixer',
				run,
				words: ['--verdict', 'fixed'],
			})

			expect({ exitCode: answered.exitCode, output: answered.output }).toEqual({
				exitCode: 2,
				output: refusalOf({
					lot,
					station: 'fixer',
					files: [{ state: 'frozen', file: FROZEN_A }],
				}),
			})
		})

		it('E16: a read-only station open, a test-writer started, a frozen file edited under lot revised, the read-only end -> written (the writer is open)', () => {
			const lot = createFrozenEditLot()
			recordAnchorEndOf({ lot, verdict: 'back' })
			rawRunnerStart({ lot })
			startStep({ lot, name: 'test-writer' })
			rewrite({ lot, file: FROZEN_A })

			const answered = judgingStation({
				lot,
				words: ['end', 'test-reviewer', '--run', RAW_START_ID, '--verdict', 'approve'],
			})
			const [end] = rawEndLines({ lot }).slice(-1)

			expect({
				exitCode: answered.exitCode,
				ledgerEntries: end?.ledgerEntries,
			}).toEqual({
				exitCode: 0,
				ledgerEntries: ledgerCount(lot),
			})
		})

		it('E11: the E1 edit, the last end a raw walk end with no stateTree, fixer end -> written (no anchor)', () => {
			const lot = createFrozenEditLot()
			recordWalkUpTo({ lot, station: 'implementer', step: 1 })

			const { answered } = fixerEndAfter({
				lot,
				edit: (given) => rewrite({ lot: given, file: FROZEN_A }),
			})
			const [end] = rawEndLines({ lot }).slice(-1)

			expect({
				exitCode: answered.exitCode,
				ledgerEntries: end?.ledgerEntries,
			}).toEqual({
				exitCode: 0,
				ledgerEntries: ledgerCount(lot),
			})
		})
	},
)
