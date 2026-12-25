/**
 * The end of a review station needs a verdict, and the end commands the verbs print name it: `end reviewer` and
 * `end independent-reviewer` with no `--verdict` (from argv or from a `--from` file) are refused with exit 2 and
 * nothing written, and so is a test-reviewer's end with no verdict at exit 0; an `--exit` other than 0 stays accepted;
 * the `next:` line after the start of a judging station and the `next` of `lot status --json` end with its words in a
 * placeholder that cannot run when pasted.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { RUN_TOKEN } from '../../test/lot-station-workspace.constants.ts'
import { createStationLot, eventsOf, recordWalkUpTo } from '../../test/lot-station-workspace.ts'
import { ATTESTED_SESSION } from '../../test/runner-attestation.constants.ts'
import { judgingStation } from '../../test/runner-attestation.ts'
import {
	playMoves,
	setIdentityEffort,
	writeLotBrief,
} from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A working lot of effort medium with a one-step brief, the first snapshot taken. */
function lotAfterSnapshot(): StationLot {
	const lot = createStationLot({ repositoryIsWorktree: true })
	setIdentityEffort({ lot, level: 'medium' })
	writeLotBrief({ lot, stepCount: 1 })
	playMoves({ lot, moves: [{ snapshot: 1 }] })
	return lot
}

/** The run id of the last start event of the lot. */
function lastRunOf(lot: StationLot): string {
	const starts = eventsOf(lot).filter((event) => event.kind === 'station.start')
	return (starts[starts.length - 1] as unknown as { run: string }).run
}

/** The `next:` line of an output, or '' when none. */
function nextLineOf(output: string): string {
	return output.split('\n').find((line) => line.startsWith('next:')) ?? ''
}

describe('lot station end of a review station', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('end reviewer for the first round with no --verdict -> exit 2 naming --verdict, events unchanged', () => {
		const lot = lotAfterSnapshot()
		recordWalkUpTo({ lot, station: 'reviewer', round: 1 })
		judgingStation({ lot, words: ['start', 'reviewer', '--round', '1'] })
		const count = eventsOf(lot).length

		const refused = judgingStation({ lot, words: ['end', 'reviewer', '--run', RUN_TOKEN] })

		expect({
			exitCode: refused.exitCode,
			namesVerdict: refused.output.includes('--verdict'),
			appended: eventsOf(lot).length - count,
		}).toEqual({ exitCode: 2, namesVerdict: true, appended: 0 })
	})

	type EndRow = { source: string; words: (lot: StationLot) => string[] }

	const ROWS: EndRow[] = [
		{ source: 'argv', words: () => ['end', 'independent-reviewer', '--run', RUN_TOKEN] },
		{
			source: 'a --from file',
			words: (lot) => {
				const file = join(lot.workspace.workspace, 'end.json')
				writeFileSync(
					file,
					JSON.stringify({
						phase: 'end',
						station: 'independent-reviewer',
						session: ATTESTED_SESSION,
					}),
				)
				return ['--from', file]
			},
		},
	]

	for (const row of ROWS)
		it(`end independent-reviewer with no --verdict, given by ${row.source} -> exit 2 naming --verdict, nothing written`, () => {
			const lot = lotAfterSnapshot()
			recordWalkUpTo({ lot, station: 'independent-reviewer' })
			judgingStation({ lot, words: ['start', 'independent-reviewer'] })
			const count = eventsOf(lot).length

			const refused = judgingStation({ lot, words: row.words(lot) })

			expect({
				exitCode: refused.exitCode,
				namesVerdict: refused.output.includes('--verdict'),
				appended: eventsOf(lot).length - count,
			}).toEqual({ exitCode: 2, namesVerdict: true, appended: 0 })
		})

	it('end reviewer for the first round with --exit 1 and no verdict -> exit 0, one end written', () => {
		const lot = lotAfterSnapshot()
		recordWalkUpTo({ lot, station: 'reviewer', round: 1 })
		judgingStation({ lot, words: ['start', 'reviewer', '--round', '1'] })
		const count = eventsOf(lot).length

		const ended = judgingStation({
			lot,
			words: ['end', 'reviewer', '--run', RUN_TOKEN, '--exit', '1'],
		})

		expect({
			exitCode: ended.exitCode,
			appended: eventsOf(lot)
				.slice(count)
				.map((event) => event.kind),
		}).toEqual({ exitCode: 0, appended: ['station.end'] })
	})

	it('end test-reviewer for the first step with no verdict -> exit 2 naming approve|back, nothing written', () => {
		const lot = lotAfterSnapshot()
		recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
		judgingStation({ lot, words: ['start', 'test-reviewer', '--step', '1'] })
		const count = eventsOf(lot).length

		const refused = judgingStation({ lot, words: ['end', 'test-reviewer', '--run', RUN_TOKEN] })

		expect({
			exitCode: refused.exitCode,
			namesWords: refused.output.includes('approve|back'),
			appended: eventsOf(lot).length - count,
		}).toEqual({ exitCode: 2, namesWords: true, appended: 0 })
	})
})

describe('the end commands printed for a judging station', { timeout: STORE_CASE_TIMEOUT }, () => {
	type StartRow = {
		station: string
		step?: number
		round?: number
		words: string[]
		placeholder: string
	}

	const STARTS: StartRow[] = [
		{
			station: 'reviewer',
			round: 1,
			words: ['start', 'reviewer', '--round', '1'],
			placeholder: '<approve\\|fix-then-repass>',
		},
		{
			station: 'independent-reviewer',
			words: ['start', 'independent-reviewer'],
			placeholder: '<approve\\|fix-then-repass>',
		},
		{
			station: 'test-reviewer',
			step: 1,
			words: ['start', 'test-reviewer', '--step', '1'],
			placeholder: '<approve\\|back>',
		},
	]

	for (const row of STARTS)
		it(`start ${row.station} -> the next line ends with its run and --verdict ${row.placeholder.replaceAll('\\', '')}`, () => {
			const lot = lotAfterSnapshot()
			recordWalkUpTo({ lot, station: row.station, step: row.step, round: row.round })

			const started = judgingStation({ lot, words: row.words })

			expect(nextLineOf(started.output)).toMatch(
				new RegExp(`--run ${lastRunOf(lot)} --verdict ${row.placeholder}$`),
			)
		})

	it('a reviewer start open for the first round -> lot status --json next ends with --verdict <approve|fix-then-repass>', () => {
		const lot = lotAfterSnapshot()
		recordWalkUpTo({ lot, station: 'reviewer', round: 1 })
		judgingStation({ lot, words: ['start', 'reviewer', '--round', '1'] })

		const status = runLot({ cwd: lot.cwd, argv: ['status', lot.name, '--json'] })
		const next = (JSON.parse(status.output) as { next: string }).next

		expect(next).toMatch(/ --verdict <approve\|fix-then-repass>$/)
	})
})
