/**
 * `dialecte lot stats [--days <n>] [--json]` (OB3a-1): the lots landed in the window from every store, as text and as
 * `--json`; it runs from any folder, names no lot, and reads files only.
 */
import { chmodSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createBriefWorkspace, writeStoreLot } from '../../test/brief-workspace.ts'
import { hashTree } from '../../test/lot-report-workspace.ts'
import { addWorktreeFolder, linkLot, writeStoreListFile } from '../../test/lot-stores.ts'
import { stationRun } from '../../test/report-events.ts'
import { effortLineOf, writeRiskLines } from '../../test/risk-workspace.ts'
import { schemasOf } from '../../test/schema-closure.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { faultLinesOf, schemaFaultsOf } from '../factory/json-schema/schema-faults.ts'
import { lotUsageLine, renderLotUsage } from '../lib/command-map/render-help.ts'
import { TIER_WEIGHTS } from '../lib/events/cost-index.constants.ts'
import { lotTotalOf } from '../lib/events/token-totals.ts'
import { LANDED_FILE, LANDED_SCHEMA } from '../lib/landing/landed-record.constants.ts'
import { textOf } from '../lib/print/print.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { BriefWorkspace } from '../../test/brief-workspace.types.ts'
import type { RiskLineClass } from '../factory/json-schema/generated/risk-line.schema.generated.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { LotEvent } from '../lib/events/event.types.ts'
import type { LotStats } from '../lib/stats/lot-stats.types.ts'

const NOW = new Date('2027-01-02T12:00:00.000Z')
const FROM = '2026-12-03T12:00:00.000Z'
const TO = '2027-01-02T12:00:00.000Z'
const LANDED_AT = '2026-12-20T09:00:00.000Z'
const TEN_DAYS_AGO = '2026-12-23T12:00:00.000Z'

const SCHEMA_FILE = 'lot-stats.schema.json'
const LAST_LINE = 'station runs only: a session outside a station is not counted'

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

type Tokens = {
	input: number
	output: number
	cacheRead: number
	cacheWrite: number
}

function tokensOf(params: Partial<Tokens>): Tokens {
	return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, ...params }
}

/** A run of a station: a command run setting `model-a`, what served it and what it reported. */
type RunSetup = {
	station: string
	/** `null`: the end alone is recorded, so the run has no time. */
	start: string | null
	end: string
	tier?: string
	/** A host run: no served model, whatever its end says. */
	host?: boolean
	served?: string
	tokens?: Tokens
	/** Its tokens are a lower bound. */
	atLeast?: boolean
	money?: number
	/** The currency of its money; USD when left out. */
	currency?: string
}

function eventsOf(params: { runs: RunSetup[] }): LotEvent[] {
	return params.runs.flatMap((run, index) =>
		stationRun({
			run: `run-${index + 1}`,
			station: run.station,
			start: run.start,
			end: run.end,
			startFields: {
				executor: run.host ? 'host' : 'command',
				model: 'model-a',
				...(run.tier !== undefined && { tier: run.tier }),
			},
			endFields: {
				model: run.served ?? 'model-a',
				...(run.tokens !== undefined && {
					tokens: run.tokens,
					runner: { tokenExactness: run.atLeast ? 'atLeast' : 'exact' },
				}),
				...(run.money !== undefined && {
					money: { amount: run.money, currency: run.currency ?? 'USD' },
				}),
			},
		}),
	)
}

type LotSetup = {
	name: string
	riskClass?: RiskLineClass
	/** The time its landed fact holds; `damaged`: a fact that does not read; none: never landed. */
	landed?: string
	runs?: RunSetup[]
	/** Written after the events of its runs: a line no record can be read from. */
	tail?: string
}

type StoreSetup = { repository: string; lots: LotSetup[] }

function writeLot(params: { workspace: BriefWorkspace; lot: LotSetup }): void {
	const { workspace, lot } = params
	const folder = writeStoreLot({
		workspace,
		name: lot.name,
		scope: ['src/'],
		repository: workspace.repository,
	})
	const events = eventsOf({ runs: lot.runs ?? [] })
	if (events.length > 0 || lot.tail !== undefined)
		writeFileSync(
			join(folder, STORE_FILES.events),
			`${events.map((event) => `${JSON.stringify(event)}\n`).join('')}${lot.tail ?? ''}`,
		)
	if (lot.riskClass !== undefined)
		writeRiskLines({
			folder,
			lines: [effortLineOf({ effort: 'high', class: lot.riskClass })],
		})
	if (lot.landed === 'damaged') writeFileSync(join(folder, LANDED_FILE), '{ not json\n')
	else if (lot.landed !== undefined)
		writeFileSync(
			join(folder, LANDED_FILE),
			`${JSON.stringify({ schema: LANDED_SCHEMA, how: 'host', tip: 'a'.repeat(40), base: 'main', at: lot.landed })}\n`,
		)
}

