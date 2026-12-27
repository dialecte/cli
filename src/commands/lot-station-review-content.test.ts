/**
 * What a review read (RVC-1): a judging start carries the change and tests fingerprints beside its tree, every end
 * carries them, and a judging end with a word of its own is refused when the change moved since its start.
 */
import { readFileSync, rmSync, writeFileSync } from 'node:fs'

import { FROZEN_EDIT_REWRITE } from '../../test/frozen-edit-lot.constants.ts'
import {
	createFrozenEditLot,
	endRun,
	overwriteFile,
	startStep,
} from '../../test/frozen-edit-lot.ts'
import { UNHELD_TREE } from '../../test/gate-generator-lot.constants.ts'
import { createGeneratorLot, passingGate, setInputs } from '../../test/gate-generator-lot.ts'
import { recordingHost } from '../../test/land-lot.ts'
import { createStationLot, eventsOf, recordWalkUpTo } from '../../test/lot-station-workspace.ts'
import { reopenableLot, startIn } from '../../test/reopen-lot.ts'
import { recordsOf, reopenWords } from '../../test/reopen-station.ts'
import { judgingStation } from '../../test/runner-attestation.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { playMoves } from '../../test/station-records-workspace.ts'
import {
	createBriefTreeLot,
	createLinkedTreeLot,
	createStationTreeLot,
	rawEventLines,
} from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const HEX = /^[0-9a-f]{64}$/
/** A line of this rule, whichever it is. */
const OWN_LINES = /covers nothing|content this end hands over/
const NO_BASE =
	'no base branch is found to measure the change from: name it in "dialecte.baseBranch" of package.json'
const UNREAD_LINE = `! lot station: not checked: the content this end hands over: ${NO_BASE}; this end is written without its change and tests fingerprints`

/** The line of an end whose start recorded no change. */
function noContentLine(run: string): string {
	return `! lot station: not checked: whether the change moved during this review: its start (run ${run}) recorded no change; this review covers nothing, review again`
}

type Judging = 'test-reviewer' | 'reviewer' | 'independent-reviewer'

type Review = {
	lot: StationLot
	station: string
	run: string
	/** The folder the calls run from, for a linked worktree. */
	cwd?: string
}

/** The lot walked up to `station`. */
function lotAt(station: Judging): StationLot {
	if (station === 'test-reviewer') return createStationTreeLot()
	const lot = createBriefTreeLot()
	if (station === 'reviewer') {
		recordWalkUpTo({ lot, station, round: 1 })
		playMoves({ lot, moves: [{ snapshot: 1 }] })
	} else recordWalkUpTo({ lot, station })
	return lot
}

const WALK_AT: Record<string, { step?: number; round?: number }> = {
	'test-reviewer': { step: 1 },
	implementer: { step: 1 },
	reviewer: { round: 1 },
	'independent-reviewer': {},
}

const SCOPES: Record<string, string[]> = {
	'test-reviewer': ['--step', '1'],
	implementer: ['--step', '1'],
	reviewer: ['--round', '1'],
	'independent-reviewer': [],
}

function begin(params: { lot: StationLot; station: string; cwd?: string }): Review {
	const { lot, station, cwd } = params
	recordWalkUpTo({ lot, station, ...WALK_AT[station] })
	const started = judgingStation({
		lot,
		words: ['start', station, ...SCOPES[station]],
		...(cwd !== undefined && { cwd }),
	})
	const run = /--run (\S+)/.exec(started.output)?.[1]
	if (run === undefined) throw new Error(`no run in the start answer: ${started.output}`)
	return { lot, station, run, cwd }
}

function opened(station: Judging): Review {
	return begin({ lot: lotAt(station), station })
}

/** The end of the review through the verb, what it answered and how many events it wrote. */
function endOf(params: { review: Review; words: string[] }) {
	const { lot, station, run, cwd } = params.review
	const before = eventsOf(lot).length
	const answered = judgingStation({
		lot,
		words: ['end', station, '--run', run, ...params.words],
		...(cwd !== undefined && { cwd }),
	})
	const lines = answered.output.split('\n')
	return {
		exitCode: answered.exitCode,
		output: answered.output,
		/** The `!` lines of this rule: the walk's ends have no tree, which the other checks say on their own lines. */
		own: lines.filter((line) => line.startsWith('!') && OWN_LINES.test(line)),
		/** The lines that are no `!` line. */
		refusal: lines.filter((line) => !line.startsWith('!')),
		written: eventsOf(lot).length - before,
	}
}

