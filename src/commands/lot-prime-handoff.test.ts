/**
 * `lot prime <id>` shows what the last ended station of the lot left (REC-0 P1-P9, M2), read from the lot's stream;
 * the hand-offs are written by `lot station end --handoff`.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	createStationLot,
	station,
	stationOfGoneWorktree,
} from '../../test/lot-station-workspace.ts'
import { schemasOf } from '../../test/schema-closure.ts'
import { git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { faultLinesOf, schemaFaultsOf } from '../factory/json-schema/schema-faults.ts'
import { commitRecordByHand } from '../factory/records/__tests__/record-repository.ts'
import { readStream } from '../factory/records/read-stream.ts'
import { LOT_DEFINITION } from '../lib/command-map/definitions/lot.constants.ts'
import { lotPrime } from './lot-prime.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { FactoryRecord } from '../factory/records/records.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const SCHEMAS = schemasOf({ root: 'prime.schema.json' })

const NOTE = {
	summary: 'the check is written',
	left: [{ text: 'the doc page is left' }, { text: 'one more case', at: 'src/a.ts:3' }],
}
const LATER = { summary: 'the page is written', left: [] }

/** Starts `name` and answers its run. */
function runOfStart(params: { lot: StationLot; name: string }): string {
	const started = station(params.lot, ['start', params.name, '--json'])
	return (JSON.parse(started.output) as { run: string }).run
}

/** Ends the run of `name`, with a hand-off holding `note` when one is given. */
function endRun(params: { lot: StationLot; name: string; run: string; note?: object }): void {
	const { lot, name, run, note } = params
	const file = join(lot.workspace.workspace, 'handoff.json')
	if (note !== undefined) writeFileSync(file, JSON.stringify(note))
	const words = ['end', name, '--run', run, ...(note === undefined ? [] : ['--handoff', file])]
	const ended = station(lot, words)
	if (ended.exitCode !== 0) throw new Error(`the end failed: ${ended.output}`)
}

/** A start and an end of `name`; the run. */
function ranStation(params: { lot: StationLot; name: string; note?: object }): string {
	const run = runOfStart(params)
	endRun({ ...params, run })
	return run
}

function heldRecordsOf(lot: StationLot, stream = `lots/${lot.name}`): FactoryRecord[] {
	const read = readStream({ root: lot.workspace.repository, stream, visibility: 'shared' })
	return read.ok ? read.records.map(({ value }) => value as FactoryRecord) : []
}

/** The exit and the hand-off lines of the text prime. */
function textOfPrime(lot: StationLot) {
	const result = lotPrime({ cwd: lot.cwd, argv: [lot.name] })
	const lines = result.output.split('\n')
	const first = lines.findIndex((line) => /^(! )?hand-off/.test(line))
	const shown = lines.filter((line) => /^(! )?hand-off|^ {2}(left:|older:|a newer)/.test(line))
	return {
		exitCode: result.exitCode,
		lines: shown,
		followsStation: first > 0 && lines[first - 1].startsWith('station '),
	}
}

/** The `handoff` of the `--json` prime and its faults against the schema. */
function jsonOfPrime(lot: StationLot) {
	const result = lotPrime({ cwd: lot.cwd, argv: [lot.name, '--json'] })
	const json = JSON.parse(result.output) as { handoff?: unknown }
	const faults = faultLinesOf({
		faults: schemaFaultsOf({ value: json, schema: SCHEMAS['prime.schema.json'], schemas: SCHEMAS }),
	})
	return { exitCode: result.exitCode, faults, handoff: json.handoff ?? 'absent' }
}

function headOf(params: { name: string; at: string | undefined; summary: string }): string {
	return `hand-off from ${params.name} (${params.at}): ${params.summary}`
}