/** The repositories with their lots, their stores in the store list of the test's own state folder. */
function createStores(params: { stores: StoreSetup[] }): BriefWorkspace[] {
	// with no store no workspace stubs the state folder: never the person's own list
	vi.stubEnv('XDG_STATE_HOME', temporaryFolder('dialecte-stats-state-'))
	const workspaces = params.stores.map((store) => {
		const workspace = createBriefWorkspace({
			repositoryFolder: store.repository,
		})
		for (const lot of store.lots) writeLot({ workspace, lot })
		return workspace
	})
	writeStoreListFile({
		stores: workspaces.map((workspace) => realpathSync(workspace.store)),
	})
	return workspaces
}

/** `lot <words>` from a folder outside every repository. */
function statsRun(params: { words: string[]; cwd?: string }): CommandResult {
	return runLot({
		cwd: params.cwd ?? temporaryFolder('dialecte-stats-outside-'),
		argv: ['stats', ...params.words],
		now: NOW,
	})
}

const HIGH_RUNS_EXACT: RunSetup[] = [
	{
		station: 'implementer',
		tier: 'strong',
		start: '10:00',
		end: '11:32:30',
		tokens: tokensOf({
			input: 1_000_000,
			output: 1_000_000,
			cacheRead: 28_000_000,
		}),
		money: 2,
	},
	{
		station: 'reviewer',
		tier: 'standard',
		start: '12:00',
		end: '12:31',
		tokens: tokensOf({ input: 500_000, output: 500_000, cacheRead: 1_000_000 }),
	},
]

const HIGH_RUNS_BOUND: RunSetup[] = [
	{
		station: 'implementer',
		tier: 'strong',
		start: '10:00',
		end: '11:32:30',
		tokens: tokensOf({ input: 1_000_000, cacheRead: 19_000_000 }),
		money: 1.2,
	},
	{
		station: 'reviewer',
		tier: 'standard',
		start: '12:00',
		end: '12:31',
		tokens: tokensOf({ input: 1_000_000, cacheRead: 1_000_000 }),
		atLeast: true,
	},
]

const LIGHT_RUNS: RunSetup[] = [
	{
		station: 'implementer',
		tier: 'strong',
		start: '10:00',
		end: '11:32:30',
		host: true,
	},
	{ station: 'reviewer', start: '12:00', end: '12:31', host: true },
]

/** Four landed lots over two repositories: two high lots that reported, two light lots that reported nothing. */
const TWO_STORES: StoreSetup[] = [
	{
		repository: 'repo-b',
		lots: [
			{
				name: '0001-repo-b-exact',
				riskClass: 'high',
				landed: LANDED_AT,
				runs: HIGH_RUNS_EXACT,
			},
			{
				name: '0002-repo-b-bound',
				riskClass: 'high',
				landed: LANDED_AT,
				runs: HIGH_RUNS_BOUND,
			},
			{
				name: '0003-repo-b-light',
				riskClass: 'light',
				landed: LANDED_AT,
				runs: LIGHT_RUNS,
			},
		],
	},
	{
		repository: 'repo-a',
		lots: [
			{
				name: '0004-repo-a-light',
				riskClass: 'light',
				landed: LANDED_AT,
				runs: LIGHT_RUNS,
			},
		],
	},
]

const TWO_STORES_TEXT = [
	'4 lots landed since 2026-12-03 · repo-b 3, repo-a 1',
	'high         2 lots · tokens median 32M (1 exact, 1 lower bound) · index median 36M (1 exact, 1 lower bound)',
	'light        2 lots · tokens unknown (2 unknown) · index unknown (2 unknown)',
	'implementer  4 runs · tokens ≥ 50M · index ≥ 48M · 6h 10m',
	'reviewer     4 runs · tokens ≥ 4M · index ≥ 8M · 2h 4m',
	'standard     2 runs (2 as asked) · tokens ≥ 4M · index ≥ 8M',
	'strong       4 runs (2 as asked, 2 unknown) · tokens ≥ 50M · index ≥ 48M',
	'unknown      2 runs (2 unknown) · tokens unknown · index unknown',
	'money        3.2 USD (6 of 8 runs reported none)',
	LAST_LINE,
]

function servedRun(params: Partial<RunSetup>): RunSetup {
	return {
		station: 'implementer',
		tier: 'strong',
		start: '10:00',
		end: '10:10',
		...params,
	}
}

const ASKED_TOKENS = tokensOf({ input: 1_000_000 })

const OTHER_RUNS: RunSetup[] = [
	servedRun({ served: 'model-a+model-b' }),
	servedRun({ served: 'model-b' }),
	servedRun({ host: true }),
]

