/**
 * A case refused as written after the code names, before a person's accept, the test-writer station route the lot's
 * state takes; each printed route is followed from the line to a red flagged `red on base` and a green, with no accept.
 */
import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'

import {
	LOT_BUGGY,
	LOT_DONE,
	LOT_FILE_TEST,
	LOT_NEGATIVE_CALL,
	LOT_NEGATIVE_CASE,
	LOT_PERSON,
	LOT_PRODUCTION,
	LOT_SUM_CALL,
} from '../../test/accept-standing-lot.constants.ts'
import { addTestOf, afterCodeLot, lineOf } from '../../test/accept-standing-lot.ts'
import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import { FIXTURE_TEMPLATE_PATH } from '../../test/change-request-template.constants.ts'
import { recordingHost } from '../../test/land-lot.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { cliTemplate } from '../../test/lot-describe.ts'
import { recordWalkUpTo } from '../../test/lot-station-workspace.ts'
import { writeReadyMark } from '../../test/reopen-lot.ts'
import { writeQuestion } from '../../test/reopen-station.ts'
import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { raiseQuestion } from '../lib/store/questions.ts'
import { stationOrderRefusalOf } from '../lib/store/station-order.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { RED_ON_BASE_FLAG } from '../lib/tdd/tdd.constants.ts'
import { runLotLand } from './lot-land.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RebuiltLot } from '../../test/carry-tdd-workspace.types.ts'
import type { LotStatusStationKind } from '../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { TddReceipt } from '../lib/tdd/tdd.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const VERDICT = 'it ran green and fails on the lot base: written after the code'
const REASON = 'the sum of a negative'

function nameOf(lot: RebuiltLot): string {
	return basename(lot.lotFolder)
}

function personNote(lot: RebuiltLot): string {
	return `with no red of it in a review round, a person accepts it from the main checkout: dialecte lot accept '${LOT_NEGATIVE_CASE}' "<reason>" --by <who> --lot ${nameOf(lot)}`
}

function routedLine(params: { lot: RebuiltLot; where: string }): string {
	return `refused  ${LOT_NEGATIVE_CASE}  ${VERDICT}  ${params.where} run dialecte lot revised '${LOT_NEGATIVE_CASE}' "<reason>", then dialecte tdd red judges it on the lot base; else, ${personNote(params.lot)}`
}

function startWords(params: { lot: RebuiltLot; reopen?: boolean }): string {
	return params.reopen
		? `in a test-writer station (dialecte lot station ${nameOf(params.lot)} start test-writer --step <n> --reopen "<why>")`
		: `in a test-writer station (dialecte lot station ${nameOf(params.lot)} start test-writer --step <n>)`
}

function answerWords(lot: RebuiltLot): string {
	return `once dialecte lot answer ${nameOf(lot)} q1 "<answer>" (run from the main checkout) is recorded, `
}

function stationVerb(lot: RebuiltLot, words: string[]): ReturnType<typeof runLot> {
	return runLot({
		cwd: lot.worktree,
		argv: ['station', nameOf(lot), ...words],
		now: new Date(),
		host: recordingHost().host,
	})
}

function startStation(lot: RebuiltLot, station: string): string {
	const started = stationVerb(lot, ['start', station, '--step', '1'])
	const run = /--run (\S+)/.exec(started.output)?.[1]
	if (started.exitCode !== 0 || run === undefined) throw new Error(started.output)
	return run
}

function endStation(lot: RebuiltLot, station: string, run: string): void {
	const ended = stationVerb(lot, ['end', station, '--run', run])
	if (ended.exitCode !== 0) throw new Error(ended.output)
}

function askQuestion(lot: RebuiltLot, audience: 'caller' | 'person' = 'caller'): void {
	raiseQuestion({
		lotFolder: lot.lotFolder,
		audience,
		station: 'test-writer',
		text: 'One question, one line.',
		by: 'caller',
		now: new Date(),
	})
}

async function landedLot(before?: (lot: RebuiltLot) => void): Promise<RebuiltLot> {
	const lot = await rebuiltLot({
		committed: {
			[LOT_PRODUCTION]: LOT_BUGGY,
			[LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL]),
			[FIXTURE_TEMPLATE_PATH]: cliTemplate(),
		},
		source: { canned: true },
		rebuilt: {
			[LOT_PRODUCTION]: LOT_DONE,
			[LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL, LOT_NEGATIVE_CALL]),
		},
		from: false,
		scope: ['src/'],
	})
	const [root, worktree] = [lot.start.repository, lot.worktree]
	const origin = join(temporaryFolder('dialecte-route-origin-'), 'origin.git')
	git({ root, args: ['init', '-q', '--bare', '-b', 'main', origin] })
	git({ root, args: ['remote', 'add', 'origin', origin] })
	git({ root, args: ['push', '-q', '-u', 'origin', 'main'] })
	git({ root: worktree, args: ['add', '-A'] })
	git({ root: worktree, args: ['commit', '-qm', 'fix(add): negatives', '--no-verify'] })
	before?.(lot)
	const landed = runLotLand({ cwd: root, argv: [nameOf(lot)], host: recordingHost().host })
	if (landed.exitCode !== 0) throw new Error(landed.output)
	return lot
}

