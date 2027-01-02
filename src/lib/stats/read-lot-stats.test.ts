/**
 * Which lots the statistics count (OB3a-1): the lots of every store of the store list and of the current folder's
 * store whose landed fact is live and dated within the window. A damaged fact is counted apart; a stale one is none.
 */
import { chmodSync, mkdirSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createBriefWorkspace, writeStoreLot } from '../../../test/brief-workspace.ts'
import { writeStoreListFile } from '../../../test/lot-stores.ts'
import { stationRun } from '../../../test/report-events.ts'
import { effortLineOf, writeRiskLines } from '../../../test/risk-workspace.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { lotTotalOf } from '../events/token-totals.ts'
import { LANDED_FILE, LANDED_SCHEMA } from '../landing/landed-record.constants.ts'
import { OWN_COMMITS_FILE } from '../landing/own-commits.constants.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { buildLotStats } from './lot-stats.ts'
import { readLotStats } from './read-lot-stats.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { BriefWorkspace } from '../../../test/brief-workspace.types.ts'
import type { LotStats, StatsLot } from './lot-stats.types.ts'

const NOW = new Date('2027-01-02T12:00:00.000Z')
const DAYS = 30
const FROM = '2026-12-03T12:00:00.000Z'
const TO = '2027-01-02T12:00:00.000Z'

const FIRST_DAY = '2026-12-03T13:00:00.000Z'
const DAY_BEFORE = '2026-12-02T12:00:00.000Z'
const LATER = '2026-12-20T09:00:00.000Z'
/** The first day of the window, before the instant it starts. */
const FIRST_DAY_TOO_EARLY = '2026-12-03T11:00:00.000Z'

const TIP = 'a'.repeat(40)
const OTHER_TIP = 'b'.repeat(40)

/** What puts back the modes a case took away. */
const unlocks: (() => void)[] = []

afterEach(function restoreEnvironment() {
	for (const unlock of unlocks.splice(0)) unlock()
	vi.unstubAllEnvs()
})

/** Takes every access to `path` away until the case ends. */
function lock(path: string): void {
	const { mode } = statSync(path)
	chmodSync(path, 0o000)
	unlocks.push(() => chmodSync(path, mode))
}

/** What a lot's folder records of its landing. */
type Landing =
	| { kind: 'landed'; at: string }
	| { kind: 'never' }
	| { kind: 'stale'; at: string }
	| { kind: 'damaged' }

type StoreSetup = {
	repository: string
	lots: { name: string; landing: Landing }[]
}

function writeLandedText(params: {
	folder: string
	how: 'host' | 'ancestor' | 'tree'
	tip: string
	at: string
}) {
	const { folder, how, tip, at } = params
	writeFileSync(
		join(folder, LANDED_FILE),
		`${JSON.stringify({ schema: LANDED_SCHEMA, how, tip, base: 'main', at })}\n`,
	)
}

function writeLanding(params: { folder: string; landing: Landing }): void {
	const { folder, landing } = params
	if (landing.kind === 'never') return
	if (landing.kind === 'damaged') {
		writeFileSync(join(folder, LANDED_FILE), '{ not json\n')
		return
	}
	if (landing.kind === 'landed') {
		writeLandedText({ folder, how: 'host', tip: TIP, at: landing.at })
		return
	}
	// a fact by ancestry naming a commit the lot never made
	writeFileSync(join(folder, OWN_COMMITS_FILE), `created ${TIP}\n`)
	writeLandedText({ folder, how: 'ancestor', tip: OTHER_TIP, at: landing.at })
}

/** A repository whose store holds the lots, each with its landing. */
function createStore(params: StoreSetup): BriefWorkspace {
	const workspace = createBriefWorkspace({
		repositoryFolder: params.repository,
	})
	for (const { name, landing } of params.lots) {
		const folder = writeStoreLot({
			workspace,
			name,
			scope: ['src/'],
			repository: workspace.repository,
		})
		writeLanding({ folder, landing })
	}
	return workspace
}

/** The count of skipped event lines an expected object holds beside its own fields. */
type Skipped = { skippedLines: number }

