/**
 * `lot revised` with no test-writer station running names only the start or the route the lot's state takes; each
 * printed route is followed from the line to a red flagged `red on base` and a green, or to a fresh lot.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import {
	LOT_BUGGY,
	LOT_DONE,
	LOT_EDITED_NEGATIVE_CALL,
	LOT_FILE_TEST,
	LOT_NEGATIVE_CALL,
	LOT_NEGATIVE_CASE,
	LOT_PERSON,
	LOT_PRODUCTION,
	LOT_SUM_CALL,
} from '../../test/accept-standing-lot.constants.ts'
import { addTestOf, afterCodeLot, lineOf } from '../../test/accept-standing-lot.ts'
import { writeBriefFile } from '../../test/brief-workspace.ts'
import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import { FIXTURE_TEMPLATE_PATH } from '../../test/change-request-template.constants.ts'
import { writeLotsFile } from '../../test/handover-store-scenario.ts'
import { recordingHost } from '../../test/land-lot.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { cliTemplate } from '../../test/lot-describe.ts'
import { writeLotHandover } from '../../test/lot-handover-workspace.ts'
import { writeQuestion } from '../../test/reopen-station.ts'
import { git, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { raiseQuestion } from '../lib/store/questions.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { RED_ON_BASE_FLAG } from '../lib/tdd/tdd.constants.ts'
import { LOT_FILE } from '../lib/worktree/worktree.constants.ts'
import { runLotLand } from './lot-land.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RebuiltLot } from '../../test/carry-tdd-workspace.types.ts'
import type { TddReceipt } from '../lib/tdd/tdd.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const REASON = 'the sum of a negative'

type LotAt = Pick<RebuiltLot, 'start' | 'lotFolder' | 'worktree'>
type Given = { lot: RebuiltLot; end?: () => void }

function nameOf(lot: LotAt): string {
	return basename(lot.lotFolder)
}

const REOPEN =
	'lot revised: {lot} is ready; tests are revised by the test station, whose start reopens it: lot station {lot} start test-writer --step <n> --reopen "<why>", then lot revised'
const REOPEN_AFTER =
	'lot revised: {lot} is ready; tests are revised by the test station, whose start reopens it: once the {station} station has ended, lot station {lot} start test-writer --step <n> --reopen "<why>", then lot revised'
const ANSWER =
	'lot revised: {lot} holds an open question: once {answers} (run from the main checkout) is recorded, {start}lot revised'
const FRESH_FROM =
	'lot revised: {lot} is ready and holds no landed change request, so no station reopens it: lot stop {lot} --reason "<why>", then lot start <brief.json> --from {lot} with another branch in the brief'
const FRESH =
	'lot revised: {lot} is ready and holds no landed change request, so no station reopens it: lot stop {lot} --reason "<why>", then lot start <brief.json> with another branch in the brief'
const CLOSED =
	'lot revised: {lot} is {state}: no station starts on it, so its tests are not revised'

function filled(params: { template: string; lot: LotAt; values?: Record<string, string> }): string {
	const { template, lot, values } = params
	return fillMessage({ template, values: { lot: nameOf(lot), ...values } })
}

function answerOf(lot: LotAt, question: string): string {
	return `dialecte lot answer ${nameOf(lot)} ${question} "<answer>"`
}

function stationVerb(lot: LotAt, words: string[]): ReturnType<typeof runLot> {
	const argv = ['station', nameOf(lot), ...words]
	return runLot({ cwd: lot.worktree, argv, now: new Date(), host: recordingHost().host })
}

function startWriter(lot: LotAt): () => void {
	const started = stationVerb(lot, ['start', 'test-writer', '--step', '1'])
	const run = /--run (\S+)/.exec(started.output)?.[1]
	if (started.exitCode !== 0 || run === undefined) throw new Error(started.output)
	return () => {
		const ended = stationVerb(lot, ['end', 'test-writer', '--run', run])
		if (ended.exitCode !== 0) throw new Error(ended.output)
	}
}

function askQuestion(lot: LotAt, audience: 'caller' | 'person' = 'caller'): void {
	const asked = { station: 'test-writer', text: 'One line?', by: 'caller', now: new Date() }
	raiseQuestion({ lotFolder: lot.lotFolder, audience, ...asked })
}

function mainVerb(lot: LotAt, argv: string[]): ReturnType<typeof runLot> {
	return runLot({ cwd: lot.start.repository, argv, now: new Date() })
}

/** A landed lot whose negative case is new since its base; `before` works in its worktree before the commit. */
async function landedLot(before?: (lot: RebuiltLot) => unknown): Promise<RebuiltLot> {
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
	const origin = join(temporaryFolder('dialecte-ready-origin-'), 'origin.git')
	git({ root, args: ['init', '-q', '--bare', '-b', 'main', origin] })
	git({ root, args: ['remote', 'add', 'origin', origin] })
	git({ root, args: ['push', '-q', '-u', 'origin', 'main'] })
	await before?.(lot)
	git({ root: worktree, args: ['add', '-A'] })
	git({ root: worktree, args: ['commit', '-qm', 'fix(add): negatives', '--no-verify'] })
	const landed = runLotLand({ cwd: root, argv: [nameOf(lot)], host: recordingHost().host })
	if (landed.exitCode !== 0) throw new Error(landed.output)
	return lot
}

