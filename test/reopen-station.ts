/**
 * The helpers of the reopen-at-a-station-start cases (RW-1 step 2): the words of a `--reopen` start, the records a
 * lot holds after it, the state it reads, and the lines of the verb matched by their template.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { readEvents } from '../src/lib/events/read-events.ts'
import { LANDING_FILE } from '../src/lib/handover/land-lot.constants.ts'
import { readLanding } from '../src/lib/handover/land-record.ts'
import { readLotStateInput, registryOfLotFolder } from '../src/lib/store/lot-records.ts'
import { lotState } from '../src/lib/store/lot-state.ts'
import { REOPEN_REASON_LIMIT } from '../src/lib/store/reopen-lot.constants.ts'
import { readStationNext } from '../src/lib/store/station-records.ts'
import { STORE_FILES } from '../src/lib/store/store.constants.ts'
import { appendTransition, readTransitions } from '../src/lib/store/transitions.ts'
import { recordingHost } from './land-lot.ts'
import { writeApproval } from './reopen-lot-rounds.ts'
import { LANDED_NUMBER, LANDED_URL, REOPEN_REASON, VERB_NOW } from './reopen-lot.constants.ts'
import { reopenHost, startIn } from './reopen-lot.ts'
import { ANY_TEXT_PATTERN, OVERLONG_REASON_EXTRA } from './reopen-station.constants.ts'
import { questionOf } from './store-records.ts'

import type { LotEvent } from '../src/lib/events/event.types.ts'
import type { Transition } from '../src/lib/store/store.types.ts'
import type { OutputLine, RefusedStart, ReopenWordsParams } from './reopen-station.types.ts'

/** The words after `lot station <lot>` of a start with `--reopen`: test-writer, `--step 1` and the given reason unless said. */
export function reopenWords(params: ReopenWordsParams = {}): string[] {
	const step = params.step === undefined ? 1 : params.step
	const reason = params.reason === undefined ? REOPEN_REASON : params.reason
	return [
		'start',
		params.station ?? 'test-writer',
		...(step === null ? [] : ['--step', String(step)]),
		...(reason === null ? [] : ['--reopen', reason]),
	]
}

/** A reason one character over the limit. */
export function overlongReason(): string {
	return 'x'.repeat(REOPEN_REASON_LIMIT + OVERLONG_REASON_EXTRA)
}

/** The events and the transitions the lot folder holds now. */
export function recordsOf(params: { lotFolder: string }): {
	events: LotEvent[]
	transitions: Transition[]
} {
	return {
		events: readEvents({ file: join(params.lotFolder, STORE_FILES.events) }).events,
		transitions: readTransitions({ lotFolder: params.lotFolder }),
	}
}

/** The station starts of `events`, as the fields a row compares. */
export function startsOf(events: readonly LotEvent[]): Record<string, unknown>[] {
	return events
		.filter((event) => event.kind === 'station.start')
		.map(function startFields(event) {
			const fields = event as unknown as Record<string, unknown>
			return {
				station: fields.station,
				step: fields.step,
				...(fields.reopen !== undefined && { reopen: fields.reopen }),
			}
		})
}

/** The state `lotState` reads of the lot folder now. */
export function stateNameOf(params: { lotFolder: string }): string | undefined {
	const input = readLotStateInput({
		lotFolder: params.lotFolder,
		registry: registryOfLotFolder(params.lotFolder),
	})
	return input === undefined ? undefined : lotState(input).state
}

/** The bytes of the lot's `landing.json`; undefined when it holds none. */
export function landingBytesOf(params: { lotFolder: string }): string | undefined {
	try {
		return readFileSync(join(params.lotFolder, LANDING_FILE), 'utf8')
	} catch {
		return undefined
	}
}

/**
 * Whether `output` holds the line of `template` with `values` filled; a placeholder the row leaves out stands for any
 * text (a value the design does not fix: a folder, a tip).
 */
export function holdsLine(params: { output: string; line: OutputLine }): boolean {
	const { template, values } = params.line
	const pattern = template
		.split(/(\{\w+\})/)
		.map(function patternOf(part) {
			const name = /^\{(\w+)\}$/.exec(part)?.[1]
			if (name === undefined) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
			return values[name] === undefined
				? ANY_TEXT_PATTERN
				: values[name].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
		})
		.join('')
	return new RegExp(pattern).test(params.output)
}