/** The lines of this rule in the `uncheckedLines` of a `--json` answer. */
function ownLinesOfJson(output: string): string[] {
	const answer = JSON.parse(output) as { uncheckedLines?: string[] }
	return (answer.uncheckedLines ?? []).filter((line) => OWN_LINES.test(line))
}

type Content = { change?: string; tests?: string; stateTree?: string; unchecked?: string }

/** The raw event of `kind` of the review's run. */
function recorded(params: { review: Review; kind: 'station.start' | 'station.end' }): Content {
	const { review, kind } = params
	const line = rawEventLines({ lot: review.lot }).find(
		(each) => each.kind === kind && each.run === review.run,
	)
	return (line ?? {}) as unknown as Content
}

function fieldsOf(content: Content): { change?: string; tests?: string } {
	const { change, tests } = content
	return { change, tests }
}

const HEX_FIELDS = { change: expect.stringMatching(HEX), tests: expect.stringMatching(HEX) }
const NO_FIELDS = { change: undefined, tests: undefined }

function addNotes(lot: StationLot): void {
	writeFiles({ root: lot.worktree, files: { 'notes.md': 'during the review\n' } })
}

/** The lot's branch is renamed: no base branch is found any more. */
function loseBase(lot: StationLot): void {
	git({ root: lot.worktree, args: ['branch', '-m', 'main', 'trunk'] })
}

/** The lot's events with the change and tests fingerprints of every start removed: a start written before them. */
function stripStartContent(lot: StationLot): void {
	const lines = readFileSync(lot.eventsFile, 'utf8')
		.split('\n')
		.filter((line) => line.trim() !== '')
		.map((line) => {
			const event = JSON.parse(line) as Record<string, unknown>
			if (event.kind === 'station.start') {
				delete event.change
				delete event.tests
			}
			return JSON.stringify(event)
		})
	writeFileSync(lot.eventsFile, `${lines.join('\n')}\n`)
}

/** The refusal of an end of `review` whose change moved over `files` since its start. */
function movedRefusal(params: { review: Review; files: string[] }): string[] {
	const { review, files } = params
	const tree = recorded({ review, kind: 'station.start' }).stateTree
	return [
		`lot station: the ${review.station} station of ${review.lot.name} cannot end: the change it reviewed moved since its start (run ${review.run}, tree ${tree}):`,
		...files.map((file) => `  ${file}`),
		`route: put each file back as it was at the start (\`git show ${tree}:./<file>\`; a new file moves out) and end this station again, or end it with --verdict failed and review again`,
	]
}

const JUDGING: [Judging][] = [['test-reviewer'], ['reviewer'], ['independent-reviewer']]

type Moved = { review: Review; files: string[] }

/** A linked-lot test review over `docs.md` (the lot changed its first line), the base then moving `file` and the lot rebased. */
function rebasedReview(params: { file: string }): Review {
	const lot = createLinkedTreeLot()
	const main = lot.workspace.repository
	const text = 'one\ntwo\nthree\nfour\nfive\nsix\nseven\neight\nnine\nten\n'
	writeFiles({ root: main, files: { 'docs.md': text } })
	git({ root: main, args: ['add', 'docs.md'] })
	git({ root: main, args: ['commit', '-q', '-m', 'docs'] })
	git({ root: lot.worktree, args: ['rebase', '-q', 'main'] })
	writeFiles({ root: lot.worktree, files: { 'docs.md': text.replace('one', 'lot') } })
	git({ root: lot.worktree, args: ['commit', '-q', '-am', 'lot docs'] })
	const review = begin({ lot, station: 'test-reviewer', cwd: lot.worktree })
	writeFiles({ root: main, files: { [params.file]: text.replace('ten', 'base') } })
	git({ root: main, args: ['add', params.file] })
	git({ root: main, args: ['commit', '-q', '-m', 'base moved'] })
	git({ root: lot.worktree, args: ['rebase', '-q', 'main'] })
	return review
}

