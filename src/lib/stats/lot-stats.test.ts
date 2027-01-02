/**
 * What landed lots used, summed (OB3a-1): a spread per risk class over the exact lots, the lower bounds and unknowns
 * counted beside it; the runs by station and by tier; money. Pure: plain lots, no disk.
 */
import { TIER_WEIGHTS } from '../events/cost-index.constants.ts'
import { lotTotalOf, sumLotMoney } from '../events/token-totals.ts'
import { buildLotStats } from './lot-stats.ts'

import { describe, expect, it } from 'vitest'

import type { StationRunRow } from '../events/lot-report.types.ts'
import type { StationTokenTotal } from '../events/token-totals.types.ts'
import type { LotStats, StatsLot, StatsSpread } from './lot-stats.types.ts'

const FROM = '2026-01-01T00:00:00.000Z'
const TO = '2026-01-31T00:00:00.000Z'
const LANDED_AT = '2026-01-15T10:00:00.000Z'

const UNKNOWN: StationTokenTotal = { value: null, exactness: 'unknown' }

function exact(value: number): StationTokenTotal {
	return { value, exactness: 'exact' }
}

function atLeast(value: number): StationTokenTotal {
	return { value, exactness: 'atLeast' }
}

/** One station run: `implementer` on `strong`, served as asked, nothing reported, unless said. */
function runOf(params: Partial<StationRunRow>): StationRunRow {
	return {
		run: 'run-1',
		station: 'implementer',
		step: null,
		round: null,
		attempt: null,
		agent: null,
		executor: 'command',
		vendor: null,
		model: 'model-a',
		tier: 'strong',
		effort: null,
		session: null,
		tokens: UNKNOWN,
		servedModel: 'model-a',
		served: 'asked',
		costIndex: UNKNOWN,
		money: null,
		time: { measuredSeconds: null, reportedSeconds: null, seconds: null },
		verdict: null,
		exit: null,
		skills: [],
		status: 'ended',
		outside: null,
		...params,
	}
}

function secondsOf(seconds: number): StationRunRow['time'] {
	return { measuredSeconds: seconds, reportedSeconds: null, seconds }
}

/** The count of skipped event lines an expected object holds beside its own fields. */
type Skipped = { skippedLines: number }

/** A landed lot whose totals are those of its runs. */
function lotOf(params: {
	lot: string
	riskClass: StatsLot['riskClass']
	runs: StationRunRow[]
	skippedLines?: number
}): StatsLot & Skipped {
	return {
		lot: params.lot,
		repository: 'repo-a',
		landedAt: LANDED_AT,
		riskClass: params.riskClass,
		runs: params.runs,
		tokens: lotTotalOf({ totals: params.runs.map((run) => run.tokens) }),
		costIndex: lotTotalOf({ totals: params.runs.map((run) => run.costIndex) }),
		money: sumLotMoney({ money: params.runs.map((run) => run.money) }),
		skippedLines: params.skippedLines ?? 0,
	}
}

/** The input of the sums for these lots, over the test window with nothing damaged. */
function inputOf(params: { lots: StatsLot[]; damaged?: number; unlisted?: string[] }): SumsInput {
	return {
		from: FROM,
		to: TO,
		lots: params.lots,
		damaged: params.damaged ?? 0,
		unlisted: params.unlisted ?? [],
	}
}

type SumsInput = Parameters<typeof buildLotStats>[0] & { unlisted: string[] }

function spreadOf(params: Partial<StatsSpread>): StatsSpread {
	return {
		median: null,
		lowest: null,
		highest: null,
		exact: 0,
		lowerBound: 0,
		unknown: 0,
		...params,
	}
}

/** One lot of the light class per list of run totals, each run's index equal to its tokens. */
function lightLots(params: { lots: StationTokenTotal[][] }): StatsLot[] {
	return params.lots.map((totals, index) =>
		lotOf({
			lot: `000${index + 1}-a-lot`,
			riskClass: 'light',
			runs: totals.map((total) => runOf({ tokens: total, costIndex: total })),
		}),
	)
}

type SpreadRow = { name: string; lots: StationTokenTotal[][]; expected: StatsSpread }