/** Two medium lots served as asked and two of no class served mixed, by another model or unknown. */
const SERVED_STORE: StoreSetup[] = [
	{
		repository: 'repo-a',
		lots: [
			{
				name: '0001-repo-a-one',
				riskClass: 'medium',
				landed: LANDED_AT,
				runs: [servedRun({ tokens: ASKED_TOKENS, money: 0.5 })],
			},
			{
				name: '0002-repo-a-two',
				riskClass: 'medium',
				landed: LANDED_AT,
				runs: [servedRun({ tokens: ASKED_TOKENS })],
			},
			{ name: '0003-repo-a-three', landed: LANDED_AT, runs: OTHER_RUNS },
			{ name: '0004-repo-a-four', landed: LANDED_AT, runs: OTHER_RUNS },
		],
	},
]

const SERVED_TEXT = [
	'4 lots landed since 2026-12-03 · repo-a 4',
	'medium       2 lots · tokens median 1M (2 exact) · index median 16M (2 exact)',
	'unknown      2 lots · tokens unknown (2 unknown) · index unknown (2 unknown)',
	'implementer  8 runs · tokens ≥ 2M · index ≥ 32M · 1h 20m',
	'strong       8 runs (2 as asked, 2 mixed, 2 by another model, 2 unknown) · tokens ≥ 2M · index ≥ 32M',
	'money        0.5 USD (7 of 8 runs reported none)',
	LAST_LINE,
]

/** A light lot with no station run: no label is as long as 8 characters. */
const BARE_LOT: LotSetup = { name: '0001-repo-a-bare', riskClass: 'light', landed: LANDED_AT }

const BARE_LINES = [
	'1 lot landed since 2026-12-03 · repo-a 1',
	'light     1 lot · tokens unknown (1 unknown) · index unknown (1 unknown)',
	'money     unknown',
]

function damagedLot(name: string): LotSetup {
	return { name, landed: 'damaged' }
}

/** One host run recorded by its end alone: no time, nothing reported. */
const UNTIMED_STORE: StoreSetup[] = [
	{
		repository: 'repo-a',
		lots: [
			{
				name: '0001-repo-a-untimed',
				riskClass: 'light',
				landed: LANDED_AT,
				runs: [{ station: 'implementer', start: null, end: '10:10', host: true }],
			},
		],
	},
]

const UNTIMED_TEXT = [
	'1 lot landed since 2026-12-03 · repo-a 1',
	'light        1 lot · tokens unknown (1 unknown) · index unknown (1 unknown)',
	'implementer  1 run · tokens unknown · index unknown · time unknown',
	'unknown      1 run (1 unknown) · tokens unknown · index unknown',
	'money        unknown',
	LAST_LINE,
]

const ONE_RUN_LOT: LotSetup = {
	name: '0001-repo-a-single',
	riskClass: 'high',
	landed: LANDED_AT,
	runs: [
		servedRun({
			end: '10:42',
			tokens: tokensOf({ input: 1_000_000, output: 400_000 }),
			money: 2,
		}),
	],
}

const ONE_RUN_LINES = [
	'1 lot landed since 2026-12-03 · repo-a 1',
	'high         1 lot · tokens median 1.4M (1 exact) · index median 22.4M (1 exact)',
	'implementer  1 run · tokens 1.4M · index 22.4M · 42m',
	'strong       1 run (1 as asked) · tokens 1.4M · index 22.4M',
	'money        2 USD',
]

const BOUND_RUNS: RunSetup[] = [servedRun({ tokens: ASKED_TOKENS, atLeast: true })]

/** Two high lots whose totals are both lower bounds: no exact one to take a median of. */
const BOUNDS_STORE: StoreSetup[] = [
	{
		repository: 'repo-a',
		lots: [
			{ name: '0001-repo-a-low', riskClass: 'high', landed: LANDED_AT, runs: BOUND_RUNS },
			{ name: '0002-repo-a-more', riskClass: 'high', landed: LANDED_AT, runs: BOUND_RUNS },
		],
	},
]

const BOUNDS_TEXT = [
	'2 lots landed since 2026-12-03 · repo-a 2',
	'high         2 lots · tokens unknown (2 lower bounds) · index unknown (2 lower bounds)',
	'implementer  2 runs · tokens ≥ 2M · index ≥ 32M · 20m',
	'strong       2 runs (2 as asked) · tokens ≥ 2M · index ≥ 32M',
	'money        unknown',
	LAST_LINE,
]