function revise(lot: LotAt, testCase: string = LOT_NEGATIVE_CASE) {
	return lotCommand({ cwd: lot.worktree, argv: ['revised', testCase, REASON] })
}

/** What a `lot revised` may write: the lot file and the store's revisions. */
function writtenOf(lot: LotAt): (string | null)[] {
	return [join(lot.worktree, LOT_FILE), join(lot.lotFolder, 'revisions.jsonl')].map((file) =>
		existsSync(file) ? readFileSync(file, 'utf8') : null,
	)
}

async function refusedRevised(lot: LotAt) {
	const before = writtenOf(lot)
	const result = await revise(lot)
	return {
		exitCode: result.exitCode,
		line: result.output.trim(),
		wrote: JSON.stringify(writtenOf(lot)) !== JSON.stringify(before),
	}
}

function lastReceipt(lot: LotAt): TddReceipt | undefined {
	const ledger = readLedger(lot.worktree)
	const entries = 'failure' in ledger ? [] : ledger.entries
	return entries
		.filter(
			(entry): entry is TddReceipt =>
				entry.kind !== 'freeze' && `${entry.file}::${entry.name}` === LOT_NEGATIVE_CASE,
		)
		.at(-1)
}

/** Runs what the refusal line names: its answers, its start, then `lot revised`, `tdd red` and `tdd green`. */
async function follow(lot: LotAt, line: string) {
	const exits: Record<string, number> = {}
	for (const [, name = '', question = '', byWho] of line.matchAll(
		/dialecte lot answer (\S+) (q\d+) "<answer>"( --by <who>)?/g,
	)) {
		const by = byWho ? ['--by', LOT_PERSON] : []
		const answered = mainVerb(lot, ['answer', name, question, 'keep', ...by])
		exits.answer = Math.max(exits.answer ?? 0, answered.exitCode)
	}
	const start = /lot station \S+ start test-writer --step <n>( --reopen "<why>")?/.exec(line)
	if (start) {
		const reopen = start[1] ? ['--reopen', 'the case needs its red'] : []
		exits.start = stationVerb(lot, ['start', 'test-writer', '--step', '1', ...reopen]).exitCode
	}
	exits.revised = (await revise(lot)).exitCode
	exits.red = (await tddIn({ cwd: lot.worktree, argv: ['red'] })).exitCode
	const receipt = lastReceipt(lot)
	exits.green = (await tddIn({ cwd: lot.worktree, argv: ['green'] })).exitCode
	const accepted = existsSync(join(lot.lotFolder, 'accepts.jsonl'))
	return { exits, red: [receipt?.kind, receipt?.flags?.includes(RED_ON_BASE_FLAG)], accepted }
}

function followed(...named: string[]) {
	const exits = Object.fromEntries([...named, 'revised', 'red', 'green'].map((step) => [step, 0]))
	return { exits, red: ['red', true], accepted: false }
}

function givenLot(make: () => Promise<RebuiltLot>, given?: (lot: RebuiltLot) => unknown) {
	return async (): Promise<Given> => {
		const lot = await make()
		given?.(lot)
		return { lot }
	}
}