/** A listed lot with no station run. */
function listedLot(params: {
	lot: string
	repository: string
	landedAt: string
	riskClass?: StatsLot['riskClass']
}): StatsLot & Skipped {
	return {
		riskClass: null,
		...params,
		runs: [],
		tokens: lotTotalOf({ totals: [] }),
		costIndex: lotTotalOf({ totals: [] }),
		money: [],
		skippedLines: 0,
	}
}

/** What the read gives for these lots, in this order: by the time landed, then by name. */
function statsOf(params: {
	lots: StatsLot[]
	damaged: number
	unlisted?: string[]
}): LotStats & { unlisted: string[] } {
	const unlisted = params.unlisted ?? []
	const input = { from: FROM, to: TO, lots: params.lots, damaged: params.damaged, unlisted }
	return { ...buildLotStats(input), unlisted }
}

/** The read of the window; what the read threw when it did, so a case fails by its assertion. */
function readFrom(params: { cwd: string }): LotStats | string {
	try {
		return readLotStats({ cwd: params.cwd, now: NOW, days: DAYS })
	} catch (error) {
		return String(error)
	}
}

type ReadRow = {
	name: string
	stores: StoreSetup[]
	/** The stores of the list, by position in `stores`. */
	listed: number[]
	/** The store whose repository the read runs in, by position; a folder outside every repository when left out. */
	current?: number
	lots: StatsLot[]
	damaged: number
}

const LANDED_LOT = {
	name: '0001-repo-a-first',
	landing: { kind: 'landed', at: LATER },
} as const
const LISTED = listedLot({
	lot: LANDED_LOT.name,
	repository: 'repo-a',
	landedAt: LATER,
})

const READ_ROWS: ReadRow[] = [
	{
		name: 'two stores: landed on the first day, the day before it, never, stale and damaged -> the first alone, damaged 1',
		stores: [
			{
				repository: 'repo-a',
				lots: [
					{
						name: '0001-repo-a-first',
						landing: { kind: 'landed', at: FIRST_DAY },
					},
					{
						name: '0002-repo-a-before',
						landing: { kind: 'landed', at: DAY_BEFORE },
					},
					{ name: '0003-repo-a-never', landing: { kind: 'never' } },
				],
			},
			{
				repository: 'repo-b',
				lots: [
					{ name: '0004-repo-b-stale', landing: { kind: 'stale', at: LATER } },
					{ name: '0005-repo-b-damaged', landing: { kind: 'damaged' } },
				],
			},
		],
		listed: [0, 1],
		lots: [
			listedLot({
				lot: '0001-repo-a-first',
				repository: 'repo-a',
				landedAt: FIRST_DAY,
			}),
		],
		damaged: 1,
	},
	{
		name: 'a lot of each of two listed stores -> both, each under its repository',
		stores: [
			{ repository: 'repo-a', lots: [LANDED_LOT] },
			{
				repository: 'repo-b',
				lots: [
					{
						name: '0002-repo-b-second',
						landing: { kind: 'landed', at: LATER },
					},
				],
			},
		],
		listed: [0, 1],
		lots: [
			LISTED,
			listedLot({
				lot: '0002-repo-b-second',
				repository: 'repo-b',
				landedAt: LATER,
			}),
		],
		damaged: 0,
	},
	{
		name: 'dates in another order than the names -> the order of the time landed',
		stores: [
			{
				repository: 'repo-a',
				lots: [
					LANDED_LOT,
					{ name: '0002-repo-a-earlier', landing: { kind: 'landed', at: FIRST_DAY } },
				],
			},
		],
		listed: [0],
		lots: [
			listedLot({ lot: '0002-repo-a-earlier', repository: 'repo-a', landedAt: FIRST_DAY }),
			LISTED,
		],
		damaged: 0,
	},
	{
		name: 'landed at one time, the store of the later name listed first -> the order of the names',
		stores: [
			{ repository: 'repo-a', lots: [LANDED_LOT] },
			{
				repository: 'repo-b',
				lots: [{ name: '0002-repo-b-second', landing: { kind: 'landed', at: LATER } }],
			},
		],
		listed: [1, 0],
		lots: [LISTED, listedLot({ lot: '0002-repo-b-second', repository: 'repo-b', landedAt: LATER })],
		damaged: 0,
	},
	{
		name: 'landed on the first day of the window, before the instant it starts -> not counted',
		stores: [
			{
				repository: 'repo-a',
				lots: [{ name: '0001-repo-a-early', landing: { kind: 'landed', at: FIRST_DAY_TOO_EARLY } }],
			},
		],
		listed: [0],
		lots: [],
		damaged: 0,
	},
	{
		name: 'damaged facts of two stores -> both counted, neither a lot',
		stores: [
			{
				repository: 'repo-a',
				lots: [{ name: '0001-repo-a-x', landing: { kind: 'damaged' } }],
			},
			{
				repository: 'repo-b',
				lots: [{ name: '0002-repo-b-y', landing: { kind: 'damaged' } }],
			},
		],
		listed: [0, 1],
		lots: [],
		damaged: 2,
	},
	{
		name: "the current folder's store, in no list -> counted",
		stores: [{ repository: 'repo-a', lots: [LANDED_LOT] }],
		listed: [],
		current: 0,
		lots: [LISTED],
		damaged: 0,
	},
	{
		name: "the current folder's store, also listed -> counted once",
		stores: [{ repository: 'repo-a', lots: [LANDED_LOT] }],
		listed: [0],
		current: 0,
		lots: [LISTED],
		damaged: 0,
	},
	{
		name: 'a folder outside every repository and an empty list -> nothing',
		stores: [{ repository: 'repo-a', lots: [LANDED_LOT] }],
		listed: [],
		lots: [],
		damaged: 0,
	},
]