const SPREAD_ROWS: SpreadRow[] = [
	{
		name: '1 exact lot -> its value as median, lowest and highest',
		lots: [[exact(100)]],
		expected: spreadOf({ median: 100, lowest: 100, highest: 100, exact: 1 }),
	},
	{
		name: '2 exact lots -> the mean of both',
		lots: [[exact(100)], [exact(400)]],
		expected: spreadOf({ median: 250, lowest: 100, highest: 400, exact: 2 }),
	},
	{
		name: '3 exact lots, given unsorted -> the middle value by size, not by position',
		lots: [[exact(1000)], [exact(90)], [exact(200)]],
		expected: spreadOf({ median: 200, lowest: 90, highest: 1000, exact: 3 }),
	},
	{
		name: '4 exact lots -> the mean of the two middle values',
		lots: [[exact(400)], [exact(100)], [exact(200)], [exact(1000)]],
		expected: spreadOf({ median: 300, lowest: 100, highest: 1000, exact: 4 }),
	},
	{
		name: "a lot's runs are summed before the median",
		lots: [[exact(100), exact(50)]],
		expected: spreadOf({ median: 150, lowest: 150, highest: 150, exact: 1 }),
	},
	{
		name: 'an exact lot beside a lower bound -> the exact one alone in the median',
		lots: [[exact(100)], [atLeast(900)]],
		expected: spreadOf({ median: 100, lowest: 100, highest: 100, exact: 1, lowerBound: 1 }),
	},
	{
		name: 'a lot with an exact run and an unknown run -> a lower bound',
		lots: [[exact(100), UNKNOWN]],
		expected: spreadOf({ lowerBound: 1 }),
	},
	{
		name: 'only unknown, a lot with no station run among them -> no median',
		lots: [[UNKNOWN], []],
		expected: spreadOf({ unknown: 2 }),
	},
]

describe('buildLotStats: the spread of a class', () => {
	it.each(SPREAD_ROWS)('$name', ({ lots, expected }) => {
		expect(buildLotStats(inputOf({ lots: lightLots({ lots }) })).byClass).toEqual([
			{ riskClass: 'light', lots: lots.length, tokens: expected, costIndex: expected },
		])
	})

	it('tokens and index spread apart: exact tokens with no index', () => {
		const lot = lotOf({
			lot: '0001-a-lot',
			riskClass: 'medium',
			runs: [runOf({ tokens: exact(100) })],
		})

		expect(buildLotStats(inputOf({ lots: [lot] })).byClass).toEqual([
			{
				riskClass: 'medium',
				lots: 1,
				tokens: spreadOf({ median: 100, lowest: 100, highest: 100, exact: 1 }),
				costIndex: spreadOf({ unknown: 1 }),
			},
		])
	})
})

/** A lot of one run: its class, that run's tokens and index. */
type ClassedLot = {
	riskClass: StatsLot['riskClass']
	tokens: StationTokenTotal
	costIndex: StationTokenTotal
}

const CLASSED_LOTS: ClassedLot[] = [
	{ riskClass: null, tokens: UNKNOWN, costIndex: UNKNOWN },
	{ riskClass: 'light', tokens: exact(1000), costIndex: exact(4000) },
	{ riskClass: 'high', tokens: exact(100), costIndex: exact(1600) },
	{ riskClass: 'light', tokens: atLeast(50), costIndex: atLeast(200) },
	{ riskClass: 'high', tokens: exact(300), costIndex: UNKNOWN },
]

const HIGH_ROW: LotStats['byClass'][number] = {
	riskClass: 'high',
	lots: 2,
	tokens: spreadOf({ median: 200, lowest: 100, highest: 300, exact: 2 }),
	costIndex: spreadOf({ median: 1600, lowest: 1600, highest: 1600, exact: 1, unknown: 1 }),
}

const LIGHT_ROW: LotStats['byClass'][number] = {
	riskClass: 'light',
	lots: 2,
	tokens: spreadOf({ median: 1000, lowest: 1000, highest: 1000, exact: 1, lowerBound: 1 }),
	costIndex: spreadOf({ median: 4000, lowest: 4000, highest: 4000, exact: 1, lowerBound: 1 }),
}

const NO_CLASS_ROW: LotStats['byClass'][number] = {
	riskClass: 'unknown',
	lots: 1,
	tokens: spreadOf({ unknown: 1 }),
	costIndex: spreadOf({ unknown: 1 }),
}

type ClassRow = { name: string; lots: ClassedLot[]; expected: LotStats['byClass'] }

