/**
 * `lot station <id> end <station> --run <run> --handoff <file.json>` (REC-0 H1-H10, M1): the record a station's end
 * leaves in the lot's repository, written before its event, never twice; refused with the end when it cannot be.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { FROZEN_EDIT_REWRITE } from '../../test/frozen-edit-lot.constants.ts'
import { createFrozenEditLot, overwriteFile, startStep } from '../../test/frozen-edit-lot.ts'
import { STATION } from '../../test/lot-station-workspace.constants.ts'
import {
	createStationLot,
	eventsOf,
	station,
	stationOfGoneWorktree,
} from '../../test/lot-station-workspace.ts'
import { git } from '../../test/scratch-repository.ts'
import { recordAnchorEndOf } from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readStream } from '../factory/records/read-stream.ts'
import { LOT_DEFINITION } from '../lib/command-map/definitions/lot.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOTE = {
	summary: 'the check is written',
	left: [{ text: 'the doc page is left' }, { text: 'one more case', at: 'src/a.ts:3' }],
}

/** A file of the workspace holding `content`, written as JSON unless it is a text already; its path. */
function handoffFile(params: { lot: StationLot; content: unknown; name?: string }): string {
	const file = join(params.lot.workspace.workspace, params.name ?? 'handoff.json')
	const { content } = params
	writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content))
	return file
}

/** Starts `name` and answers its run. */
function runOfStart(params: { lot: StationLot; name?: string }): string {
	const started = station(params.lot, ['start', params.name ?? STATION, '--json'])
	return (JSON.parse(started.output) as { run: string }).run
}

function endWords(params: {
	run: string
	file?: string
	name?: string
	more?: string[]
}): string[] {
	const { run, file, name = STATION, more = [] } = params
	const handoff = file === undefined ? [] : ['--handoff', file]
	return ['end', name, '--run', run, ...handoff, ...more]
}

/** The stream's records as their files hold them; the fault of a stream that cannot be read. */
function recordsOf(params: { lot: StationLot; stream?: string }): unknown[] {
	const read = readStream({
		root: params.lot.workspace.repository,
		stream: params.stream ?? `lots/${params.lot.name}`,
		visibility: 'shared',
	})
	return read.ok ? read.records.map(({ value }) => value) : [...read.faults]
}

function atelierRefsOf(lot: StationLot): string {
	return git({ root: lot.workspace.repository, args: ['for-each-ref', 'refs/atelier'] })
}

function endCountOf(lot: StationLot): number {
	return eventsOf(lot).filter((event) => event.kind === 'station.end').length
}

function jsonOfAnswer(result: CommandResult): { recorded?: string; handoff?: string } {
	try {
		return JSON.parse(result.output) as { recorded?: string; handoff?: string }
	} catch {
		return {}
	}
}

/** The exit, whether the output holds every part, and what is left: events of an end and refs. */
function refusalOf(params: { lot: StationLot; result: CommandResult; parts: string[] }) {
	const { lot, result, parts } = params
	return {
		exitCode: result.exitCode,
		missing: parts.filter((part) => !result.output.includes(part)),
		ends: endCountOf(lot),
		refs: atelierRefsOf(lot),
	}
}

function recordOf(params: { lot: StationLot; run: string; id?: string; subject?: string }) {
	return expect.objectContaining({
		kind: 'handoff',
		kindVersion: 1,
		visibility: 'shared',
		subject: { kind: 'lot', id: params.subject ?? params.lot.name },
		author: {
			actor: `role:${STATION}`,
			onBehalfOf: 'role:lot-session',
			via: { runner: 'host' },
		},
		supersedes: [],
		body: { fromStation: STATION, run: params.run, ...NOTE },
	})
}