describe('readLotStats: the lots counted', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(READ_ROWS)('$name', ({ stores, listed, current, lots, damaged }) => {
		const workspaces = stores.map(createStore)
		writeStoreListFile({
			stores: listed.map((index) => realpathSync(workspaces[index].store)),
		})
		const folders = workspaces.map((workspace) => workspace.repository)
		const outside = temporaryFolder('dialecte-stats-outside-')

		expect(readFrom({ cwd: folders[current ?? -1] ?? outside })).toEqual(statsOf({ lots, damaged }))
	})

	it("a lot's risk class is the one its records hold", () => {
		const workspace = createStore({
			repository: 'repo-a',
			lots: [LANDED_LOT],
		})
		writeRiskLines({
			folder: join(workspace.store, LANDED_LOT.name),
			lines: [effortLineOf({ effort: 'high', class: 'high' })],
		})

		expect(readFrom({ cwd: workspace.repository })).toEqual(
			statsOf({ lots: [{ ...LISTED, riskClass: 'high' }], damaged: 0 }),
		)
	})
})

type UnreadRow = {
	name: string
	/** Makes a record of this landed lot's folder throw on read. */
	breakRecords: (folder: string) => void
}

const UNREAD_ROWS: UnreadRow[] = [
	{
		name: 'events.jsonl of mode 000',
		breakRecords: (folder) => {
			const events = join(folder, STORE_FILES.events)
			writeFileSync(events, '')
			lock(events)
		},
	},
	{
		name: 'a landed fact by tree and an own-commits.log that is a folder',
		breakRecords: (folder) => {
			mkdirSync(join(folder, OWN_COMMITS_FILE))
			writeLandedText({ folder, how: 'tree', tip: TIP, at: LATER })
		},
	},
]

describe('readLotStats: records that throw on read', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(UNREAD_ROWS)(
		'$name, in two lots -> no throw, both counted as damaged, the lots before and after counted',
		({ breakRecords }) => {
			const landing = { kind: 'landed', at: LATER } as const
			const unread = ['0002-repo-a-unread', '0003-repo-a-unread']
			const after = '0004-repo-a-after'
			const workspace = createStore({
				repository: 'repo-a',
				lots: [LANDED_LOT, ...[...unread, after].map((name) => ({ name, landing }))],
			})
			for (const name of unread) breakRecords(join(workspace.store, name))

			expect(readFrom({ cwd: workspace.repository })).toEqual(
				statsOf({
					lots: [LISTED, listedLot({ lot: after, repository: 'repo-a', landedAt: LATER })],
					damaged: 2,
				}),
			)
		},
	)
})