/** One lot paid in two currencies, one of its three runs reporting no money. */
const CURRENCY_STORE: StoreSetup[] = [
	{
		repository: 'repo-a',
		lots: [
			{
				name: '0001-repo-a-paid',
				riskClass: 'high',
				landed: LANDED_AT,
				runs: [
					servedRun({ tokens: ASKED_TOKENS, money: 3.2 }),
					servedRun({ tokens: ASKED_TOKENS, money: 0.5, currency: 'EUR' }),
					servedRun({ tokens: ASKED_TOKENS }),
				],
			},
		],
	},
]

const CURRENCY_TEXT = [
	'1 lot landed since 2026-12-03 · repo-a 1',
	'high         1 lot · tokens median 3M (1 exact) · index median 48M (1 exact)',
	'implementer  3 runs · tokens 3M · index 48M · 30m',
	'strong       3 runs (3 as asked) · tokens 3M · index 48M',
	'money        0.5 EUR, 3.2 USD (1 of 3 runs reported none)',
	LAST_LINE,
]

/** Two repositories with one lot each, the later name listed first and holding the first lot. */
const TIED_STORES: StoreSetup[] = [
	{ repository: 'repo-b', lots: [{ ...BARE_LOT, name: '0001-repo-b-bare' }] },
	{ repository: 'repo-a', lots: [{ ...BARE_LOT, name: '0002-repo-a-bare' }] },
]

const TIED_TEXT = [
	'2 lots landed since 2026-12-03 · repo-a 1, repo-b 1',
	'light     2 lots · tokens unknown (2 unknown) · index unknown (2 unknown)',
	'money     unknown',
	LAST_LINE,
]

/** The one exact run, then a line cut before its end. */
const SKIPPED_LINE_LOT: LotSetup = { ...ONE_RUN_LOT, tail: '{"at":"2026-12-20T10:50' }

const SKIPPED_LINE_TEXT = [
	'1 lot landed since 2026-12-03 · repo-a 1',
	'high         1 lot · tokens unknown (1 lower bound) · index unknown (1 lower bound)',
	'implementer  1 run · tokens ≥ 1.4M · index ≥ 22.4M · ≥ 42m',
	'strong       1 run (1 as asked) · tokens ≥ 1.4M · index ≥ 22.4M',
	'money        ≥ 2 USD',
	LAST_LINE,
]

/** A clean lot paid in EUR, before the lot with a skipped line, paid in USD. */
const CLEAN_EUR_LOT: LotSetup = {
	name: '0001-repo-a-clean',
	riskClass: 'high',
	landed: LANDED_AT,
	runs: [
		servedRun({
			station: 'verifier',
			tier: 'fast',
			tokens: tokensOf({ input: 2_000_000 }),
			money: 3,
			currency: 'EUR',
		}),
	],
}

const TWO_CURRENCY_SKIPPED_TEXT = [
	'2 lots landed since 2026-12-03 · repo-a 2',
	'high         2 lots · tokens median 2M (1 exact, 1 lower bound) · index median 2M (1 exact, 1 lower bound)',
	'verifier     1 run · tokens 2M · index 2M · 10m',
	'implementer  1 run · tokens ≥ 1.4M · index ≥ 22.4M · ≥ 42m',
	'fast         1 run (1 as asked) · tokens 2M · index 2M',
	'strong       1 run (1 as asked) · tokens ≥ 1.4M · index ≥ 22.4M',
	'money        3 EUR, ≥ 2 USD',
	LAST_LINE,
]

type TextRow = {
	name: string
	stores: StoreSetup[]
	words: string[]
	lines: string[]
}

