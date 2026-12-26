/**
 * A `tdd green` that names its tests checks no claim: while the lot waits for a whole green, a passing one says so
 * in one line after its summary (the key `note` with `--json`), and `lot status` goes on asking for the green. No
 * line and no key on a whole green, while a station runs, with no station recorded, outside a lot, or on a refusal.
 */
import { appendFileSync } from 'node:fs'

import { recordWalkUpTo } from '../../test/lot-station-workspace.ts'
import { eventOf } from '../../test/report-events.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { ADD_CODE, ADD_FILE, ADD_TEST_FILE, TDD_NOW } from '../../test/step-events-tdd.constants.ts'
import { createPlainTddCheckout, createTddLot } from '../../test/step-events-tdd.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StepLot } from '../../test/step-events-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOTE =
	'tdd green: this run named its tests, so it checks no claim; the lot still waits for a whole run: dialecte tdd green with no file named'
const NOTE_START = 'this run named its tests'
const CASE_TARGET = `${ADD_TEST_FILE}::add > one plus two → three`

function tdd(params: { cwd: string; argv: string[] }) {
	return runTdd({ cwd: params.cwd, argv: params.argv, now: () => TDD_NOW })
}

/** The station events of `kinds` for step 1, as the station verbs write them. */
function recordStation(params: { lot: StepLot; station: string; kinds: string[] }): void {
	const { lot, station, kinds } = params
	for (const kind of kinds) {
		const event = eventOf({
			id: `ev-${station}-${kind}`,
			at: new Date().toISOString(),
			kind,
			lot: lot.name,
			run: `${station}-1`,
			station,
			step: 1,
		})
		appendFileSync(lot.eventsFile, `${JSON.stringify(event)}\n`)
	}
}

/** A lot whose red is recorded by its test writer's run. */
async function redLot(): Promise<StepLot> {
	const lot = createTddLot()
	recordStation({ lot, station: 'test-writer', kinds: ['station.start'] })
	const red = await tdd({ cwd: lot.worktree, argv: ['red'] })
	expect(red.exitCode).toBe(0)
	recordStation({ lot, station: 'test-writer', kinds: ['station.end'] })

	return lot
}

function writeImplementation(root: string): void {
	writeFiles({ root, files: { [ADD_FILE]: ADD_CODE } })
}

/** The walk up to the implementer of step 1, then its station events of `kinds`. */
function recordImplementer(params: { lot: StepLot; kinds: string[] }): void {
	const { lot, kinds } = params
	recordWalkUpTo({ lot, station: 'implementer', step: 1 })
	recordStation({ lot, station: 'implementer', kinds })
}

/** A lot whose implementer ended with the code written: the walk waits for a whole green. */
async function waitingLot(): Promise<StepLot> {
	const lot = await redLot()
	writeImplementation(lot.worktree)
	recordImplementer({ lot, kinds: ['station.start', 'station.end'] })

	return lot
}

/** The walk's next station of the lot, as `lot status --json` gives it. */
function walkOf(lot: StepLot): { kind: string; check: string | null; why: string } {
	const status = runLot({ cwd: lot.worktree, argv: ['status', lot.name, '--json'] })

	return JSON.parse(status.output).station
}

/** What a green printed: its last line, or with `--json` its `note`. */
function noteOf(params: { output: string; json: boolean }): unknown {
	return params.json ? JSON.parse(params.output).note : params.output.split('\n').at(-1)
}

const NAMED_ROWS: [string, { target: string; json: boolean }][] = [
	[
		'a named file → the line that names the whole run comes last',
		{ target: ADD_TEST_FILE, json: false },
	],
	['a named case → the same line', { target: CASE_TARGET, json: false }],
	[
		'a named file with --json → the same line under the key note',
		{ target: ADD_TEST_FILE, json: true },
	],
	[
		'a named case with --json → the same line under the key note',
		{ target: CASE_TARGET, json: true },
	],
]

type SilentRow = {
	/** The lot or checkout the green runs in. */
	arrange: () => Promise<{ cwd: string; lot?: StepLot }>
	targets: string[]
	exitCode: number
	/** The walk's next before the run, its kind and the check it asks; none outside a lot. */
	walk?: string
}