describe('lot prime with hand-offs', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('P1, P4: none prints nothing; of two, the one that ended last, after the station line', () => {
		const lot = createStationLot()
		ranStation({ lot, name: 'implement' })
		const none = { text: textOfPrime(lot).lines, json: jsonOfPrime(lot).handoff }
		ranStation({ lot, name: 'implement', note: LATER })
		ranStation({ lot, name: 'second', note: NOTE })
		const at = heldRecordsOf(lot)[1]?.writtenAt

		expect({ none, text: textOfPrime(lot), json: jsonOfPrime(lot) }).toEqual({
			none: { text: [], json: 'absent' },
			text: {
				exitCode: 0,
				lines: [
					headOf({ name: 'second', at, summary: NOTE.summary }),
					'  left: the doc page is left',
					'  left: one more case (at src/a.ts:3)',
				],
				followsStation: true,
			},
			json: {
				exitCode: 0,
				faults: [],
				handoff: { station: 'second', at, ...NOTE },
			},
		})
	})

	it('P1: of two overlapping runs, the one that ended last, not the one started last', () => {
		const lot = createStationLot()
		const first = ranStation({ lot, name: 'implement', note: NOTE })
		ranStation({ lot, name: 'second', note: LATER })
		// the walk starts one station at a time: the first run's end is moved after the second's, as when they overlap
		const events = readFileSync(lot.eventsFile, 'utf8').trimEnd().split('\n')
		const position = events.findIndex(
			(line) => line.includes('"station.end"') && line.includes(`"run":"${first}"`),
		)
		const [end = '{}'] = events.splice(position, 1)
		const later = { ...(JSON.parse(end) as object), at: new Date(Date.now() + 1000).toISOString() }
		writeFileSync(lot.eventsFile, `${[...events, JSON.stringify(later)].join('\n')}\n`)
		const at = heldRecordsOf(lot)[0]?.writtenAt

		expect(jsonOfPrime(lot).handoff).toEqual({ station: 'implement', at, ...NOTE })
	})

	it('P2: the last one superseded → the newer', () => {
		const lot = createStationLot()
		const run = ranStation({ lot, name: 'implement', note: NOTE })
		endRun({ lot, name: 'implement', run, note: LATER })
		const at = heldRecordsOf(lot)[1]?.writtenAt

		expect(jsonOfPrime(lot).handoff).toEqual({ station: 'implement', at, ...LATER })
	})

	it("P2b: A ended without a note, B with one, then A's note added → B's", () => {
		const lot = createStationLot()
		const first = ranStation({ lot, name: 'implement' })
		ranStation({ lot, name: 'second', note: NOTE })
		endRun({ lot, name: 'implement', run: first, note: LATER })
		const at = heldRecordsOf(lot)[0]?.writtenAt

		expect(jsonOfPrime(lot).handoff).toEqual({ station: 'second', at, ...NOTE })
	})

	it("P2c, P7: B and C ended since without a note → A's, both named", () => {
		const lot = createStationLot()
		ranStation({ lot, name: 'implement', note: LATER })
		ranStation({ lot, name: 'second' })
		ranStation({ lot, name: 'third' })
		const at = heldRecordsOf(lot)[0]?.writtenAt

		expect({ text: textOfPrime(lot).lines, json: jsonOfPrime(lot) }).toEqual({
			text: [
				headOf({ name: 'implement', at, summary: LATER.summary }),
				'  older: second, third ended since without a hand-off',
			],
			json: {
				exitCode: 0,
				faults: [],
				handoff: {
					station: 'implement',
					at,
					...LATER,
					endedSince: ['second', 'third'],
				},
			},
		})
	})

	it('P3: a record whose run has no end, after an ended one → the ended one', () => {
		const lot = createStationLot()
		ranStation({ lot, name: 'implement', note: NOTE })
		const run = ranStation({ lot, name: 'second', note: LATER })
		const events = readFileSync(lot.eventsFile, 'utf8').split('\n')
		const kept = events.filter(
			(line) => !(line.includes('"station.end"') && line.includes(`"run":"${run}"`)),
		)
		writeFileSync(lot.eventsFile, kept.join('\n'))
		const at = heldRecordsOf(lot)[0]?.writtenAt

		expect(jsonOfPrime(lot).handoff).toEqual({ station: 'implement', at, ...NOTE })
	})

	it('P5, P7: a damaged stream → the ! line and unreadable, exit 0', () => {
		const lot = createStationLot()
		git({
			root: lot.workspace.repository,
			args: ['update-ref', `refs/atelier/lots/${lot.name}`, 'HEAD'],
		})
		const text = textOfPrime(lot)

		expect({
			exitCode: text.exitCode,
			lines: text.lines.map((line) => line.replace(/: .*/, ': why')),
			json: jsonOfPrime(lot),
		}).toEqual({
			exitCode: 0,
			lines: ['! hand-off not read: why'],
			json: {
				exitCode: 0,
				faults: [],
				handoff: { unreadable: expect.stringContaining('damaged') },
			},
		})
	})

	it('P6: a record of a newer kind version after a known one → the known one and one line', () => {
		const lot = createStationLot()
		ranStation({ lot, name: 'implement', note: LATER })
		const [held] = heldRecordsOf(lot)
		if (held !== undefined)
			commitRecordByHand(
				lot.workspace.repository,
				{ ...held, id: '01MAS3HPG00000000000000009', kindVersion: 2 },
				`refs/atelier/lots/${lot.name}`,
			)

		expect({ text: textOfPrime(lot).lines, json: jsonOfPrime(lot) }).toEqual({
			text: [
				headOf({ name: 'implement', at: held?.writtenAt, summary: LATER.summary }),
				'  a newer cli wrote a record not shown',
			],
			json: {
				exitCode: 0,
				faults: [],
				handoff: { station: 'implement', at: held?.writtenAt, ...LATER, newer: true },
			},
		})
	})

	it('P8, P9: a lot id holding capitals shows its hand-off; one holding # prints as today', () => {
		const capitals = createStationLot({ name: '0171-Repo-Subscribe' })
		ranStation({ lot: capitals, name: 'implement', note: LATER })
		const [held] = heldRecordsOf(capitals, 'lots/0171-repo-subscribe')
		const shown = jsonOfPrime(capitals).handoff
		const hash = createStationLot({ name: '0171-repo#subscribe' })
		const run = runOfStart({ lot: hash, name: 'implement' })
		stationOfGoneWorktree({ lot: hash, words: ['end', 'implement', '--run', run] })

		expect({
			shown,
			text: textOfPrime(hash).lines,
			json: jsonOfPrime(hash).handoff,
		}).toEqual({
			shown: { station: 'implement', at: held?.writtenAt, ...LATER },
			text: [],
			json: 'absent',
		})
	})

	it('M2: the lot command states that prime shows the hand-off', () => {
		expect(JSON.stringify(LOT_DEFINITION)).toContain(
			'the hand-off of the last ended station that left one',
		)
	})
})