const ROUTE_ROWS = [
	{
		title: '2.1 a landed lot → the reopen text, followed',
		arrange: givenLot(landedLot),
		text: (lot: LotAt) => filled({ template: REOPEN, lot }),
		named: ['start'],
	},
	{
		title: '2.5 two open questions, one a person’s → both answers, then the start, followed',
		arrange: givenLot(afterCodeLot, (lot) => [askQuestion(lot), askQuestion(lot, 'person')]),
		text: (lot: LotAt) =>
			filled({
				template: ANSWER,
				lot,
				values: {
					answers: `${answerOf(lot, 'q1')}, then ${answerOf(lot, 'q2')} --by <who>`,
					start: `lot station ${nameOf(lot)} start test-writer --step <n>, then `,
				},
			}),
		named: ['answer', 'start'],
	},
	{
		title: '2.5 an open question, the test-writer running → the answer, no start, followed',
		arrange: givenLot(afterCodeLot, (lot) => [startWriter(lot), askQuestion(lot)]),
		text: (lot: LotAt) =>
			filled({ template: ANSWER, lot, values: { answers: answerOf(lot, 'q1'), start: '' } }),
		named: ['answer'],
	},
	{
		title: '2.5 an open question on a landed lot → the answer, then the reopen, followed',
		arrange: givenLot(landedLot, (lot) => writeQuestion({ lot })),
		text: (lot: LotAt) =>
			filled({
				template: ANSWER,
				lot,
				values: {
					answers: answerOf(lot, 'q1'),
					start: `lot station ${nameOf(lot)} start test-writer --step <n> --reopen "<why>", then `,
				},
			}),
		named: ['answer', 'start'],
	},
	{
		title: '2.7 a landed lot, a test-writer station left open → once ended, the reopen, followed',
		arrange: async () => {
			let end: (() => void) | undefined
			const lot = await landedLot((working) => {
				end = startWriter(working)
			})
			return { lot, end }
		},
		text: (lot: LotAt) =>
			filled({ template: REOPEN_AFTER, lot, values: { station: 'test-writer' } }),
		named: ['start'],
	},
]

/** A lot made ready by a real `handover write`, after a `tdd red` of its worktree when `ledger`. */
async function handedOverLot(params: { ledger: boolean }): Promise<RebuiltLot> {
	const lot = await afterCodeLot()
	if (params.ledger) await tddIn({ cwd: lot.worktree, argv: ['red'] })
	const lotsPath = writeLotsFile({ root: lot.worktree, name: 'ready' })
	writeLotHandover({ ...lot, lotName: nameOf(lot), lotsPath })
	return lot
}

const FRESH_ROWS = [
	{ ledger: true, template: FRESH_FROM },
	{ ledger: false, template: FRESH },
]

/** Runs the stop and the start the line names, the brief moved to another branch. */
function followFresh(lot: LotAt, line: string) {
	const stopped = /lot stop (\S+) --reason "<why>"/.exec(line)?.[1]
	const start = /lot start <brief\.json>( --from (\S+))? with another branch/.exec(line)
	if (stopped === undefined || start === null) return { stop: 'not named', start: 'not named' }
	const stop = mainVerb(lot, ['stop', stopped, '--reason', 'its tests are revised'])
	const { workspace, cwd } = lot.start
	const brief = JSON.parse(readFileSync(workspace.briefPath, 'utf8')) as Record<string, unknown>
	writeBriefFile({ workspace, brief: { ...brief, branch: 'feat/dataflow-fresh' } })
	const argv = ['start', workspace.briefPath, ...(start[2] ? ['--from', start[2]] : [])]
	const started = runLot({ cwd, argv, now: new Date() })
	return { stop: stop.exitCode, start: started.exitCode === 0 ? 0 : started.output }
}

async function canceledLot(before?: (lot: RebuiltLot) => void): Promise<RebuiltLot> {
	const lot = await afterCodeLot()
	before?.(lot)
	const stopped = mainVerb(lot, ['stop', nameOf(lot), '--reason', 'no longer wanted'])
	if (stopped.exitCode !== 0) throw new Error(stopped.output)
	return lot
}

