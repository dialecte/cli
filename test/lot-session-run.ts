/** Real lots and calls for the `lot session` and `lot renew` tests: a due lot, the verbs run with their seams, the events read back. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { lotRenew } from '../src/commands/lot-renew.ts'
import { lotSession } from '../src/commands/lot-session.ts'
import { runLot } from '../src/commands/lot.ts'
import { computeStateHash } from '../src/lib/gate-records/state-hash.ts'
import { STORE_FILES } from '../src/lib/store/store.constants.ts'
import {
	DUE_FILE,
	ENVELOPE_FIELDS,
	SESSION_KINDS,
	SESSION_LATE,
} from './lot-session-run.constants.ts'
import { createStationLot, eventsOf } from './lot-station-workspace.ts'
import { statusJsonOf } from './lot-status-schema.ts'
import { playMoves } from './station-records-workspace.ts'
import { questionTransitionOf, writeRecordFile } from './store-records.ts'

import { expect } from 'vitest'

import type { CommandResult } from '../src/lib/command-result.types.ts'
import type { DueLotParams, OwnFields } from './lot-session-run.types.ts'
import type { StationLot } from './lot-station-workspace.types.ts'
import type { Move } from './station-records-workspace.types.ts'

/** `lot session <id> start <words>` through its command function, `env` and `now` injected (no marker, `SESSION_LATE`). */
export function sessionStartOf(params: {
	lot: StationLot
	words?: string[]
	env?: NodeJS.ProcessEnv
	now?: Date
}): CommandResult {
	return lotSession({
		cwd: params.lot.cwd,
		argv: [params.lot.name, 'start', ...(params.words ?? [])],
		env: params.env ?? {},
		now: params.now ?? SESSION_LATE,
	})
}

/** `lot renew <id> <words>` through its command function (`SESSION_LATE` unless said). */
export function renewOf(params: { lot: StationLot; words?: string[]; now?: Date }): CommandResult {
	return lotRenew({
		cwd: params.lot.cwd,
		argv: [params.lot.name, ...(params.words ?? [])],
		env: {},
		now: params.now ?? SESSION_LATE,
	})
}

/** The exit and the lines of an answer. */
export function shownOf(result: CommandResult): {
	exitCode: number
	lines: string[]
} {
	return { exitCode: result.exitCode, lines: result.output.split('\n') }
}

/** The output read as JSON; the text itself when it is not JSON (a refusal then fails on the assertion). */
export function jsonOrText(result: CommandResult): unknown {
	try {
		return JSON.parse(result.output)
	} catch {
		return result.output
	}
}

/** The events file as bytes' text; empty when there is none. */
export function eventsTextOf(lot: StationLot): string {
	return existsSync(lot.eventsFile) ? readFileSync(lot.eventsFile, 'utf8') : ''
}

/** The session starts and renewals the lot's events hold, without the envelope fields no row compares. */
export function recordedOf(lot: StationLot): OwnFields[] {
	return eventsOf(lot)
		.filter((event) => SESSION_KINDS.includes(event.kind))
		.map((event) =>
			Object.fromEntries(Object.entries(event).filter(([key]) => !ENVELOPE_FIELDS.includes(key))),
		)
}

/** The `next` of `lot status <id> --json`: the line `lot session start` prints under its own. */
export function statusNextOf(lot: StationLot): string {
	const result = runLot({ cwd: lot.cwd, argv: ['status', lot.name, '--json'] })
	// the output is a document of the status schema, whichever branch the verb printed
	expect(statusJsonOf(result).faults).toEqual([])
	return (JSON.parse(result.output) as { next: string }).next
}

/** The run of the last station start the lot's events hold. */
export function lastRunOf(lot: StationLot): { run: string; at: string } {
	const start = eventsOf(lot)
		.filter((event) => event.kind === 'station.start')
		.at(-1)
	if (start === undefined) throw new Error('no station start recorded')
	return { run: String(start.run), at: start.at }
}

/** Makes an events file that cannot be written: a folder stands at its path. */
export function blockEventsFile(lot: StationLot): void {
	mkdirSync(lot.eventsFile, { recursive: true })
}

/**
 * A working lot whose session drove two steps (implementer ends at steps 1 and 2: due by steps), its worktree shaped as
 * asked, then an open station run and an open question when asked.
 */
export function dueLot(params: DueLotParams = {}): StationLot {
	const shape = params.shape ?? 'at-hash'
	const simulated = params.simulated === true
	const lot = createStationLot({
		repositoryIsWorktree: !simulated && shape !== 'gone',
		simulated,
	})
	const hashed = !simulated && (shape === 'at-hash' || shape === 'changed')
	if (hashed) writeFileSync(join(lot.worktree, DUE_FILE), 'a\n')
	const handed = hashed ? computeStateHash(lot.worktree) : undefined
	const moves: Move[] = [
		{ station: 'implementer', step: 1, exit: 0 },
		{
			station: 'implementer',
			step: 2,
			exit: 0,
			...(handed === undefined ? {} : { stateHash: handed }),
		},
	]
	if (params.open === 'implementer') moves.push({ open: 'implementer', step: 3 })
	if (params.open === 'reviewer') moves.push({ open: 'reviewer', round: 1 })
	playMoves({ lot, moves })
	if (shape === 'changed') writeFileSync(join(lot.worktree, DUE_FILE), 'b\n')
	if (params.asked === true)
		writeRecordFile({
			folder: lot.lotFolder,
			name: 'transitions/000002.json',
			text: `${JSON.stringify({ ...questionTransitionOf({ seq: 2, number: 1 }), simulated })}\n`,
		})
	return lot
}

/** The state hash the last station end recorded, and when that end was. */
export function handedByLastEndOf(lot: StationLot): {
	hash: string
	at: string
} {
	const end = eventsOf(lot)
		.filter((event) => event.kind === 'station.end' && typeof event.stateHash === 'string')
		.at(-1)
	if (end === undefined) throw new Error('no station end handed a state over')
	return { hash: String(end.stateHash), at: end.at }
}

/** The state hash of the lot's worktree now. */
export function currentHashOf(lot: StationLot): string {
	return computeStateHash(lot.worktree)
}

/**
 * What `answer` returns. A case wraps its verb calls in it inside `expect(...)`, so a stub that throws `not implemented`
 * throws from inside the assertion (the red the tdd station accepts).
 */
export function observed<T>(answer: () => T): T {
	return answer()
}

/** The text of a file; empty when there is none. */
export function fileTextOf(path: string): string {
	return existsSync(path) ? readFileSync(path, 'utf8') : ''
}

/** The events file text of the lot folder at `lotFolder`. */
export function folderEventsTextOf(lotFolder: string): string {
	return fileTextOf(join(lotFolder, STORE_FILES.events))
}

/** The renewal event a write leaves, whole but for the envelope no row compares (`SESSION_LATE`, due by steps unless said). */
export function renewEventOf(params: { name: string; fields?: Record<string, unknown> }) {
	return {
		kind: 'lot.renew-due',
		lot: params.name,
		by: 'cli',
		at: SESSION_LATE.toISOString(),
		reason: 'budget',
		due: 'steps',
		steps: 2,
		rounds: 0,
		forced: false,
		partial: false,
		running: null,
		...params.fields,
	}
}