const CLASS_ROWS: ClassRow[] = [
	{
		name: 'every class and none -> high, medium, light, unknown',
		lots: [...CLASSED_LOTS, { riskClass: 'medium', tokens: exact(500), costIndex: exact(2000) }],
		expected: [
			HIGH_ROW,
			{
				riskClass: 'medium',
				lots: 1,
				tokens: spreadOf({ median: 500, lowest: 500, highest: 500, exact: 1 }),
				costIndex: spreadOf({ median: 2000, lowest: 2000, highest: 2000, exact: 1 }),
			},
			LIGHT_ROW,
			NO_CLASS_ROW,
		],
	},
	{
		name: 'two classes and one lot without -> three groups, no empty one',
		lots: CLASSED_LOTS,
		expected: [HIGH_ROW, LIGHT_ROW, NO_CLASS_ROW],
	},
]

describe('buildLotStats: the classes', () => {
	it.each(CLASS_ROWS)('$name', ({ lots, expected }) => {
		const landed = lots.map(({ riskClass, tokens, costIndex }, index) =>
			lotOf({ lot: `000${index + 1}-a-lot`, riskClass, runs: [runOf({ tokens, costIndex })] }),
		)

		expect(buildLotStats(inputOf({ lots: landed })).byClass).toEqual(expected)
	})
})

describe('buildLotStats: the whole answer', () => {
	it('no lot -> empty lists, the window, the damaged count, the unlisted stores and the weights', () => {
		expect(buildLotStats(inputOf({ lots: [], damaged: 2, unlisted: ['/a-store'] }))).toEqual({
			unlisted: ['/a-store'],
			schema: 1,
			from: FROM,
			to: TO,
			lots: [],
			byClass: [],
			byStation: [],
			byTier: [],
			money: [],
			damaged: 2,
			costWeights: TIER_WEIGHTS,
		})
	})

	it('one lot -> listed without its runs, in one class, station and tier row', () => {
		const lot = lotOf({
			lot: '0001-a-lot',
			riskClass: 'high',
			runs: [
				runOf({
					tokens: exact(100),
					costIndex: exact(1600),
					money: { amount: 2, currency: 'USD' },
					time: secondsOf(60),
				}),
			],
		})
		const { runs: _runs, ...listed } = lot
		const spread = { exact: 1, lowerBound: 0, unknown: 0 }

		expect(buildLotStats(inputOf({ lots: [lot], damaged: 1 }))).toEqual({
			unlisted: [],
			schema: 1,
			from: FROM,
			to: TO,
			lots: [listed],
			byClass: [
				{
					riskClass: 'high',
					lots: 1,
					tokens: { median: 100, lowest: 100, highest: 100, ...spread },
					costIndex: { median: 1600, lowest: 1600, highest: 1600, ...spread },
				},
			],
			byStation: [
				{
					station: 'implementer',
					runs: 1,
					tokens: exact(100),
					costIndex: exact(1600),
					seconds: 60,
					untimed: 0,
					skippedLines: 0,
				},
			],
			byTier: [
				{
					tier: 'strong',
					runs: 1,
					served: { asked: 1, mixed: 0, other: 0, unknown: 0 },
					tokens: exact(100),
					costIndex: exact(1600),
					skippedLines: 0,
				},
			],
			money: [{ currency: 'USD', amount: 2, skippedLines: 0 }],
			damaged: 1,
			costWeights: TIER_WEIGHTS,
		})
	})
})

/** One lot per list of runs, all of one class. */
function lotsOfRuns(params: { lots: StationRunRow[][] }): StatsLot[] {
	return params.lots.map((runs, index) =>
		lotOf({ lot: `000${index + 1}-a-lot`, riskClass: 'light', runs }),
	)
}

type StationGroupRow = {
	name: string
	lots: StationRunRow[][]
	expected: (LotStats['byStation'][number] & { untimed: number } & Skipped)[]
}