async function redLine(lot: RebuiltLot): Promise<string> {
	const red = await tddIn({ cwd: lot.worktree, argv: ['red'] })
	return lineOf(red.output, LOT_NEGATIVE_CASE)
}

function lastReceipt(lot: RebuiltLot): TddReceipt | undefined {
	const ledger = readLedger(lot.worktree)
	if ('failure' in ledger) return undefined
	return ledger.entries
		.filter(
			(entry): entry is TddReceipt =>
				entry.kind !== 'freeze' && `${entry.file}::${entry.name}` === LOT_NEGATIVE_CASE,
		)
		.at(-1)
}

async function follow(lot: RebuiltLot, line: string) {
	const exits: Record<string, number> = {}
	for (const [, name = '', question = '', byWho] of line.matchAll(
		/dialecte lot answer (\S+) (q\d+) "<answer>"( --by <who>)?/g,
	)) {
		const by = byWho ? ['--by', LOT_PERSON] : []
		const argv = ['answer', name, question, 'keep', ...by]
		const answered = runLot({ cwd: lot.start.repository, argv, now: new Date() })
		exits.answer = Math.max(exits.answer ?? 0, answered.exitCode)
	}
	const start = /dialecte lot station \S+ start test-writer --step <n>( --reopen "<why>")?/.exec(
		line,
	)
	if (start)
		exits.start = stationVerb(lot, [
			'start',
			'test-writer',
			'--step',
			'1',
			...(start[1] ? ['--reopen', 'the case needs its red'] : []),
		]).exitCode
	const testCase = /run dialecte lot revised '([^']+)' "<reason>"/.exec(line)?.[1]
	if (testCase !== undefined)
		exits.revised = (
			await lotCommand({ cwd: lot.worktree, argv: ['revised', testCase, REASON] })
		).exitCode
	exits.red = (await tddIn({ cwd: lot.worktree, argv: ['red'] })).exitCode
	const receipt = lastReceipt(lot)
	exits.green = (await tddIn({ cwd: lot.worktree, argv: ['green'] })).exitCode
	return {
		exits,
		red: [receipt?.kind, receipt?.flags?.includes(RED_ON_BASE_FLAG)],
		accepted: existsSync(join(lot.lotFolder, 'accepts.jsonl')),
	}
}

function followed(...named: string[]) {
	const exits = Object.fromEntries([...named, 'revised', 'red', 'green'].map((step) => [step, 0]))
	return { exits, red: ['red', true], accepted: false }
}

type RouteRow = {
	arrange: () => Promise<{ lot: RebuiltLot; end?: () => void }>
	where: (lot: RebuiltLot) => string
	named: string[]
}

function atWork(given?: (lot: RebuiltLot) => void | (() => void)): RouteRow['arrange'] {
	return async () => {
		const lot = await afterCodeLot()
		return { lot, end: given?.(lot) || undefined }
	}
}

function writerRunning(lot: RebuiltLot): void {
	startStation(lot, 'test-writer')
}

function implementerRunning(lot: RebuiltLot): () => void {
	const eventsFile = join(lot.lotFolder, STORE_FILES.events)
	const walked = { ...lot, name: nameOf(lot), eventsFile }
	recordWalkUpTo({ lot: walked, station: 'implementer', step: 1 })
	const run = startStation(lot, 'implementer')
	return () => endStation(lot, 'implementer', run)
}

async function landedWithQuestion() {
	const lot = await landedLot()
	writeQuestion({ lot })
	return { lot }
}

async function landedWithWriterOpen() {
	let run = ''
	const lot = await landedLot((working) => {
		run = startStation(working, 'test-writer')
	})
	return { lot, end: () => endStation(lot, 'test-writer', run) }
}

function startReopen(lot: RebuiltLot): string {
	return startWords({ lot, reopen: true })
}

