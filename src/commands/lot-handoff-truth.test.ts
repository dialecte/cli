/**
 * What `lot prime` and `lot station end --handoff` say about a hand-off stays true when a record is newer, damaged,
 * too large or unchecked, and when a text reads as a link (REC-0b T1-T10).
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createStationLot, eventsOf, station } from '../../test/lot-station-workspace.ts'
import { git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { commitByHand, commitRecordByHand } from '../factory/records/__tests__/record-repository.ts'
import { readStream } from '../factory/records/read-stream.ts'
import { lotPrime } from './lot-prime.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { FactoryRecord } from '../factory/records/records.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOTE = { summary: 'the check is written', left: [{ text: 'the doc page is left' }] }
const LATER = { summary: 'the page is written', left: [] }
const NEWER_ID = '01MAS3HPG00000000000000009'
const DAMAGED_ID = '01MAS3HPG00000000000000008'
const NEWER_WORDS = 'a newer cli wrote a record not shown'
const NAME = 'implement'

function refOf(lot: StationLot): string {
	return `refs/atelier/lots/${lot.name}`
}

/** Starts `name` and answers its run. */
function runOfStart(params: { lot: StationLot; name?: string }): string {
	const started = station(params.lot, ['start', params.name ?? NAME, '--json'])
	return (JSON.parse(started.output) as { run: string }).run
}

/** The end of a run, with a hand-off holding `note` when one is given. */
function endOf(params: { lot: StationLot; run: string; name?: string; note?: object }) {
	const { lot, run, name = NAME, note } = params
	const file = join(lot.workspace.workspace, 'handoff.json')
	if (note !== undefined) writeFileSync(file, JSON.stringify(note))
	const handoff = note === undefined ? [] : ['--handoff', file]
	return station(lot, ['end', name, '--run', run, ...handoff])
}

function ranStation(params: { lot: StationLot; name?: string; note?: object }): string {
	const run = runOfStart(params)
	const ended = endOf({ ...params, run })
	if (ended.exitCode !== 0) throw new Error(`the end failed: ${ended.output}`)
	return run
}

function heldRecordsOf(lot: StationLot): FactoryRecord[] {
	const read = readStream({
		root: lot.workspace.repository,
		stream: `lots/${lot.name}`,
		visibility: 'shared',
	})
	return read.ok ? read.records.map(({ value }) => value as FactoryRecord) : []
}

/** A record of a newer kind version, committed by hand, that supersedes the held one at `index`. */
function hideRecord(params: { lot: StationLot; index: number }): void {
	const { lot, index } = params
	const held = heldRecordsOf(lot).at(index) as FactoryRecord
	commitRecordByHand(
		lot.workspace.repository,
		{ ...held, id: NEWER_ID, kindVersion: 2, supersedes: [held.id] },
		refOf(lot),
	)
}

/** A copy of the held record that is damaged, committed by hand. */
function addDamagedRecord(params: { lot: StationLot; over: object }): void {
	const { lot, over } = params
	const held = heldRecordsOf(lot)[0] as FactoryRecord
	const damaged = { ...held, id: DAMAGED_ID, ...over } as FactoryRecord
	commitRecordByHand(lot.workspace.repository, damaged, refOf(lot))
}

/** A lot with one noted run and a damaged hand-off record beside it. */
function lotWithDamagedHandoff(): StationLot {
	const lot = createStationLot()
	ranStation({ lot, note: NOTE })
	const held = heldRecordsOf(lot)[0] as FactoryRecord
	addDamagedRecord({ lot, over: { body: { ...held.body, summary: 5 } } })
	return lot
}

function primeOf(lot: StationLot) {
	const result = lotPrime({ cwd: lot.cwd, argv: [lot.name] })
	const lines = result.output
		.split('\n')
		.filter((line) => /^(! )?hand-off|^ {2}(left:|older:|a newer)/.test(line))
	return { exitCode: result.exitCode, lines }
}

function endCountOf(lot: StationLot): number {
	return eventsOf(lot).filter((event) => event.kind === 'station.end').length
}

function atelierRefsOf(lot: StationLot): string {
	return git({ root: lot.workspace.repository, args: ['for-each-ref', 'refs/atelier'] })
}

/** The exit, the parts the output lacks, and what is left: events of an end and refs. */
function refusalOf(params: {
	lot: StationLot
	result: { exitCode: number; output: string }
	parts: string[]
}) {
	const { lot, result, parts } = params
	return {
		exitCode: result.exitCode,
		missing: parts.filter((part) => !result.output.includes(part)),
		ends: endCountOf(lot),
		refs: atelierRefsOf(lot),
	}
}

