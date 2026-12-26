/** A station start records the tree and the state hash of the worktree at its start, as an end does. */
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { recordingHost } from '../../test/land-lot.ts'
import {
	createStationLot,
	station,
	stationOfGoneWorktree,
	workplaceOf,
} from '../../test/lot-station-workspace.ts'
import { reopenableLot, startIn } from '../../test/reopen-lot.ts'
import { recordsOf, reopenWords } from '../../test/reopen-station.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { createStationTreeLot, rawEventLines } from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { errorTextOf } from '../lib/error-reason.ts'
import { EVENT_FIELDS_BY_KIND } from '../lib/events/events.constants.ts'
import { computeStateHash, computeStateTree } from '../lib/gate-records/state-hash.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const START = ['start', 'test-writer', '--step', '1']

function changeA(lot: StationLot, value: number): void {
	writeFiles({ root: lot.worktree, files: { 'src/a.ts': `export const a = ${value}\n` } })
}

/** The state a start records of the lot's worktree as it is now. */
function stateNow(lot: { worktree: string }) {
	return {
		stateHash: computeStateHash(lot.worktree),
		stateTree: computeStateTree(lot.worktree),
	}
}

/** What a start records of the worktree and its ledger. */
function recordedState(line: Record<string, unknown>) {
	const { kind, stateHash, stateTree, ledgerEntries, ledgerTail } = line
	return { kind, stateHash, stateTree, ledgerEntries, ledgerTail }
}

function problemOfTree(root: string): string {
	try {
		computeStateTree(root)
		return 'the tree reads'
	} catch (error) {
		return errorTextOf(error)
	}
}

describe('lot station start: the state it records', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a changed worktree, its tree and hash', () => {
		const lot = createStationTreeLot()
		changeA(lot, 2)
		const expected = stateNow(lot)

		const answered = station(lot, START)

		expect({
			exitCode: answered.exitCode,
			events: rawEventLines({ lot }).map(recordedState),
		}).toEqual({ exitCode: 0, events: [{ kind: 'station.start', ...expected }] })
	})

	it('an --event repeat keeps the first tree', () => {
		const lot = createStationTreeLot()
		const words = [...START, '--event', 'start-tree-repeat']
		const expected = stateNow(lot)
		station(lot, words)
		changeA(lot, 2)

		const repeated = station(lot, words)

		expect({
			exitCode: repeated.exitCode,
			events: rawEventLines({ lot }).map(recordedState),
		}).toEqual({ exitCode: 0, events: [{ kind: 'station.start', ...expected }] })
	})

	it('a ledger that is no JSON, no ledger field', () => {
		const lot = createStationTreeLot()
		writeFileSync(join(lot.worktree, '.git', 'dialecte-tdd.json'), 'not json\n')
		const expected = stateNow(lot)

		const answered = station(lot, START)

		expect({
			exitCode: answered.exitCode,
			events: rawEventLines({ lot }).map(recordedState),
		}).toEqual({ exitCode: 0, events: [{ kind: 'station.start', ...expected }] })
	})

	it('an unborn HEAD, refused, no event', () => {
		const lot = createStationLot()
		workplaceOf({ lot })
		writeFileSync(join(lot.worktree, '.git', 'HEAD'), 'ref: refs/heads/unborn\n')
		// a refusal prints one line: git's newlines come out escaped
		const problem = problemOfTree(lot.worktree).replaceAll('\n', '\\u{a}')

		const answered = station(lot, START)

		expect({
			exitCode: answered.exitCode,
			output: answered.output,
			eventsWritten: existsSync(lot.eventsFile),
		}).toEqual({
			exitCode: 2,
			output: [
				`lot station: the test-writer station of ${lot.name} cannot start: a read its checks need failed: ${problem}`,
				'route: repair what that line names, then run this start again',
			].join('\n'),
			eventsWritten: false,
		})
	})

	it('a --reopen start, its tree and hash', () => {
		const lot = reopenableLot()
		const expected = stateNow(lot)

		const answered = startIn({ lot, words: reopenWords(), host: recordingHost().host })

		expect({
			exitCode: answered.exitCode,
			last: recordedState(recordsOf(lot).events.at(-1) ?? {}),
		}).toEqual({ exitCode: 0, last: { kind: 'station.start', ...expected } })
	})

	it('the reader knows the start state fields', () => {
		expect(EVENT_FIELDS_BY_KIND['station.start']).toEqual(
			expect.arrayContaining(['stateHash', 'stateTree']),
		)
	})

	it('the worktree gone at the first start, no state', () => {
		const lot = createStationLot()

		const answered = stationOfGoneWorktree({ lot, words: START })

		expect({
			exitCode: answered.exitCode,
			events: rawEventLines({ lot }).map(recordedState),
		}).toEqual({ exitCode: 0, events: [{ kind: 'station.start' }] })
	})
})