const moved: [string, () => Moved | Promise<Moved>][] = [
	[
		'a new markdown file',
		() => {
			const review = opened('test-reviewer')
			addNotes(review.lot)
			return { review, files: ['notes.md'] }
		},
	],
	[
		'a rebase over a file of the lot',
		() => ({ review: rebasedReview({ file: 'docs.md' }), files: ['docs.md'] }),
	],
	[
		"a file the gate's own generator rewrote",
		async () => {
			const lot = createGeneratorLot()
			const review = begin({ lot, station: 'test-reviewer' })
			setInputs({ lot, inputs: { x: 'two' } })
			await passingGate({ lot })
			return { review, files: ['src/x.ts'] }
		},
	],
]

const unmoved: [string, () => Review][] = [
	['nothing moved', () => opened('test-reviewer')],
	[
		'edited and put back',
		() => {
			const review = opened('test-reviewer')
			addNotes(review.lot)
			rmSync(`${review.lot.worktree}/notes.md`)
			return review
		},
	],
	['a rebase over a file the lot does not touch', () => rebasedReview({ file: 'other.md' })],
]

describe('lot station: what a review read (RVC-1)', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(JUDGING)(
		'%s: the start carries both fingerprints beside its tree, the end the same',
		(station) => {
			const review = opened(station)
			const word = ['--verdict', 'approve']

			const ended = endOf({ review, words: word })

			const start = recorded({ review, kind: 'station.start' })
			const end = recorded({ review, kind: 'station.end' })
			expect({ exitCode: ended.exitCode, start, end: fieldsOf(end) }).toEqual({
				exitCode: 0,
				start: expect.objectContaining({ ...HEX_FIELDS, stateTree: expect.any(String) }),
				end: fieldsOf(start),
			})
			expect(end).toMatchObject(HEX_FIELDS)
		},
	)

	it.each(JUDGING)(
		'%s: the change moved -> refused naming the file, nothing written',
		(station) => {
			const review = opened(station)
			addNotes(review.lot)

			const ended = endOf({ review, words: ['--verdict', 'approve'] })

			expect({
				exitCode: ended.exitCode,
				refusal: ended.refusal,
				written: ended.written,
			}).toEqual({
				exitCode: 2,
				refusal: movedRefusal({ review, files: ['notes.md'] }),
				written: 0,
			})
		},
	)

	it('the change moved, the end back -> refused naming the file, nothing written', () => {
		const review = opened('test-reviewer')
		addNotes(review.lot)

		const ended = endOf({ review, words: ['--verdict', 'back'] })

		expect({
			exitCode: ended.exitCode,
			refusal: ended.refusal,
			written: ended.written,
		}).toEqual({
			exitCode: 2,
			refusal: movedRefusal({ review, files: ['notes.md'] }),
			written: 0,
		})
	})

	it('a --reopen start carries both fingerprints beside its tree', () => {
		const lot = reopenableLot()

		const answered = startIn({ lot, words: reopenWords(), host: recordingHost().host })

		expect({
			exitCode: answered.exitCode,
			last: recordsOf(lot).events.at(-1),
		}).toEqual({
			exitCode: 0,
			last: expect.objectContaining({
				...HEX_FIELDS,
				kind: 'station.start',
				stateTree: expect.any(String),
			}),
		})
	})

	it.each(moved)('%s -> refused', async (_name, given) => {
		const { review, files } = await given()

		const ended = endOf({ review, words: ['--verdict', 'approve'] })

		expect({
			exitCode: ended.exitCode,
			refusal: ended.refusal,
			written: ended.written,
		}).toEqual({ exitCode: 2, refusal: movedRefusal({ review, files }), written: 0 })
	})

	it.each(unmoved)('%s -> written with both fields', (_name, given) => {
		const review = given()

		const ended = endOf({ review, words: ['--verdict', 'approve'] })

		expect({
			exitCode: ended.exitCode,
			end: fieldsOf(recorded({ review, kind: 'station.end' })),
		}).toEqual({ exitCode: 0, end: fieldsOf(recorded({ review, kind: 'station.start' })) })
		expect(recorded({ review, kind: 'station.end' })).toMatchObject(HEX_FIELDS)
	})

	it('the start tree git no longer holds -> refused naming no file', () => {
		const review = opened('test-reviewer')
		const tree = String(recorded({ review, kind: 'station.start' }).stateTree)
		const events = readFileSync(review.lot.eventsFile, 'utf8')
		writeFileSync(review.lot.eventsFile, events.replaceAll(tree, UNHELD_TREE))
		addNotes(review.lot)

		const ended = endOf({ review, words: ['--verdict', 'approve'] })

		expect({
			exitCode: ended.exitCode,
			refusal: ended.refusal,
			written: ended.written,
		}).toEqual({
			exitCode: 2,
			refusal: [
				`lot station: the test-reviewer station of ${review.lot.name} cannot end: the change it reviewed moved since its start (run ${review.run}, tree ${UNHELD_TREE}); git no longer holds that tree, so no file is named`,
				'route: put the change back as it was at the start and end this station again, or end it with --verdict failed and review again',
			],
			written: 0,
		})
	})

	it.each([['failed'], ['limit']])(
		'the change moved, the end %s -> written with the fields of now',
		(word) => {
			const review = opened('test-reviewer')
			addNotes(review.lot)

			const ended = endOf({ review, words: ['--verdict', word] })

			const end = recorded({ review, kind: 'station.end' })
			expect({ exitCode: ended.exitCode, written: ended.written, end }).toEqual({
				exitCode: 0,
				written: 1,
				end: expect.objectContaining(HEX_FIELDS),
			})
			expect(end.change).not.toBe(recorded({ review, kind: 'station.start' }).change)
		},
	)

	it('the same end again after an edit -> already recorded, the first fields kept', () => {
		const review = opened('test-reviewer')
		endOf({ review, words: ['--verdict', 'approve'] })
		addNotes(review.lot)

		const again = endOf({ review, words: ['--verdict', 'approve'] })

		expect({
			exitCode: again.exitCode,
			written: again.written,
			end: recorded({ review, kind: 'station.end' }),
		}).toEqual({ exitCode: 0, written: 0, end: expect.objectContaining(HEX_FIELDS) })
	})

	it('a frozen test edited during the review -> the frozen refusal; put back, the end carries the fields', () => {
		const lot = createFrozenEditLot()
		const anchor = startStep({ lot, name: 'test-reviewer' })
		endRun({ lot, name: 'test-reviewer', run: anchor, words: ['--verdict', 'failed'] })
		const run = startStep({ lot, name: 'test-reviewer' })
		const review = { lot, station: 'test-reviewer', run }
		const file = 'src/a.test.ts'
		const bytes = readFileSync(`${lot.worktree}/${file}`, 'utf8')
		const words = ['--verdict', 'approve']
		overwriteFile({ lot, file, text: FROZEN_EDIT_REWRITE })
		const refused = endRun({ lot, name: 'test-reviewer', run, words })
		overwriteFile({ lot, file, text: bytes })

		const ended = endOf({ review, words })

		expect({
			refused: refused.exitCode,
			frozen: refused.output.includes('test code a red froze'),
			moved: refused.output.includes('moved since its start'),
			exitCode: ended.exitCode,
			end: recorded({ review, kind: 'station.end' }),
		}).toEqual({
			refused: 2,
			frozen: true,
			moved: false,
			exitCode: 0,
			end: expect.objectContaining(HEX_FIELDS),
		})
	})

	it("an implementer's end carries the fields of what it hands over, its start none", () => {
		const lot = createStationTreeLot()
		const review = begin({ lot, station: 'implementer' })
		writeFiles({ root: lot.worktree, files: { 'src/a.ts': 'export const a = 2\n' } })

		const ended = endOf({ review, words: [] })

		expect({
			exitCode: ended.exitCode,
			start: fieldsOf(recorded({ review, kind: 'station.start' })),
			end: fieldsOf(recorded({ review, kind: 'station.end' })),
		}).toEqual({ exitCode: 0, start: NO_FIELDS, end: HEX_FIELDS })
	})

	it('a judging start whose content cannot be read -> refused, nothing written', () => {
		const lot = createStationTreeLot()
		recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
		loseBase(lot)
		const before = eventsOf(lot).length

		const started = judgingStation({ lot, words: ['start', 'test-reviewer', '--step', '1'] })

		expect({
			exitCode: started.exitCode,
			output: started.output,
			written: eventsOf(lot).length - before,
		}).toEqual({
			exitCode: 2,
			output: [
				`lot station: the test-reviewer station of ${lot.name} cannot start: a read its checks need failed: ${NO_BASE}`,
				'route: repair what that line names, then run this start again',
			].join('\n'),
			written: 0,
		})
	})

	it('a judging end with its own word whose content cannot be read -> refused, nothing written', () => {
		const review = opened('test-reviewer')
		loseBase(review.lot)

		const ended = endOf({ review, words: ['--verdict', 'approve'] })

		expect({
			exitCode: ended.exitCode,
			output: ended.output,
			written: ended.written,
		}).toEqual({
			exitCode: 2,
			output: [
				`lot station: the test-reviewer station of ${review.lot.name} cannot end: the state it hands over cannot be read: ${NO_BASE}`,
				'route: repair what that line names, then end this station again',
			].join('\n'),
			written: 0,
		})
	})

	it.each<[string, () => Review, string[]]>([
		['a failed review', () => opened('test-reviewer'), ['--verdict', 'failed']],
		['a review ended limit', () => opened('test-reviewer'), ['--verdict', 'limit']],
		[
			"an implementer's end",
			() => begin({ lot: createStationTreeLot(), station: 'implementer' }),
			[],
		],
	])('%s, content unreadable -> written without the fields, one line', (_name, given, words) => {
		const review = given()
		loseBase(review.lot)

		const ended = endOf({ review, words })

		const end = recorded({ review, kind: 'station.end' })
		expect({
			exitCode: ended.exitCode,
			marked: ended.own,
			fields: fieldsOf(end),
			recordsIt: end.unchecked?.includes(NO_BASE) === true,
		}).toEqual({
			exitCode: 0,
			marked: [UNREAD_LINE],
			fields: NO_FIELDS,
			recordsIt: false,
		})
	})

	it('content unreadable, --json -> the line in uncheckedLines', () => {
		const review = opened('test-reviewer')
		loseBase(review.lot)

		const ended = endOf({ review, words: ['--verdict', 'failed', '--json'] })

		expect(ownLinesOfJson(ended.output)).toEqual([UNREAD_LINE])
	})

	it.each([['approve'], ['back']])(
		'a start with no change, the end %s -> written with neither field, the line',
		(word) => {
			const review = opened('test-reviewer')
			stripStartContent(review.lot)
			addNotes(review.lot)

			const ended = endOf({ review, words: ['--verdict', word] })

			expect({
				exitCode: ended.exitCode,
				marked: ended.own,
				end: fieldsOf(recorded({ review, kind: 'station.end' })),
			}).toEqual({ exitCode: 0, marked: [noContentLine(review.run)], end: NO_FIELDS })
		},
	)

	it('a start with no change, --json -> the line in uncheckedLines', () => {
		const review = opened('test-reviewer')
		stripStartContent(review.lot)

		const ended = endOf({ review, words: ['--verdict', 'approve', '--json'] })

		expect(ownLinesOfJson(ended.output)).toEqual([noContentLine(review.run)])
	})

	// guard: green at the base too
	it('a start with no change, the end failed -> neither field, no line', () => {
		const review = opened('test-reviewer')
		stripStartContent(review.lot)

		const ended = endOf({ review, words: ['--verdict', 'failed'] })

		expect({
			exitCode: ended.exitCode,
			marked: ended.own,
			end: fieldsOf(recorded({ review, kind: 'station.end' })),
		}).toEqual({ exitCode: 0, marked: [], end: NO_FIELDS })
	})

	// guard: green at the base too
	it.each<[string, () => StationLot]>([
		['a lot with no worktree', () => createStationLot({ simulated: true })],
		['a lot whose worktree folder is gone', () => createStationLot()],
	])('%s -> start and end without the fields, no line of this rule', (_name, given) => {
		const lot = given()
		const review = begin({ lot, station: 'test-reviewer', cwd: lot.cwd })

		const ended = endOf({ review, words: ['--verdict', 'approve'] })

		expect({
			exitCode: ended.exitCode,
			start: fieldsOf(recorded({ review, kind: 'station.start' })),
			end: fieldsOf(recorded({ review, kind: 'station.end' })),
			lines: ended.own,
		}).toEqual({ exitCode: 0, start: NO_FIELDS, end: NO_FIELDS, lines: [] })
	})
})