const TEXT_ROWS: TextRow[] = [
	{
		name: 'two stores, high and light lots -> the header, a row per class, station and tier, the money',
		stores: TWO_STORES,
		words: [],
		lines: TWO_STORES_TEXT,
	},
	{
		name: 'every served word, a medium class and no class',
		stores: SERVED_STORE,
		words: [],
		lines: SERVED_TEXT,
	},
	{
		name: 'no store at all -> no lot landed',
		stores: [],
		words: [],
		lines: ['no lot landed in the last 30 days', LAST_LINE],
	},
	{
		name: 'a lot never landed -> no lot landed',
		stores: [{ repository: 'repo-a', lots: [{ name: '0001-repo-a-open' }] }],
		words: [],
		lines: ['no lot landed in the last 30 days', LAST_LINE],
	},
	{
		name: '--days 7 and a lot landed ten days ago -> no lot landed in the last 7 days',
		stores: [
			{
				repository: 'repo-a',
				lots: [{ name: '0001-repo-a-old', landed: TEN_DAYS_AGO }],
			},
		],
		words: ['--days', '7'],
		lines: ['no lot landed in the last 7 days', LAST_LINE],
	},
	{
		name: '--days 3650, the largest window, with no lot',
		stores: [],
		words: ['--days', '3650'],
		lines: ['no lot landed in the last 3650 days', LAST_LINE],
	},
	{
		name: '--days 1 -> the last 1 day',
		stores: [],
		words: ['--days', '1'],
		lines: ['no lot landed in the last 1 day', LAST_LINE],
	},
	{
		name: 'two repositories with as many lots -> by name in the header',
		stores: TIED_STORES,
		words: [],
		lines: TIED_TEXT,
	},
	{
		name: 'a host run with no time -> one lot, one run, time unknown, money unknown',
		stores: UNTIMED_STORE,
		words: [],
		lines: UNTIMED_TEXT,
	},
	{
		name: 'one exact run of 42 minutes with money -> no lower bound mark, money with no parentheses',
		stores: [{ repository: 'repo-a', lots: [ONE_RUN_LOT] }],
		words: [],
		lines: [...ONE_RUN_LINES, LAST_LINE],
	},
	{
		name: 'two lower-bound lots in a class and no exact one -> unknown, both counted',
		stores: BOUNDS_STORE,
		words: [],
		lines: BOUNDS_TEXT,
	},
	{
		name: 'money in two currencies',
		stores: CURRENCY_STORE,
		words: [],
		lines: CURRENCY_TEXT,
	},
	{
		name: 'a landed lot with no station run -> labels padded to 10',
		stores: [{ repository: 'repo-a', lots: [BARE_LOT] }],
		words: [],
		lines: [...BARE_LINES, LAST_LINE],
	},
	{
		name: 'a damaged fact beside a landed lot -> its line before the last, padded as the others',
		stores: [{ repository: 'repo-a', lots: [ONE_RUN_LOT, damagedLot('0002-repo-a-damaged')] }],
		words: [],
		lines: [
			...ONE_RUN_LINES,
			"damaged      1 lot's records do not read: it is not counted",
			LAST_LINE,
		],
	},
	{
		name: 'two damaged facts beside a landed lot -> the plural',
		stores: [
			{
				repository: 'repo-a',
				lots: [BARE_LOT, damagedLot('0002-repo-a-x'), damagedLot('0003-repo-a-y')],
			},
		],
		words: [],
		lines: [
			...BARE_LINES,
			"damaged   2 lots' records do not read: they are not counted",
			LAST_LINE,
		],
	},
	{
		name: 'a damaged fact and nothing landed -> its line before the last',
		stores: [{ repository: 'repo-a', lots: [damagedLot('0001-repo-a-x')] }],
		words: [],
		lines: [
			'no lot landed in the last 30 days',
			"damaged   1 lot's records do not read: it is not counted",
			LAST_LINE,
		],
	},
	{
		name: 'two damaged facts and nothing landed -> the plural',
		stores: [
			{
				repository: 'repo-a',
				lots: [damagedLot('0001-repo-a-x'), damagedLot('0002-repo-a-y')],
			},
		],
		words: [],
		lines: [
			'no lot landed in the last 30 days',
			"damaged   2 lots' records do not read: they are not counted",
			LAST_LINE,
		],
	},
	{
		name: 'a station with a timed run and one with no time -> its time marked as a lower bound',
		stores: [
			{
				repository: 'repo-a',
				lots: [
					{
						name: '0001-repo-a-partly',
						riskClass: 'light',
						landed: LANDED_AT,
						runs: [
							{ station: 'implementer', start: '10:00', end: '10:10', host: true },
							{ station: 'implementer', start: null, end: '10:20', host: true },
						],
					},
				],
			},
		],
		words: [],
		lines: [
			'1 lot landed since 2026-12-03 · repo-a 1',
			'light        1 lot · tokens unknown (1 unknown) · index unknown (1 unknown)',
			'implementer  2 runs · tokens unknown · index unknown · ≥ 10m',
			'unknown      2 runs (2 unknown) · tokens unknown · index unknown',
			'money        unknown',
			LAST_LINE,
		],
	},
	{
		name: 'a lot with a skipped event line -> tokens, index, time and money marked as lower bounds',
		stores: [{ repository: 'repo-a', lots: [SKIPPED_LINE_LOT] }],
		words: [],
		lines: SKIPPED_LINE_TEXT,
	},
	{
		name: 'a clean lot in EUR, then a lot with a skipped line in USD -> the USD sum alone marked',
		stores: [
			{
				repository: 'repo-a',
				lots: [CLEAN_EUR_LOT, { ...SKIPPED_LINE_LOT, name: '0002-repo-a-skipped' }],
			},
		],
		words: [],
		lines: TWO_CURRENCY_SKIPPED_TEXT,
	},
]

describe('lot stats: the text', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(TEXT_ROWS)('$name', ({ stores, words, lines }) => {
		createStores({ stores })

		const result = statsRun({ words })

		expect({ exitCode: result.exitCode, output: result.output }).toEqual({
			exitCode: 0,
			output: textOf(lines),
		})
	})
})