const STATION_ROWS: StationGroupRow[] = [
	{
		name: 'one station over two lots -> runs, tokens, index and seconds added',
		lots: [
			[runOf({ tokens: exact(100), costIndex: exact(1600), time: secondsOf(60) })],
			[runOf({ tokens: exact(50), costIndex: exact(800), time: secondsOf(30) })],
		],
		expected: [
			{
				station: 'implementer',
				runs: 2,
				tokens: exact(150),
				costIndex: exact(2400),
				seconds: 90,
				untimed: 0,
				skippedLines: 0,
			},
		],
	},
	{
		name: 'a run that reported nothing -> the sums are lower bounds',
		lots: [
			[
				runOf({ tokens: exact(100), costIndex: exact(1600), time: secondsOf(60) }),
				runOf({ run: 'run-2' }),
			],
		],
		expected: [
			{
				station: 'implementer',
				runs: 2,
				tokens: atLeast(100),
				costIndex: atLeast(1600),
				seconds: 60,
				untimed: 1,
				skippedLines: 0,
			},
		],
	},
	{
		name: 'two stations, one reporting nothing -> a row each, its sums unknown and its seconds null',
		lots: [
			[
				runOf({ station: 'implementer', tokens: exact(100), time: secondsOf(60) }),
				runOf({ run: 'run-2', station: 'reviewer' }),
			],
		],
		expected: [
			{
				station: 'implementer',
				runs: 1,
				tokens: exact(100),
				costIndex: UNKNOWN,
				seconds: 60,
				untimed: 0,
				skippedLines: 0,
			},
			{
				station: 'reviewer',
				runs: 1,
				tokens: UNKNOWN,
				costIndex: UNKNOWN,
				seconds: null,
				untimed: 1,
				skippedLines: 0,
			},
		],
	},
	{
		name: 'a run with reported seconds alone -> its seconds summed',
		lots: [
			[
				runOf({
					tokens: exact(100),
					costIndex: exact(1600),
					time: { measuredSeconds: null, reportedSeconds: 30, seconds: 30 },
				}),
			],
		],
		expected: [
			{
				station: 'implementer',
				runs: 1,
				tokens: exact(100),
				costIndex: exact(1600),
				seconds: 30,
				untimed: 0,
				skippedLines: 0,
			},
		],
	},
	{
		name: 'two runs with no time and a timed one, over two lots -> untimed 2',
		lots: [[runOf({}), runOf({ run: 'run-2', time: secondsOf(60) })], [runOf({})]],
		expected: [
			{
				station: 'implementer',
				runs: 3,
				tokens: UNKNOWN,
				costIndex: UNKNOWN,
				seconds: 60,
				untimed: 2,
				skippedLines: 0,
			},
		],
	},
]

describe('buildLotStats: by station', () => {
	it.each(STATION_ROWS)('$name', ({ lots, expected }) => {
		expect(
			[...buildLotStats(inputOf({ lots: lotsOfRuns({ lots }) })).byStation].sort((left, right) =>
				left.station.localeCompare(right.station),
			),
		).toEqual(expected)
	})
})

type TierGroupRow = {
	name: string
	lots: StationRunRow[][]
	expected: (LotStats['byTier'][number] & Skipped)[]
}

const TIER_ROWS: TierGroupRow[] = [
	{
		name: 'strong served as asked and unknown -> one row, both counts',
		lots: [
			[
				runOf({ tokens: exact(100), costIndex: exact(1600) }),
				runOf({ run: 'run-2', served: 'unknown', tokens: exact(50) }),
			],
		],
		expected: [
			{
				tier: 'strong',
				runs: 2,
				served: { asked: 1, mixed: 0, other: 0, unknown: 1 },
				tokens: exact(150),
				costIndex: atLeast(1600),
				skippedLines: 0,
			},
		],
	},
	{
		name: 'every served word over two lots -> each counted',
		lots: [
			[runOf({ served: 'asked' }), runOf({ run: 'run-2', served: 'mixed' })],
			[
				runOf({ served: 'other' }),
				runOf({ run: 'run-2', served: 'other' }),
				runOf({ run: 'run-3', served: 'unknown' }),
			],
		],
		expected: [
			{
				tier: 'strong',
				runs: 5,
				served: { asked: 1, mixed: 1, other: 2, unknown: 1 },
				tokens: UNKNOWN,
				costIndex: UNKNOWN,
				skippedLines: 0,
			},
		],
	},
	{
		name: 'two tiers -> a row each with its own sums',
		lots: [
			[
				runOf({ tier: 'standard', tokens: exact(10), costIndex: exact(40) }),
				runOf({ run: 'run-2', tier: 'strong', tokens: atLeast(100), costIndex: atLeast(1600) }),
			],
		],
		expected: [
			{
				tier: 'standard',
				runs: 1,
				served: { asked: 1, mixed: 0, other: 0, unknown: 0 },
				tokens: exact(10),
				costIndex: exact(40),
				skippedLines: 0,
			},
			{
				tier: 'strong',
				runs: 1,
				served: { asked: 1, mixed: 0, other: 0, unknown: 0 },
				tokens: atLeast(100),
				costIndex: atLeast(1600),
				skippedLines: 0,
			},
		],
	},
	{
		name: 'no tier and hand-typed names -> one unknown row, apart from the named tier',
		lots: [
			[
				runOf({ tier: null, served: 'unknown', tokens: exact(10) }),
				runOf({ run: 'run-2', tier: 'opus', served: 'unknown', tokens: exact(20) }),
			],
			[
				runOf({ tier: 'constructor', served: 'unknown', tokens: exact(30) }),
				runOf({ run: 'run-2', tier: 'strong', tokens: exact(100), costIndex: exact(1600) }),
			],
		],
		expected: [
			{
				tier: 'strong',
				runs: 1,
				served: { asked: 1, mixed: 0, other: 0, unknown: 0 },
				tokens: exact(100),
				costIndex: exact(1600),
				skippedLines: 0,
			},
			{
				tier: 'unknown',
				runs: 3,
				served: { asked: 0, mixed: 0, other: 0, unknown: 3 },
				tokens: exact(60),
				costIndex: UNKNOWN,
				skippedLines: 0,
			},
		],
	},
]

