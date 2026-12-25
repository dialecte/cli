/**
 * The words a station end may carry: one table names, for each station, the words a new end gives. An end outside its
 * station's row, a judging end (test-reviewer, reviewer, independent-reviewer) with no word at exit 0, and a word that
 * rides a failing exit are refused with exit 2 and nothing written; the words that run a station again (`failed`,
 * `limit`) pass with any exit, and the words of the writer stations are written.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { RUN_TOKEN } from '../../test/lot-station-workspace.constants.ts'
import {
	createStationLot,
	eventsOf,
	station,
	writeStart,
} from '../../test/lot-station-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { STATION_VERDICTS, STATION_WORDS } from '../lib/events/station-event.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type EndForm = { words: string[] } | { fromFile: Record<string, unknown> }

/** The words of an end: given by argv, or by a `--from` file of the lot's workspace. */
function wordsOf(params: { lot: StationLot; form: EndForm }): string[] {
	const { lot, form } = params
	if ('words' in form) return ['end', ...form.words]
	const file = join(lot.workspace.workspace, 'end-words.json')
	writeFileSync(file, JSON.stringify({ phase: 'end', ...form.fromFile }))
	return ['--from', file]
}

type RefusedRow = { title: string; form: EndForm; namesIn: string[] }

const REFUSED: RefusedRow[] = [
	{
		title: 'E-W1: end reviewer with back, by flags',
		form: { words: ['reviewer', '--run', RUN_TOKEN, '--verdict', 'back'] },
		namesIn: ['approve|fix-then-repass'],
	},
	{
		title: 'E-W1: end reviewer with back, by --from',
		form: { fromFile: { station: 'reviewer', run: 'no-run', verdict: 'back' } },
		namesIn: ['approve|fix-then-repass'],
	},
	{
		title: 'E-W1: end independent-reviewer with back',
		form: { words: ['independent-reviewer', '--verdict', 'back'] },
		namesIn: ['approve|fix-then-repass'],
	},
	{
		title: 'E-W1: end test-reviewer with fix-then-repass',
		form: { words: ['test-reviewer', '--run', RUN_TOKEN, '--verdict', 'fix-then-repass'] },
		namesIn: ['approve|back'],
	},
	{
		title: 'E-W1: end adjudicator with fixed (a non-judging station, outside its row)',
		form: { words: ['adjudicator', '--run', RUN_TOKEN, '--verdict', 'fixed'] },
		namesIn: ['verdict fixed', 'adjudicator ends with answered'],
	},
	{
		title: 'E-W1: end fixer with approve (a non-judging station, outside its row)',
		form: { words: ['fixer', '--run', RUN_TOKEN, '--verdict', 'approve'] },
		namesIn: ['fixed|disagreed'],
	},
	{
		title: 'E-W2: end test-reviewer with no verdict at exit 0 (a verdict-less judging end)',
		form: { words: ['test-reviewer', '--run', RUN_TOKEN] },
		namesIn: ['approve|back'],
	},
	{
		title: 'E-W2: end test-reviewer with no verdict and --exit 0',
		form: { words: ['test-reviewer', '--run', RUN_TOKEN, '--exit', '0'] },
		namesIn: ['approve|back'],
	},
	{
		title: 'E-W3: end implementer with back and --exit 1 (a back verdict on a failed run)',
		form: { words: ['implementer', '--run', RUN_TOKEN, '--verdict', 'back', '--exit', '1'] },
		namesIn: ['a run that failed carries no verdict'],
	},
	{
		title: 'E-W3: end fixer with fixed and --exit 1',
		form: { words: ['fixer', '--run', RUN_TOKEN, '--verdict', 'fixed', '--exit', '1'] },
		namesIn: ['a run that failed carries no verdict'],
	},
	{
		title: 'E-W3: end of a station with no row (implement) with fixed and --exit 3',
		form: { words: ['implement', '--verdict', 'fixed', '--exit', '3'] },
		namesIn: ['a run that failed carries no verdict'],
	},
	{
		title:
			'E-W3: end reviewer with approve and --exit 1 (a judging end, an own word on a failed run)',
		form: { words: ['reviewer', '--run', RUN_TOKEN, '--verdict', 'approve', '--exit', '1'] },
		namesIn: ['a run that failed carries no verdict'],
	},
	{
		title: 'E-W1+E-W3: end reviewer with back and --exit 1 (two faults at once, both named)',
		form: { words: ['reviewer', '--run', RUN_TOKEN, '--verdict', 'back', '--exit', '1'] },
		namesIn: ['not a reviewer word', 'a run that failed carries no verdict'],
	},
]

describe(
	'lot station end: a new end outside the word table',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		for (const row of REFUSED)
			it(`${row.title} -> exit 2, the words named, nothing written`, () => {
				const lot = createStationLot()
				const count = eventsOf(lot).length

				const refused = station(lot, wordsOf({ lot, form: row.form }))

				expect({
					exitCode: refused.exitCode,
					names: row.namesIn.every((text) => refused.output.includes(text)),
					appended: eventsOf(lot).length - count,
				}).toEqual({ exitCode: 2, names: true, appended: 0 })
			})
	},
)