const UNKNOWN_TOTAL = { value: null, exactness: 'unknown' } as const
const NOT_REPORTED = { value: null, exact: false, notExact: 2, stations: 2 }
const NO_SPREAD = {
	median: null,
	lowest: null,
	highest: null,
	exact: 0,
	lowerBound: 0,
	unknown: 2,
}

function spreadOfOne(value: number) {
	return {
		median: value,
		lowest: value,
		highest: value,
		exact: 1,
		lowerBound: 1,
		unknown: 0,
	}
}

function servedCount(params: { asked?: number; unknown?: number }) {
	return { asked: 0, mixed: 0, other: 0, unknown: 0, ...params }
}

function lightLot(params: { lot: string; repository: string }): ExpectedStats['lots'][number] {
	return {
		...params,
		landedAt: LANDED_AT,
		riskClass: 'light',
		tokens: NOT_REPORTED,
		costIndex: NOT_REPORTED,
		money: [],
		skippedLines: 0,
	}
}

/** The count of skipped event lines an expected object holds beside its own fields. */
type Skipped = { skippedLines: number }

/** The document as expected: the answer with the untimed runs per station, the skipped lines and the stores not listed. */
type ExpectedStats = Omit<LotStats, 'lots' | 'byStation' | 'byTier' | 'money'> & {
	lots: (LotStats['lots'][number] & Skipped)[]
	byStation: (LotStats['byStation'][number] & { untimed: number } & Skipped)[]
	byTier: (LotStats['byTier'][number] & Skipped)[]
	money: (LotStats['money'][number] & Skipped)[]
	unlisted: string[]
}

const TWO_STORES_JSON: ExpectedStats = {
	schema: 1,
	from: FROM,
	to: TO,
	lots: [
		{
			lot: '0001-repo-b-exact',
			repository: 'repo-b',
			landedAt: LANDED_AT,
			riskClass: 'high',
			tokens: { value: 32_000_000, exact: true, notExact: 0, stations: 2 },
			costIndex: { value: 36_000_000, exact: true, notExact: 0, stations: 2 },
			money: [{ currency: 'USD', amount: 2, unknownStations: 1 }],
			skippedLines: 0,
		},
		{
			lot: '0002-repo-b-bound',
			repository: 'repo-b',
			landedAt: LANDED_AT,
			riskClass: 'high',
			tokens: { value: 22_000_000, exact: false, notExact: 1, stations: 2 },
			costIndex: { value: 20_000_000, exact: false, notExact: 1, stations: 2 },
			money: [{ currency: 'USD', amount: 1.2, unknownStations: 1 }],
			skippedLines: 0,
		},
		lightLot({ lot: '0003-repo-b-light', repository: 'repo-b' }),
		lightLot({ lot: '0004-repo-a-light', repository: 'repo-a' }),
	],
	byClass: [
		{
			riskClass: 'high',
			lots: 2,
			tokens: spreadOfOne(32_000_000),
			costIndex: spreadOfOne(36_000_000),
		},
		{ riskClass: 'light', lots: 2, tokens: NO_SPREAD, costIndex: NO_SPREAD },
	],
	byStation: [
		{
			station: 'implementer',
			runs: 4,
			tokens: { value: 50_000_000, exactness: 'atLeast' },
			costIndex: { value: 48_000_000, exactness: 'atLeast' },
			seconds: 22_200,
			untimed: 0,
			skippedLines: 0,
		},
		{
			station: 'reviewer',
			runs: 4,
			tokens: { value: 4_000_000, exactness: 'atLeast' },
			costIndex: { value: 8_000_000, exactness: 'atLeast' },
			seconds: 7_440,
			untimed: 0,
			skippedLines: 0,
		},
	],
	byTier: [
		{
			tier: 'standard',
			runs: 2,
			served: servedCount({ asked: 2 }),
			tokens: { value: 4_000_000, exactness: 'atLeast' },
			costIndex: { value: 8_000_000, exactness: 'atLeast' },
			skippedLines: 0,
		},
		{
			tier: 'strong',
			runs: 4,
			served: servedCount({ asked: 2, unknown: 2 }),
			tokens: { value: 50_000_000, exactness: 'atLeast' },
			costIndex: { value: 48_000_000, exactness: 'atLeast' },
			skippedLines: 0,
		},
		{
			tier: 'unknown',
			runs: 2,
			served: servedCount({ unknown: 2 }),
			tokens: UNKNOWN_TOTAL,
			costIndex: UNKNOWN_TOTAL,
			skippedLines: 0,
		},
	],
	money: [{ currency: 'USD', amount: 3.2, unknownStations: 6, skippedLines: 0 }],
	damaged: 0,
	unlisted: [],
	costWeights: TIER_WEIGHTS,
}