const SILENT_ROWS: [string, SilentRow][] = [
	[
		'a whole green of a lot waiting for one → no line, no key',
		{ arrange: arrangeWaiting, targets: [], exitCode: 0, walk: 'check tdd-green' },
	],
	[
		'a named green while the implementer runs → no line, no key',
		{ arrange: arrangeRunning, targets: [ADD_TEST_FILE], exitCode: 0, walk: 'running' },
	],
	[
		'a named green in a lot with no station recorded → no line, no key',
		{ arrange: arrangeNoStation, targets: [ADD_TEST_FILE], exitCode: 0, walk: 'unknown' },
	],
	[
		'a named green outside a lot → no line, no key',
		{ arrange: arrangePlain, targets: [ADD_TEST_FILE], exitCode: 0 },
	],
	[
		'a refused named green of a lot waiting for one → no line, no key',
		{ arrange: arrangeRefused, targets: [ADD_TEST_FILE], exitCode: 1, walk: 'check tdd-green' },
	],
	// guard
	[
		'a named green after a whole green closed the claim → no line, no key',
		{ arrange: arrangeClosed, targets: [ADD_TEST_FILE], exitCode: 0, walk: 'snapshot' },
	],
	// guard
	[
		'a named green while the walk asks the red check → no line, no key',
		{ arrange: arrangeRedAsked, targets: [ADD_TEST_FILE], exitCode: 0, walk: 'check tdd-red' },
	],
]

async function arrangeWaiting() {
	const lot = await waitingLot()

	return { cwd: lot.worktree, lot }
}

async function arrangeClosed() {
	const lot = await waitingLot()
	const whole = await tdd({ cwd: lot.worktree, argv: ['green'] })
	expect(whole.exitCode).toBe(0)

	return { cwd: lot.worktree, lot }
}

async function arrangeRedAsked() {
	const lot = await redLot()
	writeImplementation(lot.worktree)

	return { cwd: lot.worktree, lot }
}

async function arrangeRunning() {
	const lot = await redLot()
	writeImplementation(lot.worktree)
	recordImplementer({ lot, kinds: ['station.start'] })

	return { cwd: lot.worktree, lot }
}

async function arrangeNoStation() {
	const lot = createTddLot()
	const red = await tdd({ cwd: lot.worktree, argv: ['red'] })
	expect(red.exitCode).toBe(0)
	writeImplementation(lot.worktree)

	return { cwd: lot.worktree, lot }
}

async function arrangePlain() {
	const cwd = createPlainTddCheckout()
	const red = await tdd({ cwd, argv: ['red'] })
	expect(red.exitCode).toBe(0)
	writeImplementation(cwd)

	return { cwd }
}

/** The claim waits, the code is still the stub. */
async function arrangeRefused() {
	const lot = await redLot()
	recordImplementer({ lot, kinds: ['station.start', 'station.end'] })

	return { cwd: lot.worktree, lot }
}

describe('a tdd green that names its tests', { timeout: HELPER_SCENARIO_TIMEOUT }, () => {
	it.each(NAMED_ROWS)('%s', async (_title, { target, json }) => {
		const lot = await waitingLot()
		const argv = ['green', target, ...(json ? ['--json'] : [])]

		const green = await tdd({ cwd: lot.worktree, argv })
		const walk = walkOf(lot)

		expect({
			exitCode: green.exitCode,
			note: noteOf({ output: green.output, json }),
			walk: [walk.kind, walk.check],
		}).toEqual({
			exitCode: 0,
			note: NOTE,
			walk: ['check', 'tdd-green'],
		})
	})

	it.each(SILENT_ROWS)('%s', async (_title, row) => {
		const { cwd, lot } = await row.arrange()
		const next = lot && walkOf(lot)
		const walk = next && [next.kind, next.check].filter(Boolean).join(' ')

		const plain = await tdd({ cwd, argv: ['green', ...row.targets] })
		// the walk may have moved with the first run: the second is judged on the output alone
		const asJson = await tdd({ cwd, argv: ['green', ...row.targets, '--json'] })

		expect({
			walk,
			exits: [plain.exitCode, asJson.exitCode],
			line: plain.output.includes(NOTE_START),
			keys: Object.keys(JSON.parse(asJson.output)).includes('note'),
		}).toEqual({
			walk: row.walk,
			exits: [row.exitCode, row.exitCode],
			line: false,
			keys: false,
		})
	})
})