describe('readLotStats: a store that cannot be listed', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a listed store of mode 000 -> named in unlisted, the lots of the other store counted', () => {
		const first = createStore({ repository: 'repo-a', lots: [LANDED_LOT] })
		const second = createStore({
			repository: 'repo-b',
			lots: [{ name: '0002-repo-b-second', landing: { kind: 'landed', at: LATER } }],
		})
		const unlisted = realpathSync(second.store)
		writeStoreListFile({ stores: [realpathSync(first.store), unlisted] })
		lock(unlisted)

		expect(readFrom({ cwd: temporaryFolder('dialecte-stats-outside-') })).toEqual(
			statsOf({ lots: [LISTED], damaged: 0, unlisted: [unlisted] }),
		)
	})
})

type RunFigures = {
	run: string
	station: string
	tier: string
	end: string
	tokens: { input: number; output: number; cacheRead: number; cacheWrite: number }
	money: { amount: number; currency: string }
}

/** The lines of an exact command run started at 10:00, served as asked. */
function exactRunLines(params: RunFigures): string {
	const { run, station, tier, end, tokens, money } = params
	return stationRun({
		run,
		station,
		start: '10:00',
		end,
		startFields: { executor: 'command', model: 'model-a', tier },
		endFields: { model: 'model-a', tokens, money, runner: { tokenExactness: 'exact' } },
	})
		.map((event) => `${JSON.stringify(event)}\n`)
		.join('')
}

/** Two exact runs: 3520 tokens and an index of 8320 (strong), 1280 and 1120 (standard); 2 USD together. */
const TWO_EXACT_RUNS = [
	exactRunLines({
		run: 'run-1',
		station: 'implementer',
		tier: 'strong',
		end: '10:10',
		tokens: { input: 100, output: 20, cacheRead: 3000, cacheWrite: 400 },
		money: { amount: 1.5, currency: 'USD' },
	}),
	exactRunLines({
		run: 'run-2',
		station: 'reviewer',
		tier: 'standard',
		end: '10:10',
		tokens: { input: 200, output: 30, cacheRead: 1000, cacheWrite: 50 },
		money: { amount: 0.5, currency: 'USD' },
	}),
].join('')

/** One exact run of five minutes: 20 tokens, an index of 20 (fast), 3 EUR. */
const CLEAN_RUN = exactRunLines({
	run: 'run-3',
	station: 'verifier',
	tier: 'fast',
	end: '10:05',
	tokens: { input: 10, output: 5, cacheRead: 0, cacheWrite: 5 },
	money: { amount: 3, currency: 'EUR' },
})

/** A line that is no record, and a line cut before its end. */
const UNREADABLE_LINE = '{ not json\n'
const TORN_LINE = '{"at":"2026-12-20T10:20'

/** The figures of the lots read and of the sums over them. */
function skippedFiguresOf(stats: LotStats) {
	return {
		damaged: stats.damaged,
		lots: stats.lots.map(({ lot, tokens, costIndex, money, ...rest }) => ({
			lot,
			skippedLines: (rest as { skippedLines?: number }).skippedLines,
			tokens,
			costIndex,
			money,
		})),
		byClass: stats.byClass,
		byStation: stats.byStation,
		byTier: stats.byTier,
		money: stats.money,
	}
}

function atLeast(value: number) {
	return { value, exactness: 'atLeast' }
}

function exact(value: number) {
	return { value, exactness: 'exact' }
}

const SERVED_ASKED = { asked: 1, mixed: 0, other: 0, unknown: 0 }

/** The class spread of one exact lot of 20 beside one lower bound. */
const ONE_EXACT_ONE_BOUND = {
	median: 20,
	lowest: 20,
	highest: 20,
	exact: 1,
	lowerBound: 1,
	unknown: 0,
}
const ONE_UNKNOWN = {
	median: null,
	lowest: null,
	highest: null,
	exact: 0,
	lowerBound: 0,
	unknown: 1,
}

const CLEAN_LOT = {
	name: '0002-repo-a-clean',
	landing: { kind: 'landed', at: LATER },
} as const