async function mergedLot(): Promise<RebuiltLot> {
	const lot = await landedLot()
	git({ root: lot.worktree, args: ['push', '-q', 'origin', 'HEAD:main'] })
	git({ root: lot.worktree, args: ['fetch', '-q', 'origin'] })
	return lot
}

const CLOSED_ROWS = [
	{ title: '2.3 a landed lot git reads as merged → closed', arrange: mergedLot, state: 'merged' },
	{ title: '2.3 a canceled lot → closed', arrange: () => canceledLot(), state: 'canceled' },
	{
		title: '2.6 a canceled lot with an open question → closed, no answer named',
		arrange: () => canceledLot((lot) => askQuestion(lot)),
		state: 'canceled',
	},
]

const HELP_NOTE =
	"revised - only in the lot's worktree while a test-writer station of the lot runs (lot station <lot> start test-writer --step <n>): else refused naming the running station or on a waiting, ready or closed lot the route its state takes, nothing written; the revision is appended to the lot store's revisions.jsonl, and an entry without its store line or its station run is shown and never counted"

const TIMED = { timeout: LOT_TDD_SCENARIO_TIMEOUT }

describe('lot revised with no test-writer station running', TIMED, () => {
	it.each(ROUTE_ROWS)('$title', async ({ arrange, text, named }) => {
		const { lot, end } = await arrange()

		const refused = await refusedRevised(lot)
		end?.()
		const route = await follow(lot, refused.line)

		expect({ ...refused, ...route }).toEqual({
			exitCode: 2,
			line: text(lot),
			wrote: false,
			...followed(...named),
		})
	})

	it.each(FRESH_ROWS)(
		'2.2 ready, no landing, tdd ledger $ledger → stop, then a fresh lot',
		async ({ ledger, template }) => {
			const lot = await handedOverLot({ ledger })

			const refused = await refusedRevised(lot)
			const route = followFresh(lot, refused.line)

			expect({ ...refused, ...route }).toEqual({
				exitCode: 2,
				line: filled({ template, lot }),
				wrote: false,
				stop: 0,
				start: 0,
			})
		},
	)

	it.each(CLOSED_ROWS)('$title', async ({ arrange, state }) => {
		const lot = await arrange()

		const refused = await refusedRevised(lot)

		expect(refused).toEqual({
			exitCode: 2,
			line: filled({ template: CLOSED, lot, values: { state } }),
			wrote: false,
		})
	})

	// guard
	it('2.4 a landed lot, a proven case’s call edited → tdd red refuses it, revised in a reopened station it passes', async () => {
		const lot = await landedLot(async ({ worktree }) => {
			writeFiles({ root: worktree, files: { [LOT_PRODUCTION]: LOT_BUGGY } })
			await tddIn({ cwd: worktree, argv: ['red'] })
			writeFiles({ root: worktree, files: { [LOT_PRODUCTION]: LOT_DONE } })
			await tddIn({ cwd: worktree, argv: ['green'] })
		})
		const files = { [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL, LOT_EDITED_NEGATIVE_CALL]) }
		writeFiles({ root: lot.worktree, files })

		const first = await tddIn({ cwd: lot.worktree, argv: ['red'] })
		const started = stationVerb(lot, 'start test-writer --step 1 --reopen call-changed'.split(' '))
		const revised = await revise(lot)
		const second = await tddIn({ cwd: lot.worktree, argv: ['red'] })

		expect({
			first: [
				first.exitCode,
				lineOf(first.output, LOT_NEGATIVE_CASE).includes('its test changed since its receipt'),
			],
			exits: [started.exitCode, revised.exitCode, second.exitCode],
			second: lineOf(second.output, LOT_NEGATIVE_CASE).split(' ')[0],
		}).toEqual({ first: [1, true], exits: [0, 0, 0], second: 'revised' })
	})

	it('D4 the lot help → the revised note names the route a waiting, ready or closed lot takes', () => {
		const argv = [join(import.meta.dirname, '..', 'cli.ts'), 'lot', '--help']

		const help = spawnSync(process.execPath, argv, {
			encoding: 'utf8',
			cwd: temporaryFolder('dialecte-help-'),
		})

		expect(help.stdout.replace(/\s+/g, ' ')).toContain(HELP_NOTE)
	})
})
