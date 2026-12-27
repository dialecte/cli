/**
 * The commit hook's tdd step in a lot with a running edit station (D2 caller 2, D7, D11): it fails with the same lines
 * over the committed tree, goes on with a `!` line when the check cannot be settled, and checks nothing otherwise.
 */
import { appendFileSync, chmodSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import { runHookIn } from '../../test/gate-hook.ts'
import { damageObject, looseObjectOf, moveLineOf } from '../../test/lot-station-workspace.ts'
import { eventOf } from '../../test/report-events.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import {
	createLotVitestPackage,
	recordOlderCliStart,
	startTestWriter,
	stationRefusalLines,
	stationStartOf,
	stationUncheckedLine,
} from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { GATE_DEFINITION } from '../lib/command-map/definitions/gate.constants.ts'
import { TDD_DEFINITION } from '../lib/command-map/definitions/tdd.constants.ts'
import { computeStateTree } from '../lib/gate-records/state-hash.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const AT = '2026-12-24T10:00:00.000Z'
const ADD = 'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const REORDERED_ADD =
	'export function add(left: number, right: number): number {\n\treturn right + left\n}\n'
const STUB =
	"export function twice(value: number): number {\n\tthrow new Error('not implemented: twice')\n}\n"

const DAMAGED = '1 line(s) of events.jsonl cannot be read, one of them may be the last end'
const UNREAD_ROUTE = 'route: repair what that line names, then run this call again'
const PERMISSION_LINE =
	'git may not read what it names: restore the permissions, then run the call again'

/** A lot package under `src/` whose hook runs one passing step; its files are committed. */
function hookLot(files: Record<string, string> = {}) {
	return createLotVitestPackage({
		files: { 'src/add.ts': ADD, ...files },
		dialecte: { gate: { hook: [{ name: 'check', run: 'true' }] } },
	})
}

function stage(root: string): void {
	git({ root, args: ['add', '-A'] })
}

/** The hook's lines from its tdd step on. */
function fromTddStep(output: string): string[] {
	const lines = output.split('\n')
	return lines.slice(lines.findIndex((line) => /^(ok|FAIL) +tdd /.test(line)))
}

