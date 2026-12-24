/**
 * `lot snapshot` while an edit station is open: refused with exit 2 and nothing written (no round files, no risk
 * line, no go-ahead row), the line naming the open run and the end that closes it; taken once that end is recorded.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { stationAt } from '../../test/lot-report-workspace.ts'
import {
	createStationLot,
	eventsOf,
	recordWalkUpTo,
	station,
} from '../../test/lot-station-workspace.ts'
import {
	playMoves,
	setIdentityEffort,
	writeLotBrief,
} from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runRecordVerb } from './record.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A local time later than the test-day moves. */
const NOW = new Date(2026, 10, 12, 10, 30, 0)

/** A store lot at effort low (cap 1) with a one-step brief, whose repository is its worktree. */
function lotAtLow(): StationLot {
	const lot = createStationLot({ repositoryIsWorktree: true })
	setIdentityEffort({ lot, level: 'low' })
	writeLotBrief({ lot, stepCount: 1 })
	return lot
}

/** `lot snapshot <lot folder> --round <round> <extra...>` from the lot's repository (its main checkout). */
function snapshot(params: { lot: StationLot; round: number; extra?: string[] }) {
	return runRecordVerb({
		verb: 'snapshot',
		cwd: params.lot.cwd,
		argv: [params.lot.lotFolder, '--round', String(params.round), ...(params.extra ?? [])],
		now: NOW,
	})
}

/** The names the lot folder holds, sorted. */
function listing(lot: StationLot): string[] {
	return readdirSync(lot.lotFolder).sort()
}

/** The text of a file of the lot folder ('' when it does not exist). */
function textOf(params: { lot: StationLot; name: string }): string {
	const path = join(params.lot.lotFolder, params.name)
	return existsSync(path) ? readFileSync(path, 'utf8') : ''
}

/** The last start event of `name`: its run and its `at`, as written. */
function startOf(params: { lot: StationLot; name: string }): { run: string; at: string } {
	const starts = eventsOf(params.lot).filter(
		(event) =>
			event.kind === 'station.start' &&
			(event as unknown as Record<string, unknown>).station === params.name,
	)
	const last = starts[starts.length - 1] as unknown as { run: string; at: string }
	return { run: last.run, at: last.at }
}

/** The refusal line of `lot snapshot` while the `name` station of the lot is open. */
function snapshotLine(params: {
	lot: StationLot
	name: string
	open: { run: string; at: string }
}): string {
	const { lot, name, open } = params
	return `lot snapshot: the ${name} station of ${lot.name} is open (run ${open.run}, started ${open.at}): end it first: dialecte lot station ${lot.name} end ${name} --run ${open.run}`
}

describe('lot snapshot while an edit station is open', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a test-writer start open, lot snapshot of the first round -> exit 2 naming the end line, no files of that round, no risk line; after that end the same snapshot is taken', () => {
		const lot = lotAtLow()
		station(lot, ['start', 'test-writer', '--step', '1'])
		const open = startOf({ lot, name: 'test-writer' })
		const listingBefore = listing(lot)
		const riskBefore = textOf({ lot, name: 'risk.jsonl' })

		const refused = snapshot({ lot, round: 1 })
		const listingAfter = listing(lot)
		const riskAfter = textOf({ lot, name: 'risk.jsonl' })
		const ended = station(lot, ['end', 'test-writer', '--run', open.run])
		const taken = snapshot({ lot, round: 1 })

		expect({
			refused,
			listingUnchanged: listingAfter,
			riskUnchanged: riskAfter,
			ended: ended.exitCode,
			taken: taken.exitCode,
		}).toEqual({
			refused: { exitCode: 2, output: snapshotLine({ lot, name: 'test-writer', open }) },
			listingUnchanged: listingBefore,
			riskUnchanged: riskBefore,
			ended: 0,
			taken: 0,
		})
	})

	it("effort low, an implementer start open after the first round, lot snapshot of the next round beyond the cap with a person's go-ahead from the main checkout -> exit 2 naming the end line, no go-ahead row, no files of that round", () => {
		const lot = lotAtLow()
		recordWalkUpTo({ lot, station: 'implementer', step: 1 })
		playMoves({ lot, moves: [{ snapshot: 1 }] })
		stationAt({ lot, clock: '10:30', words: ['start', 'implementer', '--step', '1'] })
		const open = startOf({ lot, name: 'implementer' })
		const listingBefore = listing(lot)
		const decisionsBefore = textOf({ lot, name: 'decisions.md' })

		const refused = snapshot({
			lot,
			round: 2,
			extra: ['--beyond-cap', '--by', 'person-a', '--reason', 'one more round'],
		})

		expect({
			refused,
			listing: listing(lot),
			decisions: textOf({ lot, name: 'decisions.md' }),
		}).toEqual({
			refused: { exitCode: 2, output: snapshotLine({ lot, name: 'implementer', open }) },
			listing: listingBefore,
			decisions: decisionsBefore,
		})
	})
})