type SkippedRow = {
	name: string
	/** Each lot of one store with the text of its events.jsonl. */
	lots: { lot: StoreSetup['lots'][number]; events: string }[]
	expected: object
}

const SKIPPED_ROWS: SkippedRow[] = [
	{
		name: 'two exact runs and 2 unreadable lines, beside a clean lot -> its sums lower bounds, the clean ones exact',
		lots: [
			{ lot: LANDED_LOT, events: `${UNREADABLE_LINE}${TWO_EXACT_RUNS}${TORN_LINE}` },
			{ lot: CLEAN_LOT, events: CLEAN_RUN },
		],
		expected: {
			damaged: 0,
			lots: [
				{
					lot: LANDED_LOT.name,
					skippedLines: 2,
					tokens: { value: 4800, exact: false, notExact: 2, stations: 2 },
					costIndex: { value: 9440, exact: false, notExact: 2, stations: 2 },
					money: [{ currency: 'USD', amount: 2 }],
				},
				{
					lot: CLEAN_LOT.name,
					skippedLines: 0,
					tokens: { value: 20, exact: true, notExact: 0, stations: 1 },
					costIndex: { value: 20, exact: true, notExact: 0, stations: 1 },
					money: [{ currency: 'EUR', amount: 3 }],
				},
			],
			byClass: [
				{
					riskClass: 'unknown',
					lots: 2,
					tokens: ONE_EXACT_ONE_BOUND,
					costIndex: ONE_EXACT_ONE_BOUND,
				},
			],
			byStation: [
				{
					station: 'implementer',
					runs: 1,
					tokens: atLeast(3520),
					costIndex: atLeast(8320),
					seconds: 600,
					untimed: 0,
					skippedLines: 2,
				},
				{
					station: 'reviewer',
					runs: 1,
					tokens: atLeast(1280),
					costIndex: atLeast(1120),
					seconds: 600,
					untimed: 0,
					skippedLines: 2,
				},
				{
					station: 'verifier',
					runs: 1,
					tokens: exact(20),
					costIndex: exact(20),
					seconds: 300,
					untimed: 0,
					skippedLines: 0,
				},
			],
			byTier: [
				{
					tier: 'fast',
					runs: 1,
					served: SERVED_ASKED,
					tokens: exact(20),
					costIndex: exact(20),
					skippedLines: 0,
				},
				{
					tier: 'standard',
					runs: 1,
					served: SERVED_ASKED,
					tokens: atLeast(1280),
					costIndex: atLeast(1120),
					skippedLines: 2,
				},
				{
					tier: 'strong',
					runs: 1,
					served: SERVED_ASKED,
					tokens: atLeast(3520),
					costIndex: atLeast(8320),
					skippedLines: 2,
				},
			],
			money: [
				{ currency: 'EUR', amount: 3, skippedLines: 0 },
				{ currency: 'USD', amount: 2, skippedLines: 2 },
			],
		},
	},
	{
		name: 'an unreadable line alone -> the figures unknown, 1 skipped line',
		lots: [{ lot: LANDED_LOT, events: UNREADABLE_LINE }],
		expected: {
			damaged: 0,
			lots: [
				{
					lot: LANDED_LOT.name,
					skippedLines: 1,
					tokens: { value: null, exact: false, notExact: expect.any(Number), stations: 0 },
					costIndex: { value: null, exact: false, notExact: expect.any(Number), stations: 0 },
					money: [],
				},
			],
			byClass: [{ riskClass: 'unknown', lots: 1, tokens: ONE_UNKNOWN, costIndex: ONE_UNKNOWN }],
			byStation: [],
			byTier: [],
			money: [],
		},
	},
]

describe('readLotStats: a lot with skipped event lines', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(SKIPPED_ROWS)('$name', ({ lots, expected }) => {
		const workspace = createStore({ repository: 'repo-a', lots: lots.map(({ lot }) => lot) })
		for (const { lot, events } of lots)
			writeFileSync(join(workspace.store, lot.name, STORE_FILES.events), events)

		const read = readFrom({ cwd: workspace.repository })

		expect(typeof read === 'string' ? read : skippedFiguresOf(read)).toEqual(expected)
	})
})
