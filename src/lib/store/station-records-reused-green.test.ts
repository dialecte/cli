/**
 * The records of a reused green, read from a lot folder and its worktree: a green's key counts only while the lot file
 * and the store lines read as they did before its run. The story: a whole green, then round 3's fixer on
 * the same state that changed nothing.
 */
import { mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { appendLotEvents } from '../../../test/lot-report-workspace.ts'
import { createStationLot } from '../../../test/lot-station-workspace.ts'
import {
	checkMove,
	makeWorktree,
	setIdentityEffort,
	stationMove,
	writeSnapshot,
} from '../../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readStoreEntries } from '../handover/handover-store-read.ts'
import { DECISIONS_FILE, DECISIONS_TABLE_HEAD } from '../review-rounds/review-rounds.constants.ts'
import { LOT_FILE } from '../worktree/worktree.constants.ts'
import { declaredMarkOf } from './declared-mark.ts'
import { readLotStateInput, registryOfLotFolder } from './lot-records.ts'
import { RETIREMENTS_FILE } from './retirements.constants.ts'
import { readStationNext } from './station-records.ts'
import { STORE_FILES } from './store.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../../test/lot-station-workspace.types.ts'
import type { LotEvent } from '../events/event.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const STATE = 'state-s'
const KEY = 'key-k'

type Files = Record<'lot' | 'accepts' | 'revisions' | 'retirements', string>

type Story = {
	/** What G's end records; left out: an older event. */
	judged?: false
	/** What F's end records; left out: an older event. */
	keyed?: false
	/** Events between G and F. */
	between?: (lot: StationLot) => LotEvent[]
	/** Events after F. */
	after?: (lot: StationLot) => LotEvent[]
	/** What changes on disk after G recorded its mark. */
	change?: (files: Files) => void
}

function write(path: string, text: string): void {
	mkdirSync(dirname(path), { recursive: true })
	writeFileSync(path, text)
}

function withEndFields(events: LotEvent[], fields: Record<string, unknown>): LotEvent[] {
	return events.map((event) =>
		event.kind === 'step.end' || event.kind === 'station.end' ? { ...event, ...fields } : event,
	)
}

/** Rounds 1 and 2 reviewed and fixed, each claim proven by a whole green; G is round 2's, round 3 asks a fix. */
function story(params: { lot: StationLot; declared: string | undefined; told: Story }): LotEvent[] {
	const { lot, declared, told } = params
	function station(name: string, start: number, extra: Record<string, unknown> = {}) {
		return stationMove({ lot, station: name, start, end: start + 1, ...extra })
	}
	function green(start: number, stateHash: string) {
		return checkMove({
			lot,
			check: 'tdd-green',
			start,
			end: start + 1,
			stateHash,
		})
	}
	function review(round: number, start: number) {
		writeSnapshot({ lot, round, state: start })
		return station('reviewer', start + 2, {
			round,
			verdict: 'fix-then-repass',
		})
	}
	function fix(round: number, start: number, stateHash: string) {
		return station('fixer', start, { round, verdict: 'fixed', stateHash })
	}
	const g = green(31, STATE)

	return [
		...station('test-writer', 1, { step: 1 }),
		...checkMove({ lot, check: 'tdd-red', start: 3, end: 4 }),
		...station('test-reviewer', 5, { step: 1, verdict: 'approve' }),
		...station('implementer', 7, { step: 1, stateHash: 'state-0' }),
		...green(9, 'state-0'),
		...review(1, 11),
		...fix(1, 21, 'state-1'),
		...green(23, 'state-1'),
		...review(2, 25),
		...fix(2, 29, STATE),
		...(told.judged === false ? g : withEndFields(g, { judged: { key: KEY, declared } })),
		...(told.between?.(lot) ?? []),
		...review(3, 41),
		...withEndFields(fix(3, 51, STATE), told.keyed === false ? {} : { judgedKey: KEY }),
		...(told.after?.(lot) ?? []),
	]
}

/** The walk's next of the lot whose story is `told`: the mark recorded on G, then the change on disk. */
function nextOfStory(told: Story) {
	const lot = createStationLot()
	makeWorktree(lot)
	setIdentityEffort({ lot, level: 'high' })
	const lotFolder = realpathSync(lot.lotFolder)
	const files: Files = {
		lot: join(lot.worktree, LOT_FILE),
		accepts: join(lotFolder, STORE_FILES.accepts),
		revisions: join(lotFolder, STORE_FILES.revisions),
		retirements: join(lotFolder, RETIREMENTS_FILE),
	}
	write(files.lot, '{}\n')
	write(
		join(lotFolder, DECISIONS_FILE),
		`${DECISIONS_TABLE_HEAD}| round 4 beyond the cap | someone | 2026-11-12 |\n`,
	)
	const declared = declaredMarkOf({ worktree: lot.worktree, lotFolder })
	appendLotEvents({ lot, events: story({ lot, declared, told }) })
	told.change?.(files)
	const registry = registryOfLotFolder(lotFolder)
	const input = readLotStateInput({
		lotFolder,
		registry,
		entries: readStoreEntries(registry),
	})
	if (input === undefined) throw new Error('the lot of the case does not read')

	return readStationNext({ lotFolder, input })?.next
}

const PROVEN = { kind: 'snapshot', round: 4 } as const
const ASKED = { kind: 'check', check: 'tdd-green', round: 3 } as const

/** A whole green between G and F that ended with `outcome` and no exit. */
function endedOtherwise(outcome: string): Story['between'] {
	return (lot) =>
		withEndFields(
			checkMove({
				lot,
				check: 'tdd-green',
				start: 35,
				end: 36,
				interrupted: true,
			}),
			{ outcome },
		)
}

const ACCEPT_LINE = '{"case":"src/a.test.ts::one","at":"2026-11-12T10:01:00.000Z"}\n'

const ROWS: {
	name: string
	told: Story
	expected: typeof PROVEN | typeof ASKED
}[] = [
	{
		name: 'T1: round 3 fixed by the earlier green',
		told: {},
		expected: PROVEN,
	},
	{
		name: 'T4: lot.json alone gets an accept entry',
		told: {
			change: (files) => write(files.lot, '{"accept":[{"case":"a::b"}]}\n'),
		},
		expected: ASKED,
	},
	{
		name: 'T5: accepts.jsonl alone gets an accept line',
		told: { change: (files) => write(files.accepts, ACCEPT_LINE) },
		expected: ASKED,
	},
	{
		name: 'T5: accepts.jsonl alone gets a removed line',
		told: {
			change: (files) => write(files.accepts, '{"removed":"src/a.test.ts::one"}\n'),
		},
		expected: ASKED,
	},
	{
		name: 'T6: lot.json alone gets a moved entry',
		told: {
			change: (files) => write(files.lot, '{"moved":[{"from":"a::b","to":"c::b"}]}\n'),
		},
		expected: ASKED,
	},
	{
		name: 'T7: revisions.jsonl alone gets a line',
		told: { change: (files) => write(files.revisions, ACCEPT_LINE) },
		expected: ASKED,
	},
	{
		name: 'T8: lot.json alone declares a file gone',
		told: {
			change: (files) => write(files.lot, '{"gone":["src/a.test.ts"]}\n'),
		},
		expected: ASKED,
	},
	{
		name: 'T9: retirements.jsonl alone gets a line',
		told: { change: (files) => write(files.retirements, ACCEPT_LINE) },
		expected: ASKED,
	},
	{
		name: 'T10: lot.json is deleted after G',
		told: { change: (files) => rmSync(files.lot) },
		expected: ASKED,
	},
	{
		name: 'T15: a later green on the same state fails after F, the proof is withdrawn',
		told: {
			after: (lot) =>
				checkMove({
					lot,
					check: 'tdd-green',
					start: 61,
					end: 62,
					exit: 1,
					stateHash: STATE,
				}),
		},
		expected: ASKED,
	},
	{
		name: 'T16: a later green ends with the tree moved',
		told: { between: endedOtherwise('tree moved') },
		expected: ASKED,
	},
	{
		name: 'T16: a later green is interrupted',
		told: { between: endedOtherwise('interrupted') },
		expected: ASKED,
	},
	{
		name: 'T19: an older G with no judged field',
		told: { judged: false },
		expected: ASKED,
	},
	{
		name: 'T19: an older F with no judgedKey',
		told: { keyed: false },
		expected: ASKED,
	},
	{
		name: 'T20: a store file is a folder',
		told: { change: (files) => mkdirSync(files.accepts) },
		expected: ASKED,
	},
]

describe('readStationNext: a reused green', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$name', ({ told, expected }) => {
		let next: unknown

		expect(() => {
			next = nextOfStory(told)
		}).not.toThrow()

		expect(next).toMatchObject(expected)
	})
})
