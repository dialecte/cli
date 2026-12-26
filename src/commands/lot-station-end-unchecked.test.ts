/**
 * `lot station end` when half or none of the comparison with the last end is left: the other half judges the change; when
 * neither can, or the ledger is not the one that end read, the end is written with one `!` line saying what was not
 * checked and why, and its event records the reason.
 */
import { appendFileSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'

import { FROZEN_EDIT_REWRITE } from '../../test/frozen-edit-lot.constants.ts'
import {
	createFrozenEditLot,
	endRun,
	overwriteFile,
	refreezeEntry,
	replaceLedger,
	startStep,
	stripEndFields,
} from '../../test/frozen-edit-lot.ts'
import {
	eventsOf,
	looseObjectOf,
	recordWalkUpTo,
	stationOfGoneWorktree,
	writeStart,
} from '../../test/lot-station-workspace.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import {
	anchorEndInLinked,
	createLinkedTreeLot,
	rawEndLines,
	recordAnchorEnd,
	recordAnchorEndOf,
} from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { ledgerPath } from '../lib/tdd/tdd-files.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOT_CHECKED = '! lot station: not checked: whether frozen test code changed before this end: '
const FROM_THIS_END = '; later checks start from this end'
const FROZEN = 'src/a.test.ts'
const FROZEN_BYTES = "import { a } from './a.ts'\nvoid a\n"
const DAMAGED = '1 line(s) of events.jsonl cannot be read, one of them may be the last end'

type Ended = {
	exitCode: number
	/** The `!` lines of the answer. */
	marked: string[]
	written: number
	/** What the lot's last event records as not checked. */
	unchecked: unknown
}

function uncheckedOfLast(lot: StationLot): unknown {
	return (eventsOf(lot).at(-1) as unknown as { unchecked?: unknown }).unchecked
}

/** The end of the run of `name`, what it answered and what it wrote. */
function endOf(params: {
	lot: StationLot
	name: string
	run: string
	words?: string[]
}): Ended & { output: string } {
	const before = eventsOf(params.lot).length
	const answered = endRun({ ...params, words: params.words ?? [] })
	return {
		exitCode: answered.exitCode,
		output: answered.output,
		marked: answered.output.split('\n').filter((line) => line.startsWith('!')),
		written: eventsOf(params.lot).length - before,
		unchecked: uncheckedOfLast(params.lot),
	}
}

/** What an end that goes on with `reason` answers and records. */
function namedEnd(reason: string): Ended {
	return {
		exitCode: 0,
		marked: [`${NOT_CHECKED}${reason}${FROM_THIS_END}`],
		written: 1,
		unchecked: reason,
	}
}

const SILENT_END: Ended = {
	exitCode: 0,
	marked: [],
	written: 1,
	unchecked: undefined,
}

function seenOf(ended: Ended): Ended {
	const { exitCode, marked, written, unchecked } = ended
	return { exitCode, marked, written, unchecked }
}

/** The run and time of the lot's last end, as the reasons name it. */
function lastEndOf(lot: StationLot): { run: string; at: string; name: string } {
	const end = rawEndLines({ lot }).at(-1)
	return {
		run: String(end?.run),
		at: String(end?.at),
		name: `the end of run ${end?.run} (${end?.at})`,
	}
}

function otherLedgerReason(lot: StationLot): string {
	return `the tdd ledger is not the one ${lastEndOf(lot).name} read`
}

function rewrite(lot: StationLot): void {
	overwriteFile({ lot, file: FROZEN, text: FROZEN_EDIT_REWRITE })
}

function undo(lot: StationLot): void {
	overwriteFile({ lot, file: FROZEN, text: FROZEN_BYTES })
}

/** A frozen-edit lot whose last end, a test review's, holds a tree that is not HEAD's (`src/a.ts` changed before it). */
function anchoredLot(): StationLot {
	const lot = createFrozenEditLot()
	overwriteFile({ lot, file: 'src/a.ts', text: 'export const a = 2\n' })
	recordAnchorEnd({ lot })
	return lot
}

/** `anchoredLot` with an implementer running. */
function implementerLot(): { lot: StationLot; run: string } {
	const lot = anchoredLot()
	return { lot, run: startStep({ lot, name: 'implementer' }) }
}

/** A fixer's start: it writes both kinds, so a test rewrite in it is judged by the frozen check alone. */
function startFixerRun(lot: StationLot): string {
	return writeStart({ lot, station: 'fixer', key: { round: 1 } })
}