/** The run of the first station start the lot folder holds; undefined when none. */
export function startRunOf(params: { lotFolder: string }): unknown {
	return recordsOf(params).events.find((event) => event.kind === 'station.start')?.run
}

/** The walk of the lot folder now (`lot status` reads it); undefined when the lot reads no state or is simulated. */
export function walkOf(params: { lotFolder: string }) {
	const input = readLotStateInput({
		lotFolder: params.lotFolder,
		registry: registryOfLotFolder(params.lotFolder),
	})
	return input === undefined
		? undefined
		: (readStationNext({ lotFolder: params.lotFolder, input }) ?? undefined)
}

/** What the reopen transition of a lot landed at `lot.head` holds: placed at `station`, step 1, reopen round `round`. */
export function expectedTransitionOf(params: {
	lot: { lotFolder: string; head: string }
	before: { position: { of: number } }
	station: string
	round: number
}) {
	const landing = readLanding({ lotFolder: params.lot.lotFolder })
	return {
		state: 'working',
		cause: { kind: 'reopen', by: 'host', reason: REOPEN_REASON },
		position: { step: 1, of: params.before.position.of, station: params.station, round: null },
		reopened: {
			number: LANDED_NUMBER,
			url: LANDED_URL,
			head: params.lot.head,
			landedAt: landing?.at,
			round: params.round,
		},
	}
}

/** The transitions written after the first `count`, as the fields a row compares. */
export function newTransitionsOf(params: { lot: { lotFolder: string }; count: number }) {
	return recordsOf(params.lot)
		.transitions.slice(params.count)
		.map(({ state, cause, position, reopened }) => ({ state, cause, position, reopened }))
}

/** The host of a row whose landed head `lot` has approved: change request #7 ready and queued at it, calls recorded. */
export function approvedQueuedHost(params: {
	lot: { lotFolder: string; head: string }
	refusals?: Parameters<typeof reopenHost>[0]['refusals']
}) {
	writeApproval({ lot: params.lot, head: params.lot.head })
	return reopenHost({
		head: params.lot.head,
		draft: false,
		queued: true,
		refusals: params.refusals,
	})
}

/** A question transition appended to the lot (an open question): the lot reads input-required. */
export function writeQuestion(params: { lot: { lotFolder: string } }): void {
	appendTransition({
		lotFolder: params.lot.lotFolder,
		next: function questionTransition({ last }) {
			return {
				at: last?.at ?? '',
				lot: last?.lot ?? '',
				state: 'working',
				position: last?.position ?? { step: 0, of: 1, station: null, round: null },
				cause: { kind: 'question', by: 'engine', reason: 'a question' },
				question: questionOf(1),
				simulated: last?.simulated ?? false,
			}
		},
	})
}

/**
 * The facts of a refused or failed start: its exit code, its lines, the records written, the state, the host's calls
 * (a refused start with no host given runs against a recording host that must stay untouched).
 */
export function refusedCase(params: RefusedStart): { observed: unknown; expected: unknown } {
	const { lot } = params
	const host = params.host ?? { recording: recordingHost(), calls: [] }
	params.before?.()
	const before = recordsOf(lot)
	let result: { exitCode: number; output: string }
	try {
		result = startIn({ lot, words: params.words, now: VERB_NOW, host: host.recording.host })
	} finally {
		params.cleanup?.()
	}
	const lines = typeof params.lines === 'function' ? params.lines() : params.lines
	const after = recordsOf(lot)
	return {
		observed: {
			exitCode: result.exitCode,
			lines: lines.map((line) => holdsLine({ output: result.output, line })),
			written: {
				events: after.events.length - before.events.length,
				transitions: after.transitions.length - before.transitions.length,
			},
			state: stateNameOf(lot),
			calls: host.recording.calls,
		},
		expected: {
			exitCode: params.exitCode ?? 2,
			lines: lines.map(() => true),
			written: params.written ?? { events: 0, transitions: 0 },
			state: params.state,
			calls: host.calls,
		},
	}
}
