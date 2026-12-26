/**
 * `lot station end` when a read it needs fails, of the state it hands over or of the comparison with the last end: the
 * end is refused naming the read and the route, nothing written, so the comparison point does not move and the edit is
 * still refused once the read is repaired. A start over a damaged object is refused the same way.
 */
import { chmodSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { FROZEN_EDIT_REWRITE } from '../../test/frozen-edit-lot.constants.ts'
import {
	createFrozenEditLot,
	endRun,
	overwriteFile,
	startStep,
	stripEndFields,
} from '../../test/frozen-edit-lot.ts'
import {
	damageObject,
	eventsOf,
	looseObjectOf,
	moveLineOf,
	station,
	writeStart,
} from '../../test/lot-station-workspace.ts'
import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import {
	createStationTreeLot,
	rawEndLines,
	recordAnchorEnd,
	recordAnchorEndOf,
} from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { ledgerPath } from '../lib/tdd/tdd-files.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const FROZEN = 'src/a.test.ts'
const END_ROUTE = 'route: repair what that line names, then end this station again'
const PERMISSION_LINE =
	'git may not read what it names: restore the permissions, then run the call again'
const START_ROUTE = 'route: repair what that line names, then run this start again'

type Running = { lot: StationLot; run: string; name: string }

function unreadStateHead(running: { lot: StationLot; name: string }): string {
	return `lot station: the ${running.name} station of ${running.lot.name} cannot end: the state it hands over cannot be read: `
}

function unknownFrozenHead(running: { lot: StationLot; name: string }): string {
	return `lot station: the ${running.name} station of ${running.lot.name} cannot end: whether frozen test code changed is not known: `
}

function rewrite(lot: StationLot, text = FROZEN_EDIT_REWRITE): void {
	overwriteFile({ lot, file: FROZEN, text })
}

/** A frozen-edit lot whose last end holds a tree that is not HEAD's (`src/a.ts` changed before it). */
function anchoredLot(): StationLot {
	const lot = createFrozenEditLot()
	overwriteFile({ lot, file: 'src/a.ts', text: 'export const a = 2\n' })
	recordAnchorEnd({ lot })
	return lot
}

/** `anchoredLot` with an implementer running, a frozen test then rewritten. */
function editedLot(): Running {
	const lot = anchoredLot()
	const run = startStep({ lot, name: 'implementer' })
	rewrite(lot)
	return { lot, run, name: 'implementer' }
}

/** HEAD made a branch with no commit; the answer puts the branch back. */
function headUnborn(lot: StationLot): () => void {
	const branch = git({
		root: lot.worktree,
		args: ['symbolic-ref', 'HEAD'],
	}).trim()
	git({ root: lot.worktree, args: ['checkout', '-q', '--orphan', 'other'] })
	return () => void git({ root: lot.worktree, args: ['symbolic-ref', 'HEAD', branch] })
}

function headUnreadable(lot: StationLot): () => void {
	const head = `${lot.worktree}/.git/HEAD`
	chmodSync(head, 0o000)
	return () => chmodSync(head, 0o644)
}

function ledgerHolding(text: string): (lot: StationLot) => () => void {
	return (lot) => {
		writeFileSync(ledgerPath(lot.worktree), text)
		return () => {}
	}
}

/** The end of the running station with `fault` in place, repaired again before the answer is read. */
function endUnder(running: Running, fault: (lot: StationLot) => () => void) {
	const before = eventsOf(running.lot).length
	const repair = fault(running.lot)
	try {
		const answered = endRun({ ...running, words: [] })
		return {
			exitCode: answered.exitCode,
			output: answered.output,
			written: eventsOf(running.lot).length - before,
		}
	} finally {
		repair()
	}
}

/** The refusal of a ledger read, the whole answer. */
function ledgerRefusal(running: Running, words: string): string {
	return `${unreadStateHead(running)}the receipts in ${ledgerPath(running.lot.worktree)} ${words}; move it aside to start again\n${END_ROUTE}`
}

/** A refusal of a git read: the head, git's words, the route; never the line of a failed write. */
function gitRefusal(running: Running): RegExp {
	return new RegExp(
		`^${unreadStateHead(running)}git --no-optional-locks diff --name-only -z --no-renames HEAD: (?![\\s\\S]*could not be written)[\\s\\S]*\\n${END_ROUTE}$`,
	)
}

/** The refusal of an edited frozen file judged against the lot's last end, with the route of the case. */
function frozenRefusal(params: { lot: StationLot; route: (tree: string) => string }): string {
	const end = rawEndLines({ lot: params.lot }).at(-1)
	return [
		`lot station: the implementer station of ${params.lot.name} cannot end: test code a red froze or left open changed after the end of run ${end?.run} (${end?.at}), with no test-writer station open:`,
		`  frozen: ${FROZEN}`,
		params.route(String(end?.stateTree)),
	].join('\n')
}

function routeUndo(tree: string): string {
	return `route: (an uncommitted merge resolution: commit the merge first) undo each edit (a file reads as it was with \`git show ${tree}:<file>\`), end this station again; to change a frozen test, run a test-writer station with \`lot revised\``
}

type Row = {
	name: string
	fault: (lot: StationLot) => () => void
	expected: (running: Running) => string | RegExp
}

const rows: Row[] = [
	{ name: 'HEAD unborn', fault: headUnborn, expected: gitRefusal },
	{ name: '.git/HEAD unreadable', fault: headUnreadable, expected: gitRefusal },
	{
		name: 'the ledger is no JSON',
		fault: ledgerHolding('{ not json\n'),
		expected: (running) => ledgerRefusal(running, 'cannot be read (not JSON)'),
	},
	{
		name: 'the ledger is of another version',
		fault: ledgerHolding('{ "version": 0, "entries": [] }\n'),
		expected: (running) => ledgerRefusal(running, 'are not of this cli (version 3 expected)'),
	},
]

/** The Given of an end that has no comparison to lean on, or a test-writer's own: the station left running. */
const moments: { moment: string; given: () => Running }[] = [
	{
		moment: "the lot's first end",
		given: () => {
			// no end at all yet: the walk has recorded nothing before the first test writer
			const lot = createStationTreeLot()
			return {
				lot,
				run: startStep({ lot, name: 'test-writer' }),
				name: 'test-writer',
			}
		},
	},
	{
		moment: "a test-writer's own end",
		given: () => {
			const lot = createFrozenEditLot()
			recordAnchorEndOf({ lot, verdict: 'back' })
			return {
				lot,
				run: startStep({ lot, name: 'test-writer' }),
				name: 'test-writer',
			}
		},
	},
	{
		moment: "an implementer's end with the last end's tree removed",
		given: () => {
			const lot = anchoredLot()
			const run = startStep({ lot, name: 'implementer' })
			const tree = String(rawEndLines({ lot }).at(-1)?.stateTree)
			rmSync(looseObjectOf({ root: lot.worktree, revision: tree }))
			return { lot, run, name: 'implementer' }
		},
	},
]

const faults = [
	{ fault: 'HEAD unborn', make: headUnborn },
	{ fault: 'the ledger no JSON', make: ledgerHolding('{ not json\n') },
]

const momentRows = moments.flatMap((moment) => faults.map((fault) => ({ ...moment, ...fault })))

describe('lot station end: a read the end needs fails', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(rows)('a frozen test edited, $name -> refused naming the read, no event', (row) => {
		const running = editedLot()
		const expected = row.expected(running)

		const ended = endUnder(running, row.fault)

		expect(ended).toEqual({
			exitCode: 2,
			output: expected instanceof RegExp ? expect.stringMatching(expected) : expected,
			written: 0,
		})
	})

	it.each(momentRows)('$fault at $moment -> refused, the state not read, no event', (row) => {
		const running = row.given()

		const ended = endUnder(running, row.make)

		expect({
			exitCode: ended.exitCode,
			head: ended.output.startsWith(unreadStateHead(running)),
			route: ended.output.split('\n').at(-1),
			written: ended.written,
		}).toEqual({ exitCode: 2, head: true, route: END_ROUTE, written: 0 })
	})

	it('a damaged subtree object of the last tree nothing holds -> refused with the move line; its file moved aside -> judged by the ledger, refused as edited', () => {
		const running = editedLot()
		const { lot } = running
		const root = lot.worktree
		const tree = String(rawEndLines({ lot }).at(-1)?.stateTree)
		const id = damageObject({ root, revision: `${tree}:src` })
		const move = moveLineOf({ root, id })

		const damaged = endUnder(running, () => () => {})
		renameSync(
			looseObjectOf({ root, revision: id }),
			join(temporaryFolder('dialecte-moved-object-'), id),
		)
		const moved = endUnder(running, () => () => {})

		const lines = damaged.output.split('\n')
		expect({
			damaged: {
				exitCode: damaged.exitCode,
				problem: lines.slice(0, -2).join('\n'),
				routes: lines.slice(-2),
				written: damaged.written,
			},
			moved,
		}).toEqual({
			damaged: {
				exitCode: 2,
				problem: expect.stringMatching(
					new RegExp(
						`^lot station: the implementer station of ${lot.name} cannot end: whether frozen test code changed is not known: [\\s\\S]*git rev-list[\\s\\S]*corrupt`,
					),
				),
				routes: [END_ROUTE, move],
				written: 0,
			},
			moved: {
				exitCode: 2,
				output: frozenRefusal({
					lot,
					route: () =>
						'route: put each file back to the bytes its red froze (`git show HEAD:<file>` when they are committed), end this station again; when nobody holds those bytes, move the tdd ledger aside, end this station again (it goes on, and records that it was not checked), then put the ledger back',
				}),
				written: 0,
			},
		})
	})

	it('a damaged root tree object of the last end nothing holds -> refused with git words and the move line, no event', () => {
		const running = editedLot()
		const { lot } = running
		const root = lot.worktree
		const tree = String(rawEndLines({ lot }).at(-1)?.stateTree)
		damageObject({ root, revision: tree })

		const ended = endUnder(running, () => () => {})

		expect(ended).toEqual({
			exitCode: 2,
			output: [
				// git's two lines are one problem text: its line break is printed escaped
				`${unknownFrozenHead(running)}git cat-file --batch-check in ${root}: error: inflate: data stream error (incorrect header check)\\u{a}error: unable to unpack ${tree} header`,
				END_ROUTE,
				moveLineOf({ root, id: tree }),
			].join('\n'),
			written: 0,
		})
	})

	it('a worktree path holding "corrupt", a tree object that cannot be opened -> refused with the permission line', () => {
		const parent = join(temporaryFolder('dialecte-unread-'), 'corrupt')
		mkdirSync(parent)
		vi.stubEnv('TMPDIR', parent)
		const running = editedLot()
		const { lot } = running
		const tree = String(rawEndLines({ lot }).at(-1)?.stateTree)
		const object = looseObjectOf({ root: lot.worktree, revision: tree })

		const ended = endUnder(running, () => {
			chmodSync(object, 0o000)
			return () => chmodSync(object, 0o444)
		})

		expect(lot.worktree).toContain('/corrupt/')
		expect(ended).toEqual({
			exitCode: 2,
			output: [
				`${unknownFrozenHead(running)}git cat-file --batch-check in ${lot.worktree}: error: unable to open loose object ${tree}: Permission denied`,
				END_ROUTE,
				PERMISSION_LINE,
			].join('\n'),
			written: 0,
		})
	})

	it('a start over a damaged subtree of the last end nothing holds -> refused with the move line, no event', () => {
		const lot = anchoredLot()
		const root = lot.worktree
		const tree = String(rawEndLines({ lot }).at(-1)?.stateTree)
		const id = damageObject({ root, revision: `${tree}:src` })
		const before = eventsOf(lot).length

		const answered = station(lot, ['start', 'implementer', '--step', '1'])

		const lines = answered.output.split('\n')
		expect({
			exitCode: answered.exitCode,
			head: lines[0],
			routes: lines.slice(1),
			written: eventsOf(lot).length - before,
		}).toEqual({
			exitCode: 2,
			head: expect.stringMatching(
				new RegExp(
					`^lot station: the implementer station of ${lot.name} cannot start: a read its checks need failed: [\\s\\S]*corrupt`,
				),
			),
			routes: [START_ROUTE, moveLineOf({ root, id })],
			written: 0,
		})
	})

	it('an end whose state cannot be read, the damaged subtree held by HEAD -> refused with the leave line, no event', () => {
		const lot = createStationTreeLot()
		const root = lot.worktree
		const running = { lot, run: startStep({ lot, name: 'test-writer' }), name: 'test-writer' }
		const id = damageObject({ root, revision: 'HEAD:src' })
		const file = looseObjectOf({ root, revision: id })

		const ended = endUnder(running, () => () => {})

		const lines = ended.output.split('\n')
		expect({
			exitCode: ended.exitCode,
			head: lines[0],
			routes: lines.slice(1),
			written: ended.written,
		}).toEqual({
			exitCode: 2,
			head: expect.stringMatching(new RegExp(`^${unreadStateHead(running)}[\\s\\S]*${id}`)),
			routes: [
				END_ROUTE,
				`object ${id} (${file}) is damaged and may be needed elsewhere: leave it, send this refusal to the person who runs the lots`,
			],
			written: 0,
		})
	})

	it('HEAD unborn refused, the branch back and the edit still there -> refused as edited since the same end', () => {
		const running = editedLot()
		const refusal = frozenRefusal({ lot: running.lot, route: routeUndo })
		endUnder(running, headUnborn)

		const ended = endUnder(running, () => () => {})

		expect(ended).toEqual({ exitCode: 2, output: refusal, written: 0 })
	})

	// guard: green at the base too
	it('an end over a last end with no ledger count, then the next station edits the frozen test again -> refused as edited since that end', () => {
		const lot = anchoredLot()
		// a fixer makes the first rewrite: it writes both kinds
		const fixer = {
			lot,
			run: writeStart({ lot, station: 'fixer', key: { round: 1 } }),
			name: 'fixer',
		}
		rewrite(lot)
		stripEndFields({ lot, fields: ['ledgerEntries', 'ledgerTail'] })
		endRun({ ...fixer, words: ['--verdict', 'fixed'] })
		const run = startStep({ lot, name: 'implementer' })
		rewrite(lot, `${FROZEN_EDIT_REWRITE}void "again";\n`)
		const refusal = frozenRefusal({ lot, route: routeUndo })

		const ended = endUnder({ lot, run, name: 'implementer' }, () => () => {})

		expect(ended).toEqual({ exitCode: 2, output: refusal, written: 0 })
	})

	// guard: green at the base too
	it('a recorded end repeated with the same --event while the ledger is no JSON -> already recorded, nothing written', () => {
		const lot = anchoredLot()
		const run = startStep({ lot, name: 'implementer' })
		const running = { lot, run, name: 'implementer' }
		const words = ['--event', 'unread-end']
		endRun({ ...running, words })
		ledgerHolding('{ not json\n')(lot)
		const before = eventsOf(lot).length

		const repeated = endRun({ ...running, words })

		expect({
			exitCode: repeated.exitCode,
			output: repeated.output,
			written: eventsOf(lot).length - before,
		}).toEqual({
			exitCode: 0,
			output: `lot station: ${lot.name} implementer end: already recorded, run ${run}`,
			written: 0,
		})
	})
})