/** `anchoredLot` with a fixer running. */
function fixerLot(): { lot: StationLot; run: string } {
	const lot = anchoredLot()
	return { lot, run: startFixerRun(lot) }
}

const FIXED = ['--verdict', 'fixed']

/** The `!` line of the check of what the station may write. */
function ownLine(params: { lot: StationLot; station: string; reason: string }): string {
	const { lot, station, reason } = params
	return `! lot station: not checked: whether the ${station} station of ${lot.name} wrote only what it may: ${reason}`
}

/** `namedEnd` with the line of the check of what the station may write under the frozen check's. */
function bothNamedEnd(params: { lot: StationLot; station: string; reason: string }): Ended {
	const ended = namedEnd(params.reason)
	const own = ownLine({ lot: params.lot, station: params.station, reason: params.reason })
	return { ...ended, marked: [...ended.marked, own] }
}

function removeEndTree(lot: StationLot): void {
	const tree = String(rawEndLines({ lot }).at(-1)?.stateTree)
	rmSync(looseObjectOf({ root: lot.worktree, revision: tree }))
}

/** A ledger of one entry naming another test than the edited one. */
function swapLedger(lot: StationLot): void {
	replaceLedger({
		lot,
		entries: [refreezeEntry({ lot, files: ['src/b.test.ts'] })],
	})
}

/** The lot's ledger moved aside: nothing is in its place. */
function moveLedgerAside(lot: StationLot): () => void {
	const path = ledgerPath(lot.worktree)
	renameSync(path, `${path}.aside`)
	return () => renameSync(`${path}.aside`, path)
}

/** The lines a refusal prints when the ledger is another one and test code changed. */
function otherLedgerRefusal(lot: StationLot): string {
	const end = rawEndLines({ lot }).at(-1)
	return [
		`lot station: the implementer station of ${lot.name} cannot end: the tdd ledger is not the one ${lastEndOf(lot).name} read, and test code changed after that end, with no test-writer station open:`,
		`  changed: ${FROZEN}`,
		`route: put that ledger back, or undo each edit (a file reads as it was with \`git show ${String(end?.stateTree)}:<file>\`; one it does not hold is new: take it out), end this station again; to keep an edit, undo it, end this station, then make it again in a test-writer station`,
	].join('\n')
}

const ROUTE_NO_TREE =
	'route: put each file back to the bytes its red froze (`git show HEAD:<file>` when they are committed), end this station again; when nobody holds those bytes, move the tdd ledger aside, end this station again (it goes on, and records that it was not checked), then put the ledger back'

