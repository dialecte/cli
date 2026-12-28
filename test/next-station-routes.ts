/**
 * The route-pass check of the walk (`nextStation`): for a row's records, the route the printed next asks for, taken
 * (a passing check, or the named station ended with its passing verdict), and a mirror of the start check's
 * `runAlready` guard. A next is a dead end when taking its route leaves the next unchanged, or when the guard would
 * refuse the round station it names. Shared by the walk's test tables; with the timeline builders they need.
 */
import { nextStation } from '../src/lib/store/next-station.ts'
import { START_AT } from './next-station-routes.constants.ts'

import type { LotStatusStation } from '../src/factory/json-schema/generated/lot-status.schema.generated.ts'
import type {
	CheckName,
	StationRecords,
	StationVerdict,
	TimelineEntry,
} from '../src/lib/store/next-station.types.ts'

let runCounter = 0

/** A fresh run id, counted per module instance (one per test file). */
function nextRun(): string {
	runCounter += 1

	return `run-${runCounter}`
}

/** A station's start and end, as the reader pairs them (a fresh run id unless one is given). */
export function ended(params: {
	station: string
	step?: number
	round?: number
	verdict?: StationVerdict
	exit?: number
	run?: string
	/** The test fingerprint the end hands over. */
	tests?: string
}): TimelineEntry[] {
	const { station, step, round, verdict, exit, tests, run = nextRun() } = params
	const position = {
		...(step === undefined ? {} : { step }),
		...(round === undefined ? {} : { round }),
	}

	return [
		{ kind: 'station.start', run, station, ...position, at: START_AT },
		{
			kind: 'station.end',
			run,
			station,
			...position,
			...(verdict === undefined ? {} : { verdict }),
			...(exit === undefined ? {} : { exit }),
			...(tests === undefined ? {} : { tests }),
		},
	]
}

/** A check entry: passed and not a throwaway unless said, its `stateHash` when given. */
export function checked(params: {
	check: CheckName
	passed?: boolean
	throwaway?: boolean
	stateHash?: string
	/** The test fingerprint a red carries. */
	tests?: string
}): TimelineEntry {
	return {
		kind: 'check',
		check: params.check,
		passed: params.passed ?? true,
		throwaway: params.throwaway ?? false,
		...(params.stateHash === undefined ? {} : { stateHash: params.stateHash }),
		...(params.tests === undefined ? {} : { tests: params.tests }),
	}
}

/** The record the printed route asks for, appended: a passing check, or the named station ended with its passing verdict. */
export function routeTaken(params: {
	timeline: TimelineEntry[]
	next: LotStatusStation
}): TimelineEntry[] | undefined {
	const { timeline, next } = params
	const position = {
		...(next.step === null ? {} : { step: next.step }),
		...(next.round === null ? {} : { round: next.round }),
	}

	if (next.kind === 'check' && next.check === 'tdd-green-and-gate-fast')
		return [...timeline, checked({ check: 'tdd-green' }), checked({ check: 'gate-fast' })]
	// a red run again carries the tests the last review read: the ones it was asked for
	if (next.kind === 'check' && next.check === 'tdd-red')
		return [...timeline, checked({ check: 'tdd-red', tests: testsOfLastReview(timeline) })]
	if (next.kind === 'check' && next.check !== null)
		return [...timeline, checked({ check: next.check as CheckName })]
	if (next.kind === 'station' && next.station !== null) {
		const verdicts: Record<string, StationVerdict | undefined> = {
			'test-reviewer': 'approve',
			reviewer: 'approve',
			'independent-reviewer': 'approve',
			fixer: 'fixed',
		}

		// a test review reads the tests of the last red, as a real one would
		const tests = next.station === 'test-reviewer' ? testsOfLastRed(timeline) : undefined

		return [
			...timeline,
			...ended({ station: next.station, ...position, verdict: verdicts[next.station], tests }),
		]
	}

	return undefined
}

function testsOfLastRed(timeline: TimelineEntry[]): string | undefined {
	for (const entry of [...timeline].reverse())
		if (entry.kind === 'check' && entry.check === 'tdd-red') return entry.tests

	return undefined
}

function testsOfLastReview(timeline: TimelineEntry[]): string | undefined {
	for (const entry of [...timeline].reverse())
		if (entry.kind === 'station.end' && entry.station === 'test-reviewer') return entry.tests

	return undefined
}

/** Mirrors `runAlready` (fixerRefusal/adjudicatorRefusal): a completed end of the same round station after the round's last completed reviewer end. */
export function runsAlready(params: {
	timeline: TimelineEntry[]
	next: LotStatusStation
}): boolean {
	const { timeline, next } = params
	function completed(entry: TimelineEntry): boolean {
		return (
			entry.kind === 'station.end' &&
			(entry.exit === undefined || entry.exit === 0) &&
			entry.verdict !== 'failed' &&
			entry.verdict !== 'limit'
		)
	}
	let lastReview = -1

	timeline.forEach((entry, index) => {
		if (
			completed(entry) &&
			entry.kind === 'station.end' &&
			entry.station === 'reviewer' &&
			entry.round === next.round
		)
			lastReview = index
	})

	return timeline.some(
		(entry, index) =>
			index > lastReview &&
			completed(entry) &&
			entry.kind === 'station.end' &&
			entry.station === next.station &&
			entry.round === next.round,
	)
}

/**
 * The names of the rows whose next is a dead end: its route taken leaves the next unchanged, or the round station it
 * names is one the `runAlready` mirror refuses. Each row's records go over `base`.
 */
export function deadRoutes(params: {
	rows: readonly { name: string; records: Partial<StationRecords> }[]
	base: StationRecords
}): string[] {
	const { rows, base } = params
	const failing: string[] = []

	for (const { name, records } of rows) {
		const timeline = records.timeline ?? []
		const before = nextStation({ ...base, ...records })
		const taken = routeTaken({ timeline, next: before })
		const refused =
			before.kind === 'station' && before.round !== null && runsAlready({ timeline, next: before })
		const unchanged =
			taken !== undefined &&
			JSON.stringify(nextStation({ ...base, ...records, timeline: taken })) ===
				JSON.stringify(before)

		if (refused || unchanged) failing.push(name)
	}

	return failing
}
