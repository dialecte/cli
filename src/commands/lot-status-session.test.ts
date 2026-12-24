/**
 * The session line and block of `lot status` (CB1 section 4, step 4): the five forms of the line in the head right after
 * the station line, its own slot (a state with the line prints the base's lines plus the line; a state without it keeps
 * its budget), the `session` block of `--json`, and `lotStatusOfInput` answering from the `events` it is given.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { playedLot } from '../../test/lot-prime-workspace.ts'
import { sessionStart, sessionTimeOf } from '../../test/lot-session-events.ts'
import { SESSION_EARLY } from '../../test/lot-session-run.constants.ts'
import { dueLot, lastRunOf, renewOf, sessionStartOf } from '../../test/lot-session-run.ts'
import { withJson, withLines } from '../../test/lot-start-workspace.ts'
import { createStationLot } from '../../test/lot-station-workspace.ts'
import { schemasOf } from '../../test/schema-closure.ts'
import { playMoves } from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { faultLinesOf, schemaFaultsOf } from '../factory/json-schema/schema-faults.ts'
import { readStoreEntries } from '../lib/handover/handover-store-read.ts'
import { readCheckedLotState, registryOfLotFolder } from '../lib/store/lot-records.ts'
import { lotStatusOfInput } from './lot-status.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { JsonSchema } from '../factory/json-schema/json-schema.types.ts'
import type { LotEvent } from '../lib/events/event.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const PARENT = '0005-repo-parent'
const ONE_STEP = [{ station: 'implementer', step: 1, exit: 0 }]
function noneStartedOf(name: string) {
	return `session (none started: dialecte lot session ${name} start)`
}

/** The lines of `lot status <lot>` (text form). */
function linesOf(lot: StationLot): string[] {
	return withLines(runLot({ cwd: lot.cwd, argv: ['status', lot.name] })).lines
}

/** The `session` of `lot status <lot> --json`; undefined when the key is absent. */
function sessionOf(lot: StationLot): unknown {
	const { json } = withJson(runLot({ cwd: lot.cwd, argv: ['status', lot.name, '--json'] }))
	return (json as { session?: unknown }).session
}

/** The lot is stacked on a parent (its stack.json names it). */
function stackOn(params: { lot: StationLot; parent: string }): void {
	writeFileSync(
		join(params.lot.lotFolder, 'stack.json'),
		JSON.stringify({ schema: 1, parent: params.parent }),
	)
}

/** The lot changed its scope: one dropped path. */
function dropScope(lot: StationLot): void {
	const change = { schema: 1, at: '2026-11-14T10:00:00.000Z', op: 'drop', paths: ['x.md'] }
	writeFileSync(join(lot.lotFolder, 'scope-changes.jsonl'), `${JSON.stringify(change)}\n`)
}

type FormRow = { title: string; build: () => StationLot; line: (lot: StationLot) => string }

const FORM_ROWS: FormRow[] = [
	{
		title: 'a session recorded, not due',
		build() {
			const lot = createStationLot({ repositoryIsWorktree: true })
			sessionStartOf({ lot, now: SESSION_EARLY })
			playMoves({ lot, moves: ONE_STEP })
			return lot
		},
		line: () => 'session: 1 step, 0 review rounds (renew at 2 / 2) · tokens n/a',
	},
	{
		title: 'none recorded, not due',
		build: () => playedLot({ moves: ONE_STEP }),
		line: (lot) =>
			`${noneStartedOf(lot.name)}: 1 step, 0 review rounds (renew at 2 / 2) · tokens n/a`,
	},
	{
		title: 'due, none recorded, nothing running: the renew command',
		build: () => dueLot(),
		line: (lot) =>
			`${noneStartedOf(lot.name)}: 2 steps, 0 review rounds: renew due (steps) · tokens n/a · dialecte lot renew ${lot.name}`,
	},
	{
		title: 'due, a station running: it names the running station, no renew a refusal would meet',
		build: () => dueLot({ open: 'implementer' }),
		line: (lot) =>
			`session (none started): 2 steps, 0 review rounds: renew due (steps) · tokens n/a · renew after implementer ends (run ${lastRunOf(lot).run})`,
	},
	{
		title: 'a renew recorded: a fresh session from lot prime',
		build() {
			const lot = dueLot()
			renewOf({ lot })
			return lot
		},
		line: (lot) =>
			`session: renew recorded 2026-11-09T12:00:00.000Z (budget): a fresh session from dialecte lot prime ${lot.name}`,
	},
]

describe('lot status, the session line', { timeout: STORE_CASE_TIMEOUT }, () => {
	for (const row of FORM_ROWS)
		it(`${row.title} -> the line right after the station line, exact`, () => {
			const lot = row.build()
			const lines = linesOf(lot)

			expect({ station: lines[1]?.startsWith('station '), session: lines[2] }).toEqual({
				station: true,
				session: row.line(lot),
			})
		})

	it('a simulated lot (no station line) -> the line right after the state line', () => {
		const lot = playedLot({ moves: [], simulated: true })

		expect(linesOf(lot).slice(0, 2)).toEqual([
			expect.stringContaining(` working since `),
			`${noneStartedOf(lot.name)}: 0 steps, 0 review rounds (renew at 2 / 2) · tokens n/a`,
		])
	})

	it('a simulated lot with a running station and no session started -> the none-started line, no start command, running station in the block', () => {
		const lot = playedLot({ moves: [], simulated: true })
		playMoves({ lot, moves: [{ open: 'implementer', step: 1 }] })
		const session = sessionOf(lot) as { started: unknown; running: { station: string } | null }

		expect({
			line: linesOf(lot)[1],
			started: session.started,
			running: session.running?.station,
		}).toEqual({
			line: 'session (none started): 0 steps, 0 review rounds (renew at 2 / 2) · tokens n/a',
			started: null,
			running: 'implementer',
		})
	})
})

