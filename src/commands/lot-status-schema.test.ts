/**
 * The JSON of `lot status` has one source, `lot-status.schema.json`: it carries `schema: 1` and holds no fault for a
 * lot in every shape it takes; an unknown lot, an extra word and a damaged lot answer the exit shapes; a question
 * prints only the keys its schema states.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createBriefWorkspace, writeStoreLot } from '../../test/brief-workspace.ts'
import { damagedJson, damagedLotIn } from '../../test/damaged-lot-workspace.ts'
import { designLot } from '../../test/design-workspace.ts'
import { SHARED_LINE2_A, SHARED_LINE2_B } from '../../test/forecast-workspace.constants.ts'
import {
	createForecastWorkspace,
	startForecastLot,
	workInLot,
} from '../../test/forecast-workspace.ts'
import {
	makeKeepFolder,
	writeKeepDocument,
	keptJsonOf,
	writeKeepLine,
} from '../../test/keep-decision-workspace.ts'
import { startRealLot } from '../../test/lot-handover-workspace.ts'
import { QUESTION_LOT } from '../../test/lot-questions.constants.ts'
import { createQuestionLot, questionWith } from '../../test/lot-questions.ts'
import { SESSION_EARLY } from '../../test/lot-session-run.constants.ts'
import { sessionStartOf } from '../../test/lot-session-run.ts'
import { createStartWorkspace } from '../../test/lot-start-workspace.ts'
import { createStationLot } from '../../test/lot-station-workspace.ts'
import { statusJsonOf } from '../../test/lot-status-schema.ts'
import { REOPEN_TIME } from '../../test/reopen-lot.constants.ts'
import { reopenedReportOf, reopenTransitionOf } from '../../test/reopen-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { recordForecastRun } from '../lib/coordination/forecast-record.ts'
import { forecastLot } from '../lib/coordination/forecast.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LotStatusJson } from '../factory/json-schema/generated/lot-status.schema.generated.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A lot to read: where to run from and its name. */
type StatusLot = { cwd: string; name: string }

/** The status a probe reads: the document of the working shape. */
type Shown = LotStatusJson

type StatusRow = {
	title: string
	build: () => StatusLot
	/** What of the status shows that the lot is in the shape the row names. */
	probe: (status: Shown) => unknown
	expected: unknown
}

/** Two lots whose work collides in `src/shared.ts`, the first lot's gate having found it: the second's status holds a whole forecast. */
function lotWithWholeForecast(): StatusLot {
	const workspace = createForecastWorkspace()
	const first = startForecastLot({ workspace, feature: 'lot-a' })
	const second = startForecastLot({ workspace, feature: 'lot-b' })
	workInLot({ lot: first, files: { 'src/shared.ts': SHARED_LINE2_A } })
	workInLot({ lot: second, files: { 'src/shared.ts': SHARED_LINE2_B } })
	const run = forecastLot({
		lotFolder: first.lotFolder,
		trigger: 'gate',
		now: () => new Date('2026-11-17T13:00:00.000Z'),
	})
	if ('refusal' in run) throw new Error(run.refusal)
	recordForecastRun({ lotFolder: first.lotFolder, run, trigger: 'gate' })
	return { cwd: second.worktree, name: second.name }
}

/** A working lot of a scratch store whose lot folder `change` was given to. */
function stationLotWith(change: (lot: ReturnType<typeof createStationLot>) => void): StatusLot {
	const lot = createStationLot({ repositoryIsWorktree: true })
	change(lot)
	return { cwd: lot.cwd, name: lot.name }
}

/** A lot written by hand with `keep.jsonl` left as `keep` says. */
function keptLot(keep: (lotFolder: string) => void): StatusLot {
	const workspace = createBriefWorkspace()
	const lotFolder = writeStoreLot({ workspace, name: QUESTION_LOT, scope: ['src/'] })
	keep(lotFolder)
	return { cwd: workspace.repository, name: QUESTION_LOT }
}

