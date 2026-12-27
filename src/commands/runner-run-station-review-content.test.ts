/**
 * `runStation` over a station that records what a review read (RVC-1): the `!` line of an end written without its
 * fingerprints reaches the person once and the run goes on; a review whose content moved is refused on the report.
 */
import { readFileSync, writeFileSync } from 'node:fs'

import { git, writeFiles } from '../../test/scratch-repository.ts'
import { END_TURN } from '../factory/runner/__tests__/chat-kit.ts'
import { startAndEndOf, withStationCase } from './__tests__/station-case.ts'

import { describe, expect, it } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { RunnerDeps } from '../factory/runner/station/station-run.types.ts'

const HEX = /^[0-9a-f]{64}$/
const NO_BASE =
	'no base branch is found to measure the change from: name it in "dialecte.baseBranch" of package.json'
const UNREAD_LINE = `! lot station: not checked: the content this end hands over: ${NO_BASE}; this end is written without its change and tests fingerprints`
/** A line of this rule, whichever it is. */
const OWN_LINES = /covers nothing|change and tests/

/** `deps.station`, `during` run before the end call, or after the start call with `afterStart`. */
function around(params: {
	base: RunnerDeps
	phase: 'start' | 'end'
	during: () => void
}): RunnerDeps['station'] {
	const { base, phase, during } = params
	return function station(call) {
		if (call.words[1] !== phase) return base.station(call)
		if (phase === 'end') during()
		const answer = base.station(call)
		if (phase === 'start') during()
		return answer
	}
}

/** The lot's branch and the worktree's HEAD renamed: no base branch is found any more. */
function loseBase(lot: StationLot): void {
	git({ root: lot.workspace.repository, args: ['branch', '-m', 'main', 'trunk'] })
	writeFileSync(`${lot.worktree}/.git/HEAD`, 'ref: refs/heads/trunk\n')
}

function stripStartContent(lot: StationLot): void {
	const lines = readFileSync(lot.eventsFile, 'utf8').split('\n').filter(Boolean)
	const last = JSON.parse(lines.pop() ?? '{}') as Record<string, unknown>
	delete last.change
	delete last.tests
	writeFileSync(lot.eventsFile, `${[...lines, JSON.stringify(last)].join('\n')}\n`)
}

type Change = { phase: 'start' | 'end'; during: (lot: StationLot) => void }

/** Runs `station` for one turn; what the person was told of this rule and what was recorded. */
async function runOf(params: { station: string; change?: Change }) {
	const { station, change } = params
	let seen:
		| {
				lines: string[]
				endRefused: readonly string[] | undefined
				start: Record<string, unknown> | undefined
				end: Record<string, unknown> | undefined
				lot: string
		  }
		| undefined
	await withStationCase({
		station,
		step: 1,
		script: {
			turns: [{ steps: [{ kind: 'chunk', text: 'done\nverdict: approve' }], end: END_TURN }],
		},
		deps: ({ base, lot }) =>
			change === undefined
				? {}
				: {
						station: around({ base, phase: change.phase, during: () => change.during(lot) }),
					},
		check: async (run) => {
			const report = await run.running
			const { start, end } = startAndEndOf(run.recorded())
			seen = {
				lines: run.lines.filter((line) => OWN_LINES.test(line)),
				endRefused: 'result' in report ? report.endRefused : [report.line],
				start: start as unknown as Record<string, unknown> | undefined,
				end: end as unknown as Record<string, unknown> | undefined,
				lot: run.lot.name,
			}
		},
	})
	if (seen === undefined) throw new Error('the run was not read')
	return seen
}

describe('runStation: what a review read', () => {
	it('an end written without its fields -> the line said once, the run goes on', async () => {
		const seen = await runOf({
			station: 'test-writer',
			change: { phase: 'end', during: loseBase },
		})

		expect({
			lines: seen.lines,
			endRefused: seen.endRefused,
			fields: [seen.end?.change, seen.end?.tests],
		}).toEqual({
			lines: [UNREAD_LINE],
			endRefused: undefined,
			fields: [undefined, undefined],
		})
	})

	it('a review whose start has no change -> the line said once', async () => {
		const seen = await runOf({
			station: 'test-reviewer',
			change: { phase: 'start', during: stripStartContent },
		})

		expect({ lines: seen.lines, endRefused: seen.endRefused }).toEqual({
			lines: [
				`! lot station: not checked: whether the change moved during this review: its start (run ${String(seen.start?.run)}) recorded no change; this review covers nothing, review again`,
			],
			endRefused: undefined,
		})
	})

	it('a review whose content moved -> the refusal on the report, no line', async () => {
		const seen = await runOf({
			station: 'test-reviewer',
			change: {
				phase: 'end',
				during: (lot) =>
					writeFiles({ root: lot.worktree, files: { 'notes.md': 'during the review\n' } }),
			},
		})

		expect({
			lines: seen.lines,
			endRefused: seen.endRefused?.join('\n'),
			end: seen.end,
		}).toEqual({
			lines: [],
			endRefused: expect.stringContaining(
				`the test-reviewer station of ${seen.lot} cannot end: the change it reviewed moved since its start`,
			),
			end: undefined,
		})
	})

	it('everything read -> no line, both fields on the end', async () => {
		const seen = await runOf({ station: 'test-reviewer' })

		expect({
			lines: seen.lines,
			change: seen.end?.change,
			tests: seen.end?.tests,
		}).toEqual({
			lines: [],
			change: expect.stringMatching(HEX),
			tests: expect.stringMatching(HEX),
		})
	})
})