describe('buildLotStats: by tier', () => {
	it.each(TIER_ROWS)('$name', ({ lots, expected }) => {
		expect(
			[...buildLotStats(inputOf({ lots: lotsOfRuns({ lots }) })).byTier].sort((left, right) =>
				left.tier.localeCompare(right.tier),
			),
		).toEqual(expected)
	})
})

type MoneyRow = {
	name: string
	lots: StationRunRow[][]
	expected: (LotStats['money'][number] & Skipped)[]
}

const MONEY_ROWS: MoneyRow[] = [
	{
		name: 'every run reported -> one sum across lots, none counted missing',
		lots: [
			[runOf({ money: { amount: 0.1, currency: 'USD' } })],
			[runOf({ money: { amount: 0.2, currency: 'USD' } })],
		],
		expected: [{ currency: 'USD', amount: 0.3, skippedLines: 0 }],
	},
	{
		name: 'two currencies and runs with none -> a sum each, the runs without counted over all lots',
		lots: [
			[runOf({ money: { amount: 2, currency: 'USD' } }), runOf({ run: 'run-2' })],
			[runOf({ money: { amount: 1.5, currency: 'EUR' } }), runOf({ run: 'run-2' })],
			[runOf({})],
		],
		expected: [
			{ currency: 'EUR', amount: 1.5, unknownStations: 3, skippedLines: 0 },
			{ currency: 'USD', amount: 2, unknownStations: 3, skippedLines: 0 },
		],
	},
	{
		name: 'no run reported money -> no sum',
		lots: [[runOf({})]],
		expected: [],
	},
]

describe('buildLotStats: money', () => {
	it.each(MONEY_ROWS)('$name', ({ lots, expected }) => {
		expect(buildLotStats(inputOf({ lots: lotsOfRuns({ lots }) })).money).toEqual(expected)
	})
})

/** A run of one station, tier and currency: every row of the sums takes it. */
const PAID_RUN = runOf({
	tokens: exact(100),
	costIndex: exact(1600),
	money: { amount: 1, currency: 'USD' },
})

describe('buildLotStats: skipped lines', () => {
	it("2 lines of a lot of two runs, 1 of another, then a clean lot -> 3 on each row, a lot's lines once", () => {
		const lots = [
			{ runs: [PAID_RUN, { ...PAID_RUN, run: 'run-2' }], skippedLines: 2 },
			{ runs: [PAID_RUN], skippedLines: 1 },
			{ runs: [PAID_RUN], skippedLines: 0 },
		].map((lot, index) => lotOf({ lot: `000${index + 1}-a-lot`, riskClass: 'light', ...lot }))

		const { byStation, byTier, money } = buildLotStats(inputOf({ lots }))

		expect({ byStation, byTier, money }).toMatchObject({
			byStation: [{ station: 'implementer', runs: 4, skippedLines: 3 }],
			byTier: [{ tier: 'strong', runs: 4, skippedLines: 3 }],
			money: [{ currency: 'USD', amount: 4, skippedLines: 3 }],
		})
	})
})