describe('lot station end with a hand-off', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('H1: from the worktree → the end and one handoff record of D9, answered recorded', () => {
		const lot = createStationLot()
		const run = runOfStart({ lot })
		const file = handoffFile({ lot, content: NOTE })
		const answered = station(lot, endWords({ run, file, more: ['--json'] }))

		expect({
			exitCode: answered.exitCode,
			handoff: jsonOfAnswer(answered).handoff,
			ends: endCountOf(lot),
			records: recordsOf({ lot }),
		}).toEqual({
			exitCode: 0,
			handoff: 'recorded',
			ends: 1,
			records: [recordOf({ lot, run })],
		})
	})

	it('H1: from the main checkout, as text → the record and the line hand-off: recorded', () => {
		const lot = createStationLot()
		const run = runOfStart({ lot })
		const file = handoffFile({ lot, content: NOTE })
		const answered = stationOfGoneWorktree({ lot, words: endWords({ run, file }) })

		expect({
			exitCode: answered.exitCode,
			lines: answered.output.split('\n').filter((line) => line.startsWith('hand-off')),
			records: recordsOf({ lot }),
		}).toEqual({
			exitCode: 0,
			lines: ['hand-off: recorded'],
			records: [recordOf({ lot, run })],
		})
	})

	it('H2: an end without the option makes no ref; the next end with it makes one record', () => {
		const lot = createStationLot()
		const first = runOfStart({ lot })
		const plain = station(lot, endWords({ run: first, more: ['--json'] }))
		const refsAfterPlain = atelierRefsOf(lot)
		const second = runOfStart({ lot })
		station(lot, endWords({ run: second, file: handoffFile({ lot, content: NOTE }) }))

		expect({
			plain: jsonOfAnswer(plain).handoff ?? 'absent',
			refsAfterPlain,
			records: recordsOf({ lot }),
		}).toEqual({ plain: 'absent', refsAfterPlain: '', records: [recordOf({ lot, run: second })] })
	})

	it.each<{ name: string; content: unknown; part: string }>([
		{ name: 'not JSON', content: '{ summary', part: ' is not JSON' },
		{ name: 'no summary', content: { left: [] }, part: '--handoff: summary: missing' },
		{
			name: 'an unknown key',
			content: { ...NOTE, extra: 1 },
			part: '--handoff: extra: unknown key',
		},
	])('H3: $name → exit 2, no event, no record', ({ content, part }) => {
		const lot = createStationLot()
		const run = runOfStart({ lot })
		const file = handoffFile({ lot, content })
		const result = station(lot, endWords({ run, file }))

		expect(refusalOf({ lot, result, parts: [part] })).toEqual({
			exitCode: 2,
			missing: [],
			ends: 0,
			refs: '',
		})
	})

	it("H3: 'no such file' → exit 2, no event, no record", () => {
		const lot = createStationLot()
		const run = runOfStart({ lot })
		const file = join(lot.workspace.workspace, 'absent.json')
		const result = station(lot, endWords({ run, file }))

		expect(refusalOf({ lot, result, parts: ['--handoff: cannot read '] })).toEqual({
			exitCode: 2,
			missing: [],
			ends: 0,
			refs: '',
		})
	})

	it('H3: the option on a start → exit 2, no start, no record', () => {
		const lot = createStationLot()
		const file = handoffFile({ lot, content: NOTE })
		const result = station(lot, ['start', STATION, '--handoff', file])

		expect({
			...refusalOf({ lot, result, parts: ['--handoff: only an end takes it'] }),
			events: eventsOf(lot).length,
		}).toEqual({ exitCode: 2, missing: [], ends: 0, refs: '', events: 0 })
	})

	it('H3: beside --from → exit 2, the words of --from', () => {
		const lot = createStationLot()
		const run = runOfStart({ lot })
		const from = handoffFile({
			lot,
			name: 'end.json',
			content: { phase: 'end', station: STATION, run },
		})
		const file = handoffFile({ lot, content: NOTE })
		const result = stationOfGoneWorktree({
			lot,
			words: ['--from', from, '--handoff', file, '--json'],
		})

		expect(
			refusalOf({ lot, result, parts: ['--from <file.json> takes no other word or option'] }),
		).toEqual({ exitCode: 2, missing: [], ends: 0, refs: '' })
	})

	it('H3: a simulated lot → exit 2, no event, no record', () => {
		const lot = createStationLot({ simulated: true })
		const run = runOfStart({ lot })
		const result = station(lot, endWords({ run, file: handoffFile({ lot, content: NOTE }) }))

		expect(
			refusalOf({ lot, result, parts: ['--handoff: a simulated lot records no hand-off'] }),
		).toEqual({ exitCode: 2, missing: [], ends: 0, refs: '' })
	})

	it.each<{ name: string; content: unknown; parts: string[] }>([
		{
			name: 'a summary holding a path',
			content: { summary: 'see src/a.ts for it', left: [] },
			parts: ['--handoff: summary: public text: path or a link', 'left[].at'],
		},
		{
			name: 'a left text holding a forbidden word',
			content: { summary: 'done', left: [{ text: 'ask zorblax' }] },
			parts: ['--handoff: left[0].text: public text: '],
		},
		{
			name: 'a left text holding the plan entry id of the lot',
			content: { summary: 'done', left: [{ text: 'then SUB9 next' }] },
			parts: ['--handoff: left[0].text: public text: plan entry id'],
		},
		{
			name: 'an at holding a forbidden word',
			content: { summary: 'done', left: [{ text: 'one case', at: 'src/zorblax.ts' }] },
			parts: ['--handoff: left[0].at: public text: '],
		},
		{
			name: 'an at holding the plan entry id of the lot',
			content: { summary: 'done', left: [{ text: 'one case', at: 'src/sub9.ts' }] },
			parts: ['--handoff: left[0].at: public text: plan entry id'],
		},
	])('H4: $name → exit 2 naming the field, no event, no record', ({ content, parts }) => {
		const lot = createStationLot()
		git({
			root: lot.workspace.repository,
			args: ['config', 'dialecte.forbiddenWords', 'zorblax'],
		})
		writeFileSync(
			join(lot.lotFolder, 'plan-entry.json'),
			JSON.stringify({ schema: 1, plan: join(lot.workspace.workspace, 'no-plan.md'), id: 'SUB9' }),
		)
		const run = runOfStart({ lot })
		const result = station(lot, endWords({ run, file: handoffFile({ lot, content }) }))

		expect(refusalOf({ lot, result, parts })).toEqual({
			exitCode: 2,
			missing: [],
			ends: 0,
			refs: '',
		})
	})

	it.each<{ name: string; stationName: string; parts: string[] }>([
		{
			name: 'a forbidden word',
			stationName: 'zorblax',
			parts: ['--handoff: station zorblax: public text: '],
		},
		{
			name: 'the plan entry id of the lot',
			stationName: 'sub9',
			parts: ['--handoff: station sub9: public text: plan entry id'],
		},
	])('H4: a station named by $name → exit 2, no event, no record', ({ stationName, parts }) => {
		const lot = createStationLot()
		git({
			root: lot.workspace.repository,
			args: ['config', 'dialecte.forbiddenWords', 'zorblax'],
		})
		writeFileSync(
			join(lot.lotFolder, 'plan-entry.json'),
			JSON.stringify({ schema: 1, plan: join(lot.workspace.workspace, 'no-plan.md'), id: 'SUB9' }),
		)
		const run = runOfStart({ lot, name: stationName })
		const file = handoffFile({ lot, content: NOTE })
		const result = station(lot, endWords({ run, file, name: stationName }))

		expect(refusalOf({ lot, result, parts })).toEqual({
			exitCode: 2,
			missing: [],
			ends: 0,
			refs: '',
		})
	})

	it('H5: the append fails → exit 1, no end; the same command after the lock is gone records both', () => {
		const lot = createStationLot()
		const run = runOfStart({ lot })
		const words = endWords({ run, file: handoffFile({ lot, content: NOTE }) })
		const folder = join(lot.workspace.repository, '.git', 'refs', 'atelier', 'lots')
		mkdirSync(folder, { recursive: true })
		writeFileSync(join(folder, `${lot.name}.lock`), '')
		const locked = station(lot, words)
		const held = refusalOf({
			lot,
			result: locked,
			parts: ['the hand-off could not be recorded'],
		})
		rmSync(join(folder, `${lot.name}.lock`))
		const again = station(lot, words)

		expect({
			held,
			exitCode: again.exitCode,
			ends: endCountOf(lot),
			records: recordsOf({ lot }),
		}).toEqual({
			held: { exitCode: 1, missing: [], ends: 0, refs: '' },
			exitCode: 0,
			ends: 1,
			records: [recordOf({ lot, run })],
		})
	})

	it('H6: the same end again → hand-off already, one record; with another note → replaced', () => {
		const lot = createStationLot()
		const run = runOfStart({ lot })
		const file = handoffFile({ lot, content: NOTE })
		const words = endWords({ run, file, more: ['--json'] })
		station(lot, words)
		const same = jsonOfAnswer(station(lot, words))
		const afterSame = recordsOf({ lot }) as { id: string }[]
		handoffFile({ lot, content: { summary: 'now all is done', left: [] } })
		const changed = jsonOfAnswer(station(lot, words))
		const afterChanged = recordsOf({ lot }) as { supersedes: string[]; body: unknown }[]

		expect({
			same: [same.recorded, same.handoff, afterSame.length],
			changed: [changed.recorded, changed.handoff, afterChanged.length],
			second: [afterChanged[1]?.supersedes, afterChanged[1]?.body],
			ends: endCountOf(lot),
		}).toEqual({
			same: ['already', 'already', 1],
			changed: ['already', 'replaced', 2],
			second: [
				[afterSame[0]?.id],
				{ fromStation: STATION, run, summary: 'now all is done', left: [] },
			],
			ends: 1,
		})
	})

	it('H7: a run ended without a note, then the same end with one → already, hand-off recorded', () => {
		const lot = createStationLot()
		const run = runOfStart({ lot })
		station(lot, endWords({ run }))
		const file = handoffFile({ lot, content: NOTE })
		const late = jsonOfAnswer(station(lot, endWords({ run, file, more: ['--json'] })))

		expect({
			late: [late.recorded, late.handoff],
			records: recordsOf({ lot }),
		}).toEqual({ late: ['already', 'recorded'], records: [recordOf({ lot, run })] })
	})

	it('H8: an end the frozen-test check refuses → that refusal, no event, no record', () => {
		const lot = createFrozenEditLot()
		recordAnchorEndOf({ lot, verdict: 'approve' })
		const run = startStep({ lot, name: 'implementer' })
		const ends = endCountOf(lot)
		overwriteFile({ lot, file: 'src/a.test.ts', text: FROZEN_EDIT_REWRITE })
		const file = handoffFile({ lot, content: NOTE })
		const result = station(lot, endWords({ run, file, name: 'implementer' }))

		expect({
			...refusalOf({ lot, result, parts: ['cannot end: test code'] }),
			before: ends,
		}).toEqual({ exitCode: 2, missing: [], ends, refs: '', before: ends })
	})

	it('H8: an end over the event line limit → refused before the record, no event, no record', () => {
		const lot = createStationLot()
		const run = runOfStart({ lot })
		const file = handoffFile({ lot, content: NOTE })
		const result = station(lot, endWords({ run, file, more: ['--agent', 'a'.repeat(5000)] }))

		expect(refusalOf({ lot, result, parts: ['lot station: refused: '] })).toEqual({
			exitCode: 2,
			missing: [],
			ends: 0,
			refs: '',
		})
	})

	it('H9: a lot id holding capitals → the stream and the subject id in lower case', () => {
		const lot = createStationLot({ name: '0171-Repo-Subscribe' })
		const run = runOfStart({ lot })
		const file = handoffFile({ lot, content: NOTE })
		const answered = station(lot, endWords({ run, file }))

		expect({
			exitCode: answered.exitCode,
			records: recordsOf({ lot, stream: 'lots/0171-repo-subscribe' }),
		}).toEqual({
			exitCode: 0,
			records: [recordOf({ lot, run, subject: '0171-repo-subscribe' })],
		})
	})

	it('H10: a lot id holding # → --handoff refused; the end without it is recorded', () => {
		const lot = createStationLot({ name: '0171-repo#subscribe' })
		const run = runOfStart({ lot })
		const file = handoffFile({ lot, content: NOTE })
		const refused = refusalOf({
			lot,
			result: station(lot, endWords({ run, file })),
			parts: ["--handoff: this lot's id cannot name a record stream"],
		})
		const plain = station(lot, endWords({ run }))

		expect({ refused, plain: plain.exitCode, ends: endCountOf(lot) }).toEqual({
			refused: { exitCode: 2, missing: [], ends: 0, refs: '' },
			plain: 0,
			ends: 1,
		})
	})

	it('M1: the lot command states the option, the two keys of its file and at for paths', () => {
		const text = JSON.stringify(LOT_DEFINITION)

		expect(
			['[--handoff <file.json>]', 'summary and left', 'left[].at'].filter(
				(part) => !text.includes(part),
			),
		).toEqual([])
	})
})