describe('gate --hook over a running station', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('H1 a non-stub change fails the step', async () => {
		const made = hookLot()
		const { root } = made
		await startTestWriter(made)
		writeFiles({ root, files: { 'src/add.ts': REORDERED_ADD } })
		stage(root)

		const result = await runHookIn({ cwd: root })

		expect({ exitCode: result.exitCode, lines: fromTddStep(result.output) }).toEqual({
			exitCode: 1,
			lines: [
				expect.stringMatching(/^FAIL {2}tdd {2}/),
				'gate --hook: failed at tdd',
				'--- last lines of tdd ---',
				...stationRefusalLines({ verb: 'gate --hook', root, files: ['src/add.ts'] }),
			],
		})
	})

	it('H2 no station running, passes', async () => {
		const { root } = hookLot()
		writeFiles({ root, files: { 'src/add.ts': REORDERED_ADD } })
		stage(root)

		const result = await runHookIn({ cwd: root })

		expect({
			exitCode: result.exitCode,
			checked: /may not write|not checked/.test(result.output),
		}).toEqual({ exitCode: 0, checked: false })
	})

	it('H3 a stub-only commit passes', async () => {
		const made = hookLot()
		const { root } = made
		await startTestWriter(made)
		writeFiles({ root, files: { 'src/twice.ts': STUB } })
		stage(root)

		const result = await runHookIn({ cwd: root })

		expect({
			exitCode: result.exitCode,
			checked: /may not write|not checked/.test(result.output),
		}).toEqual({ exitCode: 0, checked: false })
	})

	it('H4 a start with no tree, a ! line', async () => {
		const { root } = hookLot()
		const name = recordOlderCliStart({ root, at: AT })
		writeFiles({ root, files: { 'src/add.ts': REORDERED_ADD } })
		stage(root)

		const result = await runHookIn({ cwd: root })

		const [step, line] = fromTddStep(result.output)
		expect({ exitCode: result.exitCode, step, line: line.trim() }).toEqual({
			exitCode: 0,
			step: expect.stringMatching(/^ok {4}tdd {2}/),
			line: stationUncheckedLine({
				verb: 'gate --hook',
				lot: name,
				reason: `changed since the end of run run-older-end (${AT}), maybe before the start: src/add.ts`,
			}),
		})
	})

	it('H4b a damaged line, both ! lines', async () => {
		const made = hookLot()
		const { root, lot } = made
		await startTestWriter(made)
		writeFiles({ root, files: { 'src/twice.ts': STUB } })
		stage(root)
		appendFileSync(lot.eventsFile, 'not an event\n')

		const result = await runHookIn({ cwd: root })

		expect({
			exitCode: result.exitCode,
			lines: fromTddStep(result.output)
				.slice(0, 3)
				.map((line) => line.trim()),
		}).toEqual({
			exitCode: 0,
			lines: [
				'ok    tdd  no test code new or changed since the base',
				`! gate --hook: not checked: whether frozen test code changed since the last station end: ${DAMAGED}`,
				stationUncheckedLine({ verb: 'gate --hook', lot: lot.name, reason: DAMAGED }),
			],
		})
	})

	it('H5 the start tree unreadable, fails', async () => {
		const made = hookLot()
		const { root, lot } = made
		// a source the start tree alone holds: its subtree is an object of its own
		writeFiles({ root, files: { 'src/only.ts': STUB } })
		await startTestWriter(made)
		const { tree } = stationStartOf(root)
		rmSync(join(root, 'src/only.ts'))
		chmodSync(looseObjectOf({ root, revision: `${tree}:src` }), 0)

		const result = await runHookIn({ cwd: root })

		const lines = fromTddStep(result.output)
		expect({
			exitCode: result.exitCode,
			step: lines[0],
			head: lines.slice(3).join('\n'),
		}).toEqual({
			exitCode: 1,
			step: expect.stringMatching(/^FAIL {2}tdd {2}/),
			head: expect.stringMatching(
				new RegExp(
					`^gate --hook: whether the test-writer station of ${lot.name} wrote only what it may is not known: [\\s\\S]*Permission denied[\\s\\S]*\\n${UNREAD_ROUTE}\\n${PERMISSION_LINE}$`,
				),
			),
		})
	})

	it('a damaged subtree of the last end nothing holds, the commit refused with the move line', async () => {
		const { root, lot } = hookLot()
		writeFiles({ root, files: { 'src/only.ts': STUB } })
		const tree = computeStateTree(root)
		rmSync(join(root, 'src/only.ts'))
		const end = eventOf({
			id: 'ev-run-end',
			at: AT,
			kind: 'station.end',
			lot: lot.name,
			run: 'run-end',
			station: 'test-reviewer',
			step: 1,
			stateTree: tree,
		})
		appendFileSync(lot.eventsFile, `${JSON.stringify(end)}\n`)
		const id = damageObject({ root, revision: `${tree}:src` })
		writeFiles({ root, files: { 'src/add.ts': REORDERED_ADD } })
		stage(root)

		const result = await runHookIn({ cwd: root })

		const lines = fromTddStep(result.output).slice(3)
		expect({
			exitCode: result.exitCode,
			problem: lines.slice(0, -2).join('\n'),
			routes: lines.slice(-2),
		}).toEqual({
			exitCode: 1,
			problem: expect.stringMatching(
				new RegExp(
					`^gate --hook: the commit of ${lot.name} is refused: whether frozen test code changed is not known: [\\s\\S]*corrupt`,
				),
			),
			routes: ['route: repair what that line names, then commit again', moveLineOf({ root, id })],
		})
	})

	it('help: the hook names its failure', () => {
		const notes = GATE_DEFINITION.entry.notes?.join('\n')

		expect(notes).toContain('may not write')
		expect(notes).toContain('wrote only what it may')
	})

	it.each(['red', 'green'])('help: %s names refusal and stub', (verb) => {
		const notes = TDD_DEFINITION.entry.notes ?? []
		const stating = notes.filter(
			(note) =>
				note.includes('may not write') &&
				note.includes("`throw new Error('not implemented: <name>')`"),
		)

		expect(stating.join('\n')).toMatch(new RegExp(`\\b${verb}\\b`))
	})
})
