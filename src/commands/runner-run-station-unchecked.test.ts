/**
 * `runStation` when the comparison with the last end cannot be made at the start or at the end it records: the station
 * verb's `!` line reaches the person once and the run goes on; a run whose checks are made says nothing more, and a
 * refused call is said by its refusal alone.
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'

import { END_TURN } from '../factory/runner/__tests__/chat-kit.ts'
import { startAndEndOf, withStationCase } from './__tests__/station-case.ts'

import { describe, expect, it } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { RunnerDeps } from '../factory/runner/station/station-run.types.ts'

const DAMAGED = '1 line(s) of events.jsonl cannot be read, one of them may be the last end'
const START_LINE = `! lot station: not checked: whether test code or production changed after the last end, outside any station: ${DAMAGED}`
const END_LINE = `! lot station: not checked: whether frozen test code changed before this end: ${DAMAGED}; later checks start from this end`

type Phase = 'start' | 'end'

const REFUSED = 'the lot refuses this call'

/** `deps.station`, except that the lot refuses the call of `phase`. */
function refusing(params: { phase: Phase; base: RunnerDeps }): RunnerDeps['station'] {
	return function station(call) {
		if (call.words[1] === params.phase) return { exitCode: 2, lines: [REFUSED] }
		return params.base.station(call)
	}
}

/** `deps.station`, the lot's events holding one damaged line while the call of `phase` is made, and only then. */
function damagedDuring(params: {
	phase: Phase
	base: RunnerDeps
	lot: StationLot
}): RunnerDeps['station'] {
	const { phase, base, lot } = params
	return function station(call) {
		if (call.words[1] !== phase) return base.station(call)
		const damage = 'not an event\n'
		appendFileSync(lot.eventsFile, damage)
		try {
			return base.station(call)
		} finally {
			writeFileSync(lot.eventsFile, readFileSync(lot.eventsFile, 'utf8').replace(damage, ''))
		}
	}
}

/** `deps.station`, the start it records stripped of its tree: a start an older cli wrote. */
function startingWithNoTree(params: { base: RunnerDeps; lot: StationLot }): RunnerDeps['station'] {
	const { base, lot } = params
	return function station(call) {
		const answer = base.station(call)
		if (call.words[1] !== 'start') return answer
		const lines = readFileSync(lot.eventsFile, 'utf8').split('\n').filter(Boolean)
		const last = JSON.parse(lines.pop() ?? '{}') as Record<string, unknown>
		delete last.stateTree
		delete last.stateHash
		writeFileSync(lot.eventsFile, `${[...lines, JSON.stringify(last)].join('\n')}\n`)
		return answer
	}
}

/** The `!` line of the check of what the station may write. */
function ownLine(lot: string, reason: string): string {
	return `! lot station: not checked: whether the test-writer station of ${lot} wrote only what it may: ${reason}`
}

/** Runs a test-writer station of one turn; what the person was told, and what was recorded. */
async function runOf(phase: Phase | undefined) {
	let seen: unknown
	let lotName = ''
	await withStationCase({
		station: 'test-writer',
		step: 1,
		script: {
			turns: [{ steps: [{ kind: 'chunk', text: 'done' }], end: END_TURN }],
		},
		deps: ({ base, lot }) =>
			phase === undefined ? {} : { station: damagedDuring({ phase, base, lot }) },
		check: async (run) => {
			lotName = run.lot.name
			const report = await run.running
			const { start, end } = startAndEndOf(run.recorded())
			seen = {
				lines: run.lines,
				exit: 'result' in report ? report.result.exit : report.line,
				endRefused: 'result' in report ? report.endRefused : undefined,
				start: (start as unknown as { unchecked?: unknown } | undefined)?.unchecked,
				end: (end as unknown as { unchecked?: unknown } | undefined)?.unchecked,
			}
		},
	})
	return { lotName, seen }
}

describe('runStation: a station check that cannot be made -> its `!` line said once, the run goes on', () => {
	it.each<{
		name: string
		phase: Phase
		linesOf: (lot: string) => string[]
		recorded: Partial<Record<Phase, string>>
	}>([
		{
			name: 'at the start',
			phase: 'start',
			linesOf: () => [START_LINE],
			recorded: { start: DAMAGED },
		},
		{
			name: 'at the end',
			phase: 'end',
			linesOf: (lot) => [END_LINE, ownLine(lot, DAMAGED)],
			recorded: { end: DAMAGED },
		},
	])('a damaged line in events.jsonl $name', async ({ phase, linesOf, recorded }) => {
		const { lotName, seen } = await runOf(phase)

		expect(seen).toEqual({
			lines: linesOf(lotName),
			exit: 0,
			endRefused: undefined,
			start: recorded.start,
			end: recorded.end,
		})
	})

	// guard: green at the base too
	it('every check made -> no line', async () => {
		const { seen } = await runOf(undefined)

		expect(seen).toEqual({
			lines: [],
			exit: 0,
			endRefused: undefined,
			start: undefined,
			end: undefined,
		})
	})

	it('a start with no tree, its line alone', async () => {
		await withStationCase({
			station: 'test-writer',
			step: 1,
			script: {
				turns: [{ steps: [{ kind: 'chunk', text: 'done' }], end: END_TURN }],
			},
			deps: ({ base, lot }) => ({ station: startingWithNoTree({ base, lot }) }),
			check: async (run) => {
				await run.running
				const { start, end } = startAndEndOf(run.recorded())
				const reason = `the start of run ${String(start?.run)} (${String(start?.at)}) recorded no tree`

				expect({
					lines: run.lines,
					end: (end as unknown as { unchecked?: unknown } | undefined)?.unchecked,
				}).toEqual({ lines: [ownLine(run.lot.name, reason)], end: reason })
			},
		})
	})

	// guard: green at the base too
	it('the lot refuses the end -> no line, the refusal held once on the report', async () => {
		await withStationCase({
			station: 'test-writer',
			step: 1,
			script: {
				turns: [{ steps: [{ kind: 'chunk', text: 'done' }], end: END_TURN }],
			},
			deps: ({ base }) => ({ station: refusing({ phase: 'end', base }) }),
			check: async (run) => {
				const report = await run.running

				expect({
					lines: run.lines,
					endRefused: 'result' in report ? report.endRefused : report.line,
				}).toEqual({ lines: [], endRefused: [REFUSED] })
			},
		})
	})

	// guard: green at the base too
	it('the lot refuses the start -> no line, the refusal said once', async () => {
		await withStationCase({
			station: 'test-writer',
			step: 1,
			script: { turns: [] },
			deps: ({ base }) => ({ station: refusing({ phase: 'start', base }) }),
			check: async (run) => {
				const answer = await run.running

				expect({ lines: run.lines, answer }).toEqual({
					lines: [],
					answer: {
						refusal: 'station-start-refused',
						line: `the station start was refused: ${REFUSED}`,
					},
				})
			},
		})
	})
})