const NOTHING_JSON: ExpectedStats = {
	schema: 1,
	from: FROM,
	to: TO,
	lots: [],
	byClass: [],
	byStation: [],
	byTier: [],
	money: [],
	damaged: 0,
	unlisted: [],
	costWeights: TIER_WEIGHTS,
}

/** The faults of `json` against the shipped schema; one line when the schema file is not there. */
function statsFaultsOf(json: unknown): string[] {
	const schemas = schemasOf({ root: SCHEMA_FILE })
	const schema = schemas[SCHEMA_FILE]
	if (schema === undefined) return ['$: schema missing']
	return faultLinesOf({
		faults: schemaFaultsOf({ value: json, schema, schemas }),
	})
}

/** The exit, the document and its faults; the raw text when it is no JSON. */
function answerOf(result: CommandResult) {
	try {
		const json = JSON.parse(result.output) as LotStats
		return { exitCode: result.exitCode, json, faults: statsFaultsOf(json) }
	} catch {
		return {
			exitCode: result.exitCode,
			json: result.output,
			faults: ['$: output is not JSON'],
		}
	}
}

type JsonRow = { name: string; stores: StoreSetup[]; json: ExpectedStats }

const JSON_ROWS: JsonRow[] = [
	{
		name: 'two stores -> every lot, class, station, tier and the money',
		stores: TWO_STORES,
		json: TWO_STORES_JSON,
	},
	{ name: 'no lot landed -> empty lists', stores: [], json: NOTHING_JSON },
	{
		name: 'a damaged landed fact -> counted, never a landed lot, though the lot has runs',
		stores: [
			{
				repository: 'repo-a',
				lots: [
					{
						name: '0001-repo-a-damaged',
						landed: 'damaged',
						runs: HIGH_RUNS_EXACT,
					},
				],
			},
		],
		json: { ...NOTHING_JSON, damaged: 1 },
	},
]

describe('lot stats --json', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(JSON_ROWS)('$name', ({ stores, json }) => {
		createStores({ stores })

		expect(answerOf(statsRun({ words: ['--json'] }))).toEqual({
			exitCode: 0,
			json,
			faults: [],
		})
	})

	it('a document with an extra key faults', () => {
		expect(statsFaultsOf({ ...NOTHING_JSON, extra: 1 })).toEqual(['$.extra: unknown key'])
	})
})

type UnlistedRow = {
	name: string
	stores: StoreSetup[]
	/** The lines before the `unlisted` one. */
	before: string[]
	json: ExpectedStats
	/** The plain files the store list ends with, each in place of a store folder. */
	plainFiles: string[]
}

const UNLISTED_ROWS: UnlistedRow[] = [
	{
		name: 'nothing landed elsewhere',
		stores: [{ repository: 'repo-a', lots: [BARE_LOT] }],
		plainFiles: [],
		before: ['no lot landed in the last 30 days'],
		json: NOTHING_JSON,
	},
	{
		name: 'a lot landed in another store',
		stores: [
			{ repository: 'repo-a', lots: [{ ...BARE_LOT, name: '0002-repo-a-hidden' }] },
			{ repository: 'repo-b', lots: [{ ...BARE_LOT, name: '0001-repo-b-bare' }] },
		],
		plainFiles: [],
		before: [
			'1 lot landed since 2026-12-03 · repo-b 1',
			'light     1 lot · tokens unknown (1 unknown) · index unknown (1 unknown)',
			'money     unknown',
		],
		json: {
			...NOTHING_JSON,
			lots: [
				{
					...lightLot({ lot: '0001-repo-b-bare', repository: 'repo-b' }),
					tokens: lotTotalOf({ totals: [] }),
					costIndex: lotTotalOf({ totals: [] }),
				},
			],
			byClass: [
				{
					riskClass: 'light',
					lots: 1,
					tokens: { ...NO_SPREAD, unknown: 1 },
					costIndex: { ...NO_SPREAD, unknown: 1 },
				},
			],
		},
	},
	{
		name: 'two stores, one of mode 000 and one a plain file',
		stores: [{ repository: 'repo-a', lots: [BARE_LOT] }],
		plainFiles: ['dialecte-lots'],
		before: ['no lot landed in the last 30 days'],
		json: NOTHING_JSON,
	},
	{
		name: 'a damaged lot in another store',
		stores: [
			{ repository: 'repo-a', lots: [{ ...BARE_LOT, name: '0002-repo-a-hidden' }] },
			{ repository: 'repo-b', lots: [damagedLot('0001-repo-b-damaged')] },
		],
		plainFiles: [],
		before: [
			'no lot landed in the last 30 days',
			"damaged   1 lot's records do not read: it is not counted",
		],
		json: { ...NOTHING_JSON, damaged: 1 },
	},
]