/** An end of a fresh run with `note`, that is expected to be refused. */
function refusedEndOf(params: { lot: StationLot; note: object; parts: string[] }) {
	const { lot, note, parts } = params
	const run = runOfStart({ lot })
	return refusalOf({ lot, result: endOf({ lot, run, note }), parts })
}

/** What the words of a failed end over a newer record say. */
function newerWordsOf(result: { exitCode: number; output: string }) {
	return {
		exitCode: result.exitCode,
		upgrade: result.output.includes('newer than this cli reads: upgrade the cli'),
		notEnded: result.output.includes('the station is not ended'),
		retries: result.output.includes('run the same command again'),
	}
}

describe('a hand-off the cli cannot read or record', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('T1: the last run hidden by a newer record → the newer line only, no older note', () => {
		const lot = createStationLot()
		ranStation({ lot, note: NOTE })
		ranStation({ lot, name: 'second', note: LATER })
		hideRecord({ lot, index: -1 })

		expect(primeOf(lot)).toEqual({
			exitCode: 0,
			lines: [`! hand-off not read: ${NEWER_WORDS}`],
		})
	})

	it('T1b: a hidden run, then a later one with a note → the later note and the newer line', () => {
		const lot = createStationLot()
		ranStation({ lot, note: NOTE })
		ranStation({ lot, name: 'second', note: LATER })
		const at = heldRecordsOf(lot).at(-1)?.writtenAt
		// after both ends: this cli appends nothing to a stream that holds a newer record
		hideRecord({ lot, index: 0 })

		expect(primeOf(lot)).toEqual({
			exitCode: 0,
			lines: [`hand-off from second (${at}): ${LATER.summary}`, `  ${NEWER_WORDS}`],
		})
	})

	it('T2: a failed append says "not ended" for a running station only', () => {
		const lot = createStationLot()
		const run = runOfStart({ lot })
		const folder = join(lot.workspace.repository, '.git', 'refs', 'atelier', 'lots')
		mkdirSync(folder, { recursive: true })
		writeFileSync(join(folder, `${lot.name}.lock`), '')
		const running = endOf({ lot, run, note: NOTE })
		endOf({ lot, run })
		const ended = endOf({ lot, run, note: NOTE })
		rmSync(join(folder, `${lot.name}.lock`))

		expect({
			running: [
				running.exitCode,
				running.output.includes('the station is not ended, run the same command again'),
			],
			ended: [
				ended.exitCode,
				ended.output.includes('the hand-off could not be recorded'),
				ended.output.includes('run the same command again'),
				ended.output.includes('not ended'),
			],
		}).toEqual({ running: [1, true], ended: [1, true, true, false] })
	})

	it('T3: a damaged hand-off record → a ! line naming it, exit 0', () => {
		const lot = lotWithDamagedHandoff()
		const shown = primeOf(lot)

		expect({
			exitCode: shown.exitCode,
			lines: shown.lines.map((line) => line.replace(/(body\.summary: ).+$/, '$1why')),
		}).toEqual({
			exitCode: 0,
			lines: [`! hand-off not read: record ${DAMAGED_ID}: body.summary: why`],
		})
	})

	it('T3b: a damaged record of another kind → the note shown, and an end records as today', () => {
		const lot = createStationLot()
		ranStation({ lot, note: NOTE })
		addDamagedRecord({ lot, over: { kind: 'memo', writtenAt: 5 } })
		const shown = primeOf(lot).lines[0]
		const run = runOfStart({ lot, name: 'second' })
		const ended = endOf({ lot, run, name: 'second', note: LATER })

		expect({
			shown: shown?.endsWith(NOTE.summary),
			exitCode: ended.exitCode,
			later: primeOf(lot).lines[0]?.endsWith(LATER.summary),
		}).toEqual({ shown: true, exitCode: 0, later: true })
	})

	it('T4: an end with a note over a damaged stream → exit 1 naming the record, nothing written', () => {
		const lot = lotWithDamagedHandoff()
		const before = atelierRefsOf(lot)
		const run = runOfStart({ lot, name: 'second' })
		const ended = endOf({ lot, run, name: 'second', note: LATER })

		expect({
			exitCode: ended.exitCode,
			named: ended.output.includes(`record ${DAMAGED_ID}: body.summary: `),
			blamesFile: ended.output.includes('--handoff:'),
			retries: ended.output.includes('run the same command again'),
			ends: endCountOf(lot),
			refs: atelierRefsOf(lot),
		}).toEqual({
			exitCode: 1,
			named: true,
			blamesFile: false,
			retries: false,
			ends: 1,
			refs: before,
		})
	})

	it('T8: an end with a note over a newer record → upgrade the cli, never run it again', () => {
		const lot = createStationLot()
		ranStation({ lot, note: NOTE })
		hideRecord({ lot, index: -1 })
		const run = runOfStart({ lot, name: 'second' })
		const running = endOf({ lot, run, name: 'second', note: LATER })
		endOf({ lot, run, name: 'second' })
		const ended = endOf({ lot, run, name: 'second', note: LATER })
		expect({ running: newerWordsOf(running), ended: newerWordsOf(ended) }).toEqual({
			running: { exitCode: 1, upgrade: true, notEnded: true, retries: false },
			ended: { exitCode: 1, upgrade: true, notEnded: false, retries: false },
		})
	})

	it('T9: a file of the stream that is not JSON → exit 1 naming it, no retry advice', () => {
		const lot = createStationLot()
		ranStation({ lot, note: NOTE })
		const path = `records/handoff/${DAMAGED_ID.slice(0, 4)}/${DAMAGED_ID}.json`
		commitByHand({
			root: lot.workspace.repository,
			ref: refOf(lot),
			files: { [path]: 'not json' },
		})
		const run = runOfStart({ lot, name: 'second' })
		const ended = endOf({ lot, run, name: 'second', note: LATER })

		expect({
			exitCode: ended.exitCode,
			named: ended.output.includes(`${path}: damaged: not JSON`),
			notEnded: ended.output.includes('the station is not ended'),
			retries: ended.output.includes('run the same command again'),
		}).toEqual({ exitCode: 1, named: true, notEnded: true, retries: false })
	})

	it('T10: the same end again beside a damaged record → hand-off already', () => {
		const lot = createStationLot()
		const run = ranStation({ lot, note: NOTE })
		const held = heldRecordsOf(lot)[0] as FactoryRecord
		addDamagedRecord({ lot, over: { body: { ...held.body, summary: 5 } } })
		const again = endOf({ lot, run, note: NOTE })

		expect({
			exitCode: again.exitCode,
			already: again.output.includes('hand-off: already'),
		}).toEqual({ exitCode: 0, already: true })
	})

	it('T5: a note over 64 KiB → exit 2, no event, no record', () => {
		const lot = createStationLot()
		const note = { summary: 'word '.repeat(14_000), left: [] }
		const parts = ['--handoff: the note makes a record larger than 65536 bytes']

		expect(refusedEndOf({ lot, note, parts })).toEqual({
			exitCode: 2,
			missing: [],
			ends: 0,
			refs: '',
		})
	})

	it.each<{ name: string; spoil: (lot: StationLot) => void }>([
		{
			name: 'the forbidden words',
			spoil: function spoilWords(lot) {
				const home = join(lot.workspace.workspace, 'config')
				mkdirSync(join(home, 'dialecte', 'forbidden-words'), { recursive: true })
				vi.stubEnv('XDG_CONFIG_HOME', home)
			},
		},
		{
			name: 'the package lists',
			spoil: function spoilPackage(lot) {
				const file = join(lot.workspace.repository, 'package.json')
				writeFileSync(file, JSON.stringify({ dialecte: { allowReferences: 'all' } }))
			},
		},
	])('T6: $name unreadable → exit 2 naming the station, no event, no record', ({ spoil }) => {
		const lot = createStationLot()
		const run = runOfStart({ lot })
		spoil(lot)
		const parts = [`--handoff: station ${NAME}: public text: not checked: the check failed`]

		expect(refusalOf({ lot, result: endOf({ lot, run, note: NOTE }), parts })).toEqual({
			exitCode: 2,
			missing: [],
			ends: 0,
			refs: '',
		})
	})

	it.each(['www.a.com/b', 'docs/www.a.com'])(
		'T7: at of %s → refused naming left[0].at and link, no event',
		(at) => {
			const lot = createStationLot()
			const note = { summary: 'done', left: [{ text: 'one case', at }] }
			const parts = ['--handoff: left[0].at: public text: link']

			expect(refusedEndOf({ lot, note, parts })).toEqual({
				exitCode: 2,
				missing: [],
				ends: 0,
				refs: '',
			})
		},
	)

	it.each(['bin/www.js', 'src/www.ts'])('T7b: at of %s → recorded', (at) => {
		const lot = createStationLot()
		ranStation({ lot, note: { summary: 'done', left: [{ text: 'one case', at }] } })

		expect(heldRecordsOf(lot).map((record) => record.body.left)).toEqual([
			[{ text: 'one case', at }],
		])
	})
})
