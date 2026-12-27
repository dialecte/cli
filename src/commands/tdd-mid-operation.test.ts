/**
 * `tdd red` and `tdd green` refuse, before any run, while a merge, a rebase or a squash merge is in progress;
 * a committed merge of the base refuses nothing. A station start and a snapshot refuse over a squash merge too.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { station } from '../../test/lot-station-workspace.ts'
import {
	ARRIVED_FILES,
	ARRIVED_HELPER,
	MID_OPERATION_LINE,
	MID_SQUASH_LINE,
	MOVED_BASE_NOW,
	statusOf,
} from '../../test/moved-base-lot.constants.ts'
import { createMovedBaseLot, landOnMain, mergeMain } from '../../test/moved-base-lot.ts'
import { git } from '../../test/scratch-repository.ts'
import {
	commitOnBranch,
	createStationTreeLot,
	midMergeLine,
	recordTestWriterEnd,
	snapshotLot,
	snapshotMidMergeLine,
	stopRebaseOnConflict,
} from '../../test/station-tree-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT, STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { TDD_LEDGER_FILE } from '../lib/tdd/tdd.constants.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { MovedBaseLot } from '../../test/moved-base-lot.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

function ledgerOf(root: string): string {
	return readFileSync(join(root, '.git', TDD_LEDGER_FILE), 'utf8')
}

function tdd(params: { root: string; verb: 'red' | 'green' }) {
	return runTdd({ cwd: params.root, argv: [params.verb], now: () => MOVED_BASE_NOW })
}

/** `main` holds a new test and its helper; its merge into the branch is left uncommitted. */
function merging({ root }: MovedBaseLot): void {
	landOnMain({ root, files: ARRIVED_FILES })
	mergeMain({ root, commit: false })
}

/** A rebase onto `main` stopped on a conflict, a squash message left behind before it. */
function rebasing({ root, lot }: MovedBaseLot): void {
	landOnMain({ root, files: { 'src/status.ts': statusOf('three') } })
	writeFileSync(join(root, '.git', 'SQUASH_MSG'), 'Squashed commit of the following:\n')
	stopRebaseOnConflict({ lot: { ...lot, worktree: root }, branch: 'main' })
}

/** As `merging`, squashed. */
function squashing({ root }: MovedBaseLot): void {
	landOnMain({ root, files: ARRIVED_FILES })
	mergeMain({ root, squash: true })
}

const REFUSED: Array<{
	title: string
	arrange: (made: MovedBaseLot) => void
	verb: 'red' | 'green'
	line: string
}> = [
	{
		title: 'M1 green mid-merge',
		arrange: merging,
		verb: 'green',
		line: MID_OPERATION_LINE,
	},
	{ title: 'M2 red mid-merge', arrange: merging, verb: 'red', line: MID_OPERATION_LINE },
	{
		title: 'M3 green, a rebase stopped on a conflict',
		arrange: rebasing,
		verb: 'green',
		line: MID_OPERATION_LINE,
	},
	{
		title: 'M5 green, a squash merge in progress',
		arrange: squashing,
		verb: 'green',
		line: MID_SQUASH_LINE,
	},
]

describe('tdd over a moving base', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each(REFUSED)('$title, refused', async ({ arrange, verb, line }) => {
		const made = await createMovedBaseLot()
		arrange(made)
		const ledger = ledgerOf(made.root)

		const answered = await tdd({ root: made.root, verb })

		expect({
			exitCode: answered.exitCode,
			output: answered.output,
			ledger: ledgerOf(made.root),
		}).toEqual({
			exitCode: 2,
			output: fillMessage({ template: line, values: { subcommand: verb } }),
			ledger,
		})
	})

	it('M4 the merge committed, green passes', async () => {
		const { root } = await createMovedBaseLot({ recordCut: false })
		landOnMain({ root, files: ARRIVED_FILES })
		mergeMain({ root })

		const answered = await tdd({ root, verb: 'green' })

		expect({
			exitCode: answered.exitCode,
			named: answered.output.split('\n').filter((line) => line.includes(ARRIVED_HELPER)),
		}).toEqual({ exitCode: 0, named: [] })
	})
})

const SQUASH_REFUSED: Array<{
	title: string
	call: (lot: StationLot) => CommandResult
	line: (lot: StationLot) => string
}> = [
	{
		title: 'M6 a station start over a squash merge in progress',
		call: (lot) => station(lot, ['start', 'test-reviewer', '--step', '1']),
		line: (lot) => midMergeLine({ lot, station: 'test-reviewer' }),
	},
	{
		title: 'M7 a snapshot over a squash merge in progress',
		call: (lot) => snapshotLot({ lot, round: 1 }),
		line: (lot) => snapshotMidMergeLine({ lot, round: 1 }),
	},
]

describe('the tree books over a squash merge', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(SQUASH_REFUSED)('$title, refused', ({ call, line }) => {
		const lot = createStationTreeLot()
		recordTestWriterEnd({ lot })
		commitOnBranch({ lot, branch: 'other', file: 'src/a.ts', text: 'export const a = 9\n' })
		git({ root: lot.worktree, args: ['merge', '-q', '--squash', 'other'] })

		const answered = call(lot)

		expect({ exitCode: answered.exitCode, output: answered.output }).toEqual({
			exitCode: 2,
			output: line(lot),
		})
	})
})