describe('lot stats: a store that cannot be listed', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(UNLISTED_ROWS)('$name -> named in the text and in --json', (row) => {
		const { stores, before, json } = row
		const paths = createStores({ stores }).map((workspace) => realpathSync(workspace.store))
		const folder = realpathSync(temporaryFolder('dialecte-stats-file-'))
		const files = row.plainFiles.map((name) => join(folder, name))
		for (const file of files) writeFileSync(file, '')
		writeStoreListFile({ stores: [...paths, ...files] })
		const unlisted = [paths[0], ...files]
		lock(paths[0])

		const text = statsRun({ words: [] })

		expect({
			text: { exitCode: text.exitCode, output: text.output },
			json: answerOf(statsRun({ words: ['--json'] })),
		}).toEqual({
			text: {
				exitCode: 0,
				output: textOf([
					...before,
					...unlisted.map((path) => `unlisted  ${path} cannot be listed: its lots are not counted`),
					LAST_LINE,
				]),
			},
			json: { exitCode: 0, json: { ...json, unlisted }, faults: [] },
		})
	})
})

type PlaceRow = { name: string; cwdOf: (workspace: BriefWorkspace) => string }

const PLACE_ROWS: PlaceRow[] = [
	{
		name: 'a folder of no lot',
		cwdOf: () => temporaryFolder('dialecte-stats-outside-'),
	},
	{ name: 'the main checkout', cwdOf: (workspace) => workspace.repository },
	{
		name: "a lot's worktree",
		cwdOf: (workspace) => {
			const worktree = addWorktreeFolder({
				workspace,
				folderName: '0004-repo-a-light',
			})
			linkLot({
				worktree,
				lotFolder: join(workspace.store, '0004-repo-a-light'),
			})
			return worktree
		},
	},
]

describe('lot stats: anywhere, reading only', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(PLACE_ROWS)('from $name -> the same answer, the lot folders unchanged', ({ cwdOf }) => {
		const workspaces = createStores({ stores: TWO_STORES })
		// the second store: its lots come last, whichever store the read starts from
		const cwd = cwdOf(workspaces[1])
		const before = workspaces.map((workspace) => hashTree(workspace.store))
		// no program can be found from here on: the verb reads files
		vi.stubEnv('PATH', '')

		const answer = answerOf(statsRun({ cwd, words: ['--json'] }))

		expect({
			answer,
			folders: workspaces.map((workspace) => hashTree(workspace.store)),
		}).toEqual({
			answer: { exitCode: 0, json: TWO_STORES_JSON, faults: [] },
			folders: before,
		})
	})
})

const DAYS_REASON = 'lot stats --days takes a whole number from 1 to 3650, not '
const WORD_REASON = 'lot stats takes no id or word, not '

type UsageRow = { name: string; words: string[]; reason: string }

const USAGE_ROWS: UsageRow[] = [
	{ name: '--days 0', words: ['--days', '0'], reason: `${DAYS_REASON}0` },
	{
		name: '--days 3651',
		words: ['--days', '3651'],
		reason: `${DAYS_REASON}3651`,
	},
	{ name: '--days 1.5', words: ['--days', '1.5'], reason: `${DAYS_REASON}1.5` },
	{ name: '--days x', words: ['--days', 'x'], reason: `${DAYS_REASON}x` },
	{
		name: '--days without a value',
		words: ['--days'],
		reason: '--days needs a value',
	},
	{
		name: 'a lot id',
		words: ['0001-repo-a-exact'],
		reason: `${WORD_REASON}0001-repo-a-exact`,
	},
	{ name: 'two words', words: ['one', 'two'], reason: `${WORD_REASON}one two` },
	{
		name: 'an unknown option',
		words: ['--all'],
		reason: 'unknown option --all',
	},
]

describe('lot stats: usage', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(USAGE_ROWS)(
		'$name -> exit 2, the usage, and its reason under --json',
		({ words, reason }) => {
			createStores({ stores: [] })

			const text = statsRun({ words })
			const json = statsRun({ words: ['--json', ...words] })

			expect({
				text: { exitCode: text.exitCode, output: text.output },
				json: { exitCode: json.exitCode, output: answerOfUsage(json) },
			}).toEqual({
				text: { exitCode: 2, output: renderLotUsage() },
				json: {
					exitCode: 2,
					output: {
						schema: 1,
						error: reason,
						usage: lotUsageLine(),
						next: null,
					},
				},
			})
		},
	)
})

/** The usage document as JSON; the raw text when it is none. */
function answerOfUsage(result: CommandResult): unknown {
	try {
		return JSON.parse(result.output)
	} catch {
		return result.output
	}
}