function simulatedLot(): StatusLot {
	const lot = createStationLot({ simulated: true })
	return { cwd: lot.cwd, name: lot.name }
}

function stackedLot(): StatusLot {
	return stationLotWith((lot) =>
		writeFileSync(
			join(lot.lotFolder, 'stack.json'),
			JSON.stringify({ schema: 1, parent: '0005-repo-parent' }),
		),
	)
}

function lotWithDesign(): StatusLot {
	const lot = designLot({ declared: true })
	return { cwd: lot.cwd, name: lot.name }
}

function lotWithUnreadableScope(): StatusLot {
	const lot = startRealLot()
	writeFileSync(join(lot.lotFolder, 'scope-changes.jsonl'), 'not json\n')
	return { cwd: lot.start.cwd, name: lot.lotName }
}

const REOPEN = reopenTransitionOf({ seq: 2, at: REOPEN_TIME })

function reopenedLot(): StatusLot {
	const workspace = createBriefWorkspace()
	writeStoreLot({
		workspace,
		name: QUESTION_LOT,
		scope: ['src/'],
		registry: 'pending',
		later: [REOPEN],
	})
	return { cwd: workspace.repository, name: QUESTION_LOT }
}

function lotWithSession(): StatusLot {
	return stationLotWith((lot) => {
		sessionStartOf({ lot, now: SESSION_EARLY })
	})
}

function lotWithOpenQuestion(): StatusLot {
	const lot = createQuestionLot({ question: questionWith() })
	return { cwd: lot.workspace.repository, name: QUESTION_LOT }
}

function keptByDecision(): StatusLot {
	return keptLot((lotFolder) => writeKeepLine({ lotFolder }))
}

function keptForUnreadableLine(): StatusLot {
	return keptLot((lotFolder) => writeKeepDocument({ lotFolder, text: 'not a keep line\n' }))
}

function keptForUnreadableFile(): StatusLot {
	return keptLot((lotFolder) => makeKeepFolder({ lotFolder }))
}

const STATUS_ROWS: StatusRow[] = [
	{
		title: 'a working lot with a whole forecast',
		build: lotWithWholeForecast,
		probe: (status) => ({
			main: status.forecast?.main !== undefined,
			pairs: (status.forecast?.pairs.length ?? 0) > 0,
			range:
				status.forecast?.pairs.some((pair) =>
					pair.line.conflicts?.some((conflict) => conflict.lines.length > 0),
				) ?? false,
		}),
		expected: { main: true, pairs: true, range: true },
	},
	{
		title: 'a simulated lot',
		build: simulatedLot,
		probe: (status) => status.station,
		expected: null,
	},
	{
		title: 'a stacked lot',
		build: stackedLot,
		probe: (status) => JSON.stringify(status.stack).includes('0005-repo-parent'),
		expected: true,
	},
	{
		title: 'a lot with a design',
		build: lotWithDesign,
		probe: (status) => ({ required: status.design?.required, state: status.design?.state }),
		expected: { required: true, state: 'missing' },
	},
	{
		title: 'a lot kept by a decision',
		build: keptByDecision,
		probe: (status) => status.kept,
		expected: keptJsonOf(),
	},
	{
		title: 'a lot kept for a keep line that does not read',
		build: keptForUnreadableLine,
		probe: (status) => status.kept,
		expected: { unreadable: 1 },
	},
	{
		title: 'a lot kept for a keep file that cannot be read',
		build: keptForUnreadableFile,
		probe: (status) => status.kept,
		expected: { unreadableFile: 'EISDIR' },
	},
	{
		title: 'a lot with a scope change that does not read',
		build: lotWithUnreadableScope,
		probe: (status) => status.scope.unreadable,
		expected: 1,
	},
	{
		title: 'a reopened lot',
		build: reopenedLot,
		probe: (status) => status.reopened,
		expected: reopenedReportOf(REOPEN),
	},
	{
		title: 'a lot with a session recorded',
		build: lotWithSession,
		probe: (status) => status.session !== null && status.session.started !== null,
		expected: true,
	},
	{
		title: 'a lot with an open question',
		build: lotWithOpenQuestion,
		probe: (status) => ({
			count: status.questions.length,
			asked: typeof status.questions[0]?.asked,
		}),
		expected: { count: 1, asked: 'string' },
	},
]