type WrittenRow = { title: string; words: string[]; verdict: string | undefined }

const WRITTEN: WrittenRow[] = [
	{
		title: 'E-W4 pin: end reviewer with failed and --exit 1',
		words: ['reviewer', '--run', RUN_TOKEN, '--verdict', 'failed', '--exit', '1'],
		verdict: 'failed',
	},
	{
		title: 'E-W4 pin: end test-reviewer with limit and --exit 2',
		words: ['test-reviewer', '--run', RUN_TOKEN, '--verdict', 'limit', '--exit', '2'],
		verdict: 'limit',
	},
	{
		title: 'E-W4 pin: end implementer with failed and --exit 1',
		words: ['implementer', '--run', RUN_TOKEN, '--verdict', 'failed', '--exit', '1'],
		verdict: 'failed',
	},
	{
		title: 'E-5 pin: end reviewer with no verdict and --exit 1',
		words: ['reviewer', '--run', RUN_TOKEN, '--exit', '1'],
		verdict: undefined,
	},
	{
		title: 'E-W5 pin: end test-writer with fixed',
		words: ['test-writer', '--run', RUN_TOKEN, '--verdict', 'fixed'],
		verdict: 'fixed',
	},
	{
		title: 'E-W5 pin: end test-writer with answered',
		words: ['test-writer', '--run', RUN_TOKEN, '--verdict', 'answered'],
		verdict: 'answered',
	},
	{
		title: 'E-W5 pin: end test-writer with approve',
		words: ['test-writer', '--run', RUN_TOKEN, '--verdict', 'approve'],
		verdict: 'approve',
	},
	{
		title: 'E-W5 pin: end implementer with fixed',
		words: ['implementer', '--run', RUN_TOKEN, '--verdict', 'fixed'],
		verdict: 'fixed',
	},
	{
		title: 'E-W5 pin: end implementer with answered',
		words: ['implementer', '--run', RUN_TOKEN, '--verdict', 'answered'],
		verdict: 'answered',
	},
	{
		title: 'E-W5 pin: end implementer with approve',
		words: ['implementer', '--run', RUN_TOKEN, '--verdict', 'approve'],
		verdict: 'approve',
	},
	{
		title: 'E-W5 pin: end implementer-strong with back',
		words: ['implementer-strong', '--run', RUN_TOKEN, '--verdict', 'back'],
		verdict: 'back',
	},
	{
		title: 'E-W5 pin: end implementer with no verdict',
		words: ['implementer', '--run', RUN_TOKEN],
		verdict: undefined,
	},
]

describe(
	'lot station end: a new end inside the word table',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		for (const row of WRITTEN)
			it(`${row.title} -> exit 0, one end written`, () => {
				const lot = createStationLot()
				const [name] = row.words
				writeStart({
					lot,
					station: name,
					key: name.includes('reviewer') && name !== 'test-reviewer' ? { round: 1 } : { step: 1 },
				})
				const count = eventsOf(lot).length

				const ended = station(lot, ['end', ...row.words])

				expect({
					exitCode: ended.exitCode,
					appended: eventsOf(lot)
						.slice(count)
						.map((event) => ({
							kind: event.kind,
							verdict: (event as unknown as { verdict?: string }).verdict,
						})),
				}).toEqual({ exitCode: 0, appended: [{ kind: 'station.end', verdict: row.verdict }] })
			})
	},
)

type OwnWordRow = {
	title: string
	station: string
	verdict: string | undefined
	own: boolean
	judging: boolean
}

const OWN_WORDS: OwnWordRow[] = [
	{ title: 'reviewer approve', station: 'reviewer', verdict: 'approve', own: true, judging: true },
	{ title: 'reviewer back', station: 'reviewer', verdict: 'back', own: false, judging: true },
	{ title: 'reviewer no word', station: 'reviewer', verdict: undefined, own: false, judging: true },
	{
		title: 'test-reviewer back',
		station: 'test-reviewer',
		verdict: 'back',
		own: true,
		judging: true,
	},
	{
		title: 'independent-reviewer fix-then-repass',
		station: 'independent-reviewer',
		verdict: 'fix-then-repass',
		own: true,
		judging: true,
	},
	{ title: 'fixer disagreed', station: 'fixer', verdict: 'disagreed', own: true, judging: false },
	{ title: 'fixer no word', station: 'fixer', verdict: undefined, own: true, judging: false },
	{
		title: 'a station with no row',
		station: 'implement',
		verdict: 'fixed',
		own: true,
		judging: false,
	},
]

describe('the station word table readers', () => {
	for (const row of OWN_WORDS)
		it(`${row.title} -> own word ${row.own}, judging ${row.judging}`, async () => {
			const { isJudging, isOwnWord } = await import('../lib/events/station-words.ts')

			expect({
				own: isOwnWord({ station: row.station, verdict: row.verdict }),
				judging: isJudging({ station: row.station }),
			}).toEqual({ own: row.own, judging: row.judging })
		})

	it('the vocabulary of verdicts holds exactly the words of the rows, again words included', () => {
		const used = new Set(Object.values(STATION_WORDS).flatMap((row) => row.words))

		expect([...used].sort()).toEqual([...STATION_VERDICTS].sort())
	})
})