const ROUTE_ROWS: [string, RouteRow][] = [
	[
		'1.2 a working lot with no station → the start, followed',
		{ arrange: atWork(), where: (lot) => startWords({ lot }), named: ['start'] },
	],
	[
		'1.4 a landed lot → the start holds --reopen, followed',
		{ arrange: async () => ({ lot: await landedLot() }), where: startReopen, named: ['start'] },
	],
	[
		'1.5 the test-writer station running → no start, followed from lot revised',
		{ arrange: atWork(writerRunning), where: () => 'in this test-writer station', named: [] },
	],
	[
		'1.6 the implementer station running → once it has ended, then followed',
		{
			arrange: atWork(implementerRunning),
			where: (lot) => `once the implementer station has ended, ${startWords({ lot })}`,
			named: ['start'],
		},
	],
	[
		'1.8 an open question, no station → the answer first, followed',
		{
			arrange: atWork((lot) => askQuestion(lot)),
			where: (lot) => `${answerWords(lot)}${startWords({ lot })}`,
			named: ['answer', 'start'],
		},
	],
	[
		'1.8 two open questions, one a person’s → both answers in order, followed',
		{
			arrange: atWork((lot) => {
				askQuestion(lot)
				askQuestion(lot, 'person')
			}),
			where: (lot) =>
				`once dialecte lot answer ${nameOf(lot)} q1 "<answer>", then dialecte lot answer ${nameOf(lot)} q2 "<answer>" --by <who> (run from the main checkout) is recorded, ${startWords({ lot })}`,
			named: ['answer', 'start'],
		},
	],
	[
		'1.8 an open question, the test-writer running → the answer first, followed',
		{
			arrange: atWork((lot) => {
				writerRunning(lot)
				askQuestion(lot)
			}),
			where: (lot) => `${answerWords(lot)}in this test-writer station`,
			named: ['answer'],
		},
	],
	[
		'1.8 an open question on a landed lot → the answer first, then the reopen, followed',
		{
			arrange: landedWithQuestion,
			where: (lot) => `${answerWords(lot)}${startReopen(lot)}`,
			named: ['answer', 'start'],
		},
	],
	[
		'1.9 a landed lot, its test-writer station left open → once it has ended, then the reopen, followed',
		{
			arrange: landedWithWriterOpen,
			where: (lot) => `once the test-writer station has ended, ${startReopen(lot)}`,
			named: ['start'],
		},
	],
]

type NoRouteRow = { close: (lot: RebuiltLot) => void; signed: boolean }

function stopLot(lot: RebuiltLot): void {
	const stopped = runLot({
		cwd: lot.start.repository,
		argv: ['stop', nameOf(lot), '--reason', 'no longer wanted'],
		now: new Date(),
	})
	if (stopped.exitCode !== 0) throw new Error(stopped.output)
}

const NO_ROUTE_ROWS: [string, NoRouteRow][] = [
	// guard
	[
		'1.7 a ready lot with no landing.json → the person route alone, its signed accept counted',
		{ close: (lot) => void writeReadyMark({ lot }), signed: true },
	],
	// guard
	['1.7 a canceled lot → the person route alone', { close: stopLot, signed: false }],
]

const RUNNING_ONLY: Record<LotStatusStationKind, boolean> = {
	none: false,
	answer: false,
	running: true,
	station: false,
	check: false,
	snapshot: false,
	question: false,
	'handover-write': false,
	land: false,
	unknown: false,
}

/** Whether a test-writer start of step 1 is refused when the walk answers `kind`. */
function isRefusedAt(kind: LotStatusStationKind): boolean {
	const station = kind === 'running' ? 'implementer' : 'reviewer'
	const check = kind === 'check' ? ('tdd-green' as const) : null
	const next = { kind, station, check, step: 2, round: null, why: 'walk', unplaced: 0, noEnd: [] }
	return stationOrderRefusalOf({ next, steps: 2, station: 'test-writer', step: 1 }) !== undefined
}

const TIMED = { timeout: LOT_TDD_SCENARIO_TIMEOUT }

describe('the station route of a case written after the code', TIMED, () => {
	it('1.1 a working lot, no station → the start route before the accept; the recorded reason is the verdict alone', async () => {
		const lot = await afterCodeLot()

		const red = await tddIn({ cwd: lot.worktree, argv: ['red'] })

		expect({
			exitCode: red.exitCode,
			line: lineOf(red.output, LOT_NEGATIVE_CASE),
			reason: lastReceipt(lot)?.reason,
		}).toEqual({
			exitCode: 1,
			line: routedLine({ lot, where: startWords({ lot }) }),
			reason: VERDICT,
		})
	})

	it.each(ROUTE_ROWS)('%s', async (_title, { arrange, where, named }) => {
		const { lot, end } = await arrange()

		const line = await redLine(lot)
		end?.()
		const route = await follow(lot, line)

		expect({ line, ...route }).toEqual({
			line: routedLine({ lot, where: where(lot) }),
			...followed(...named),
		})
	})

	it.each(NO_ROUTE_ROWS)('%s', async (_title, { close, signed }) => {
		const lot = await afterCodeLot()
		close(lot)

		const line = await redLine(lot)

		expect(line).toBe(`refused  ${LOT_NEGATIVE_CASE}  ${VERDICT}  ${personNote(lot)}`)
		if (!signed) return
		const accepted = await lotCommand({
			cwd: lot.start.repository,
			argv: ['accept', LOT_NEGATIVE_CASE, REASON, '--by', LOT_PERSON, '--lot', nameOf(lot)],
		})
		const next = await redLine(lot)
		expect([accepted.exitCode, next.split(' ')[0]]).toEqual([0, 'accepted'])
	})

	// guard
	it('1.10 a test-writer start of a brief step, for every answer of the walk → refused only while a station runs', () => {
		const kinds = Object.keys(RUNNING_ONLY) as LotStatusStationKind[]
		const refused = Object.fromEntries(kinds.map((kind) => [kind, isRefusedAt(kind)]))

		expect(refused).toEqual(RUNNING_ONLY)
	})
})