describe(
	'lot station end: half or none of the comparison with the last end is left',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it("an older cli's last end (no tree, no ledger count), a frozen test edited -> written, the missing tree named and recorded", () => {
			const { lot, run } = fixerLot()
			stripEndFields({
				lot,
				fields: ['stateTree', 'ledgerEntries', 'ledgerTail'],
			})
			const reason = `${lastEndOf(lot).name} recorded no tree`
			rewrite(lot)

			const ended = endOf({ lot, name: 'fixer', run, words: FIXED })

			expect(seenOf(ended)).toEqual(namedEnd(reason))
		})

		it('the last end recorded no ledger count, a frozen test and a production file edited -> written, the test file named and recorded', () => {
			const { lot, run } = fixerLot()
			stripEndFields({ lot, fields: ['ledgerEntries', 'ledgerTail'] })
			const reason = `${lastEndOf(lot).name} recorded no ledger count; test code changed after it: ${FROZEN}`
			rewrite(lot)
			overwriteFile({ lot, file: 'src/a.ts', text: 'export const a = 3\n' })

			const ended = endOf({ lot, name: 'fixer', run, words: FIXED })

			expect(seenOf(ended)).toEqual(namedEnd(reason))
		})

		it('the last end recorded no ledger count, seven test files changed -> five named, then the count of the rest', () => {
			const { lot, run } = fixerLot()
			stripEndFields({ lot, fields: ['ledgerEntries', 'ledgerTail'] })
			const head = `${lastEndOf(lot).name} recorded no ledger count; test code changed after it: `
			const named = [
				'src/a.test.ts',
				'src/b.test.ts',
				'src/c.test.ts',
				'src/d.test.ts',
				'src/e.test.ts',
			]
			const rest = ['src/never-named.test.ts', 'test/helper.ts']
			writeFiles({
				root: lot.worktree,
				files: Object.fromEntries([...named, ...rest].map((file) => [file, FROZEN_EDIT_REWRITE])),
			})

			const ended = endOf({ lot, name: 'fixer', run, words: FIXED })

			const reason = `${head}${named.join(', ')}, and 2 more`
			expect(seenOf(ended)).toEqual(namedEnd(reason))
		})

		// guard: green at the base too
		it('the last end recorded no ledger count and nothing changed -> written, no `!` line and no field', () => {
			const { lot, run } = implementerLot()
			stripEndFields({ lot, fields: ['ledgerEntries', 'ledgerTail'] })

			const ended = endOf({ lot, name: 'implementer', run })

			expect(seenOf(ended)).toEqual(SILENT_END)
		})

		it('another ledger and the edit undone -> written, the other ledger named and recorded', () => {
			const { lot, run } = implementerLot()
			const reason = otherLedgerReason(lot)
			rewrite(lot)
			swapLedger(lot)
			undo(lot)

			const ended = endOf({ lot, name: 'implementer', run })

			expect(seenOf(ended)).toEqual(namedEnd(reason))
		})

		it('the ledger moved aside for one end, put back, a frozen test edited in the next station -> the first end named, the second refused as another ledger', () => {
			const { lot, run } = implementerLot()
			const firstReason = otherLedgerReason(lot)
			const putBack = moveLedgerAside(lot)
			const first = endOf({ lot, name: 'implementer', run })
			putBack()
			const next = startStep({ lot, name: 'implementer' })
			rewrite(lot)
			const refusal = otherLedgerRefusal(lot)

			const second = endOf({ lot, name: 'implementer', run: next })

			expect({
				first: seenOf(first),
				second: {
					exitCode: second.exitCode,
					output: second.output,
					written: second.written,
				},
			}).toEqual({
				first: namedEnd(firstReason),
				second: { exitCode: 2, output: refusal, written: 0 },
			})
		})

		it('the tree object removed and a frozen test edited -> refused by the ledger; the edit undone -> written, nothing said', () => {
			const { lot, run } = implementerLot()
			removeEndTree(lot)
			rewrite(lot)
			const end = lastEndOf(lot)
			const refusal = [
				`lot station: the implementer station of ${lot.name} cannot end: test code a red froze or left open changed after the end of run ${end.run} (${end.at}), with no test-writer station open:`,
				`  frozen: ${FROZEN}`,
				ROUTE_NO_TREE,
			].join('\n')

			const edited = endOf({ lot, name: 'implementer', run })
			undo(lot)
			const undone = endOf({ lot, name: 'implementer', run })

			expect({
				edited: {
					exitCode: edited.exitCode,
					output: edited.output,
					written: edited.written,
				},
				undone: seenOf(undone),
			}).toEqual({
				edited: { exitCode: 2, output: refusal, written: 0 },
				undone: SILENT_END,
			})
		})

		it('the tree object removed, the ledger moved aside, a frozen test edited -> written, both losses named and recorded', () => {
			const { lot, run } = fixerLot()
			const reason = `git no longer holds the tree of ${lastEndOf(lot).name}, and the tdd ledger is not the one that end read`
			removeEndTree(lot)
			moveLedgerAside(lot)
			rewrite(lot)

			const ended = endOf({ lot, name: 'fixer', run, words: FIXED })

			expect(seenOf(ended)).toEqual(namedEnd(reason))
		})

		it('the worktree folder gone -> written, that named and recorded', () => {
			const lot = createLinkedTreeLot()
			anchorEndInLinked({ lot })
			// the start from the linked worktree itself: its `.git` is a file the workplace helper cannot make
			const started = runLot({
				cwd: lot.worktree,
				argv: ['station', lot.name, 'start', 'implementer', '--step', '1'],
			})
			const run = String(/--run (\S+)/.exec(started.output)?.[1])
			rmSync(lot.worktree, { recursive: true, force: true })
			const before = eventsOf(lot).length

			const answered = stationOfGoneWorktree({
				lot,
				words: ['end', 'implementer', '--run', run],
			})

			expect({
				exitCode: answered.exitCode,
				marked: answered.output.split('\n').filter((line) => line.startsWith('!')),
				written: eventsOf(lot).length - before,
				unchecked: uncheckedOfLast(lot),
			}).toEqual(
				bothNamedEnd({
					lot,
					station: 'implementer',
					reason: 'the worktree is gone',
				}),
			)
		})

		it('the last end recorded no ledger count, a frozen test edited, the end with --json -> `unchecked` holds the reason', () => {
			const { lot, run } = fixerLot()
			stripEndFields({ lot, fields: ['ledgerEntries', 'ledgerTail'] })
			const reason = `${lastEndOf(lot).name} recorded no ledger count; test code changed after it: ${FROZEN}`
			rewrite(lot)

			const answered = endRun({
				lot,
				name: 'fixer',
				run,
				words: [...FIXED, '--json'],
			})

			expect({
				exitCode: answered.exitCode,
				unchecked: (JSON.parse(answered.output) as { unchecked?: unknown }).unchecked,
				recorded: uncheckedOfLast(lot),
			}).toEqual({ exitCode: 0, unchecked: reason, recorded: reason })
		})

		it('the worktree folder gone with a test-writer station open, its end -> written, one `!` line and the field', () => {
			const lot = createLinkedTreeLot()
			anchorEndInLinked({ lot })
			const run = writeStart({ lot, station: 'test-writer', key: { step: 1 } })
			rmSync(lot.worktree, { recursive: true, force: true })
			const before = eventsOf(lot).length

			const answered = stationOfGoneWorktree({
				lot,
				words: ['end', 'test-writer', '--run', run],
			})

			expect({
				exitCode: answered.exitCode,
				marked: answered.output.split('\n').filter((line) => line.startsWith('!')),
				written: eventsOf(lot).length - before,
				unchecked: uncheckedOfLast(lot),
			}).toEqual({
				exitCode: 0,
				marked: [ownLine({ lot, station: 'test-writer', reason: 'the worktree is gone' })],
				written: 1,
				unchecked: 'the worktree is gone',
			})
		})

		it('three ends around a swapped ledger: the one that met the swap and the one that met the real ledger again are recorded', () => {
			const { lot, run } = implementerLot()
			const real = readFileSync(ledgerPath(lot.worktree), 'utf8')
			const swapReason = otherLedgerReason(lot)
			swapLedger(lot)
			const swapped = endOf({ lot, name: 'implementer', run })
			const second = startFixerRun(lot)
			rewrite(lot)
			const middle = endOf({ lot, name: 'fixer', run: second, words: FIXED })
			const third = startStep({ lot, name: 'implementer' })
			const backReason = otherLedgerReason(lot)
			writeFileSync(ledgerPath(lot.worktree), real)

			const back = endOf({ lot, name: 'implementer', run: third })

			expect([seenOf(swapped), seenOf(middle), seenOf(back)]).toEqual([
				namedEnd(swapReason),
				SILENT_END,
				namedEnd(backReason),
			])
		})

		it('a test-writer running and a damaged line in events.jsonl, its own end -> written, the damage named and recorded', () => {
			const lot = createFrozenEditLot()
			recordAnchorEndOf({ lot, verdict: 'back' })
			const run = startStep({ lot, name: 'test-writer' })
			appendFileSync(lot.eventsFile, 'not an event\n')

			const ended = endOf({ lot, name: 'test-writer', run })

			expect(seenOf(ended)).toEqual(bothNamedEnd({ lot, station: 'test-writer', reason: DAMAGED }))
		})

		it('a ledger swapped at a test-writer end, an edit in a fixer station, the real ledger back at the next test-writer end -> both test-writer ends recorded', () => {
			const lot = createFrozenEditLot()
			recordAnchorEndOf({ lot, verdict: 'back' })
			const real = readFileSync(ledgerPath(lot.worktree), 'utf8')
			const writer = startStep({ lot, name: 'test-writer' })
			const swapReason = otherLedgerReason(lot)
			swapLedger(lot)
			const swapped = endOf({ lot, name: 'test-writer', run: writer })
			// the walk's checks between the writer and its review
			recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
			const reviewer = startStep({ lot, name: 'test-reviewer' })
			const reviewed = endOf({
				lot,
				name: 'test-reviewer',
				run: reviewer,
				words: ['--verdict', 'approve'],
			})
			const fixer = startFixerRun(lot)
			rewrite(lot)
			const fixed = endOf({ lot, name: 'fixer', run: fixer, words: FIXED })
			const again = startStep({ lot, name: 'test-writer' })
			const backReason = otherLedgerReason(lot)
			writeFileSync(ledgerPath(lot.worktree), real)

			const back = endOf({ lot, name: 'test-writer', run: again })

			expect([swapped, reviewed, fixed, back].map(seenOf)).toEqual([
				namedEnd(swapReason),
				SILENT_END,
				SILENT_END,
				namedEnd(backReason),
			])
		})
	},
)