/** `lot status <name> --json` from `cwd`, read as the status schema reads it. */
function statusOf(params: { cwd: string; argv: string[] }) {
	return statusJsonOf(runLot({ cwd: params.cwd, argv: ['status', ...params.argv, '--json'] }))
}

describe('lot status --json against its schema', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(STATUS_ROWS)('$title -> version 1, the shape of the row shown, no fault', (row) => {
		const lot = row.build()
		const { exitCode, json, faults } = statusOf({ cwd: lot.cwd, argv: [lot.name] })

		expect({
			exitCode,
			faults,
			version: (json as Shown).schema,
			shown: row.probe(json as Shown),
		}).toEqual({ exitCode: 0, faults: [], version: 1, shown: row.expected })
	})
})

/** A call of `lot status` that cannot show the status: where it runs, its words, and what it answers. */
type ExitCall = { cwd: string; argv: string[]; exitCode: number; json: unknown }

type ExitRow = { title: string; build: () => ExitCall }

function unknownIdCall(): ExitCall {
	const workspace = createBriefWorkspace()
	writeStoreLot({ workspace, name: QUESTION_LOT, scope: ['src/'] })
	return {
		cwd: workspace.repository,
		argv: ['9999'],
		exitCode: 2,
		json: { schema: 1, error: expect.stringContaining('9999'), next: null },
	}
}

function extraWordCall(): ExitCall {
	const workspace = createBriefWorkspace()
	writeStoreLot({ workspace, name: QUESTION_LOT, scope: ['src/'] })
	return {
		cwd: workspace.repository,
		argv: [QUESTION_LOT, '0008'],
		exitCode: 2,
		json: {
			schema: 1,
			error: expect.stringContaining('0008'),
			usage: expect.any(String),
			next: null,
		},
	}
}

function damagedLotCall(): ExitCall {
	const start = createStartWorkspace()
	const lot = damagedLotIn({ start, kind: 'identityMissing' })
	return {
		cwd: start.repository,
		argv: [lot.name],
		exitCode: 6,
		json: { schema: 1, ...damagedJson(lot) },
	}
}

const EXIT_ROWS: ExitRow[] = [
	{ title: 'an unknown id -> exit 2, the error shape', build: unknownIdCall },
	{ title: 'an extra word -> exit 2, the usage shape', build: extraWordCall },
	{ title: 'a damaged lot -> exit 6, the damaged shape', build: damagedLotCall },
]

describe(
	'lot status --json when it cannot show the status',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(EXIT_ROWS)('$title, version 1, no fault', (row) => {
			const call = row.build()

			expect(statusOf({ cwd: call.cwd, argv: call.argv })).toEqual({
				exitCode: call.exitCode,
				faults: [],
				json: call.json,
			})
		})
	},
)

describe('lot status --json prints a question', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a transition question holding a key the schema does not state -> only the stated keys, no fault', () => {
		const surplus = {
			...questionWith({ options: ['keep', 'replace'], details: 'more words', ask: 'who' }),
			surplus: 'a key no schema states',
		}
		const lot = createQuestionLot({ question: surplus })
		const { faults, json } = statusOf({ cwd: lot.workspace.repository, argv: [QUESTION_LOT] })

		expect({
			faults,
			keys: Object.keys((json as { questions: object[] }).questions[0] ?? {}).sort(),
		}).toEqual({
			faults: [],
			keys: ['ask', 'asked', 'audience', 'details', 'id', 'options', 'station', 'text'],
		})
	})
})