describe("lot status, the session line's own slot (D4)", { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a stacked lot with no design and no below line -> the base lines plus the session line, next kept, also given up as on the base', () => {
		const lot = playedLot({ moves: ONE_STEP })
		stackOn({ lot, parent: PARENT })

		expect(linesOf(lot)).toEqual([
			`${lot.name} working since 2026-11-08T10:00:00.000Z`,
			'station test-writer step 1 of 1 · round -/2 · effort medium',
			`${noneStartedOf(lot.name)}: 1 step, 0 review rounds (renew at 2 / 2) · tokens n/a`,
			`stack: on ${PARENT} (no change request yet)`,
			'checks: link missing',
			`next: dialecte lot station ${lot.name} start test-writer --step 1`,
		])
	})

	const CLOSED_ROWS: {
		state: 'committed' | 'canceled' | 'failed'
		lines: (name: string) => string[]
	}[] = [
		{
			state: 'committed',
			lines: (name) => [
				`${name} committed since 2026-11-08T10:00:00.000Z`,
				`stack: on ${PARENT} (no change request yet)`,
				'step 1 of 3',
				'scope: dropped x.md',
				'checks: link missing',
			],
		},
		{
			state: 'canceled',
			lines: (name) => [
				`${name} canceled since 2026-11-08T10:00:00.000Z`,
				`stack: on ${PARENT} (no change request yet)`,
				'step 1 of 3',
				'scope: dropped x.md',
				'checks: link missing',
			],
		},
		{
			state: 'failed',
			lines: (name) => [
				`${name} failed since 2026-11-08T10:00:00.000Z`,
				`stack: on ${PARENT} (no change request yet)`,
				'scope: dropped x.md',
				'checks: link missing',
				`next: dialecte lot stop ${name} --reason <text>`,
			],
		},
	]
	for (const row of CLOSED_ROWS)
		it(`a ${row.state} stacked lot with a scope change -> no session line, session null, the same STATUS_MAX_LINES lines as on the base`, () => {
			const lot = createStationLot({ state: row.state, repositoryIsWorktree: true })
			stackOn({ lot, parent: PARENT })
			dropScope(lot)

			expect({ lines: linesOf(lot), session: sessionOf(lot) }).toEqual({
				lines: row.lines(lot.name),
				session: null,
			})
		})
})

/** The session of a status JSON checked against the session definition of the lot-status schema. */
function schemaFaultsOfSession(session: unknown): string[] {
	const schemas = schemasOf({ root: 'lot-status.schema.json' })
	const sessionDefinition: JsonSchema = { $ref: 'lot-status.schema.json#/$defs/session' }
	try {
		return faultLinesOf({
			faults: schemaFaultsOf({
				value: session,
				schema: sessionDefinition,
				schemas: { ...schemas, '(session definition)': sessionDefinition },
			}),
		})
	} catch (error) {
		return [String(error)]
	}
}

describe('lot status --json, the session block', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a due lot with a station running -> the block of its counts, due, tokens and the running start, valid against the session definition', () => {
		const lot = dueLot({ open: 'implementer' })
		const session = sessionOf(lot)

		expect({ session, faults: schemaFaultsOfSession(session) }).toEqual({
			session: {
				started: null,
				steps: 2,
				rounds: 0,
				stations: 2,
				tokens: { value: null, exact: false, notExact: 2, stations: 2 },
				budget: { steps: 2, rounds: 2 },
				due: 'steps',
				renew: null,
				running: {
					run: lastRunOf(lot).run,
					station: 'implementer',
					at: lastRunOf(lot).at,
				},
			},
			faults: [],
		})
	})

	it('a recorded session, then a renewal -> started and renew in the block, valid against the session definition', () => {
		const lot = dueLot()
		sessionStartOf({ lot, now: SESSION_EARLY })
		renewOf({ lot })
		const session = sessionOf(lot)

		expect({ session, faults: schemaFaultsOfSession(session) }).toMatchObject({
			session: {
				started: { at: SESSION_EARLY.toISOString(), hosts: [] },
				renew: { at: '2026-11-09T12:00:00.000Z', reason: 'budget', forced: false, partial: false },
				running: null,
			},
			faults: [],
		})
	})
})

/** `lotStatusOfInput` over the lot as its one reader reads it, given `events` or not. */
function statusOfEvents(params: { lot: StationLot; events?: readonly LotEvent[] }) {
	const registry = registryOfLotFolder(params.lot.lotFolder)
	const entries = readStoreEntries(registry)
	const checked = readCheckedLotState({ lotFolder: params.lot.lotFolder, registry, entries })
	if (checked === undefined || !('input' in checked)) throw new Error('the lot does not read')
	return lotStatusOfInput({
		input: checked.input,
		keep: checked.keep,
		lotFolder: params.lot.lotFolder,
		entries,
		events: params.events,
	})
}

describe('lotStatusOfInput, events? and the session', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('events that differ from the file -> the session answers from them; without events -> from the file', () => {
		const lot = dueLot()
		const given = [sessionStart({ second: 1, hosts: ['an-agent'] })]

		expect({
			given: statusOfEvents({ lot, events: given }).session,
			fromFile: statusOfEvents({ lot }).session,
		}).toMatchObject({
			given: {
				started: { at: sessionTimeOf({ second: 1 }), hosts: ['an-agent'] },
				steps: 0,
				stations: 0,
				due: null,
				running: null,
			},
			fromFile: { started: null, steps: 2, stations: 2, due: 'steps' },
		})
	})
})
