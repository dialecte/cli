/**
 * `lot start` and `lot close` count the worktrees made outside the engine and leave them; a start leaves a canceled
 * lot too; the start and close notes of the help name the sweep, the disk floor and that count. Real repositories.
 */
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { ENOUGH } from '../../test/disk-floor.constants.ts'
import {
	cancelLot,
	closeArgumentsOf,
	landingLotOf,
	lotStateNameOf,
} from '../../test/landing-lot.ts'
import { landingHostOf } from '../../test/landing-repository.ts'
import { snapshotOf } from '../../test/lot-start-workspace.ts'
import { git } from '../../test/scratch-repository.ts'
import {
	landedLotOf,
	startBeside,
	startSeamsOf,
	sweepLinesOf,
	workspaceOf,
} from '../../test/settled-lots.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { SWEEP_LINE_NONE_KEPT, SWEEP_OUTSIDE_LINE } from '../lib/cleanup/sweep-settled.constants.ts'
import { COMMAND_MAP } from '../lib/command-map/command-map.constants.ts'
import { DISK_FLOOR_GIGABYTES } from '../lib/heavy/disk-floor.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { ledgerPath } from '../lib/tdd/tdd-files.ts'
import { WORKTREES_FOLDER } from '../lib/workspace.constants.ts'
import { runLotClose } from './lot-close.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

const HAND_MADE_BRANCH = 'hand/made'
const LEDGER_TEXT = 'the ledger of the canceled lot\n'
const ONE_OUTSIDE = fillMessage({ template: SWEEP_OUTSIDE_LINE, values: { k: '1' } })
const [OUTSIDE_PREFIX] = SWEEP_OUTSIDE_LINE.split('{k}')

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A worktree of the lot's repository that git alone made, beside the lots' own: its real path. */
function handMadeWorktreeOf(lot: LandingLot): string {
	const path = join(workspaceOf(lot), WORKTREES_FOLDER, 'hand-made')
	git({
		root: lot.workspace.repository,
		args: ['worktree', 'add', '-q', '-b', HAND_MADE_BRANCH, path, 'main'],
	})
	return realpathSync(path)
}

/** A worktree git alone made on a new branch `name` cut at the lot's tip: its real path. */
function cutAtTipOf(params: { lot: LandingLot; name: string }): string {
	const { lot, name } = params
	const path = join(workspaceOf(lot), WORKTREES_FOLDER, name)
	git({
		root: lot.workspace.repository,
		args: ['worktree', 'add', '-q', '-b', name, path, lot.tip],
	})
	return realpathSync(path)
}

/** The output's lines that count the outside worktrees. */
function outsideLinesOf(result: CommandResult): string[] {
	return result.output.split('\n').filter((line) => line.startsWith(OUTSIDE_PREFIX))
}

describe('lot start beside a hand-made worktree', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each([
		{ start: 'a real start', extra: [] },
		{ start: '--dry-run', extra: ['--dry-run'] },
	])(
		'lot start with a hand-made worktree, $start → counted in one line, still on disk',
		({ extra }) => {
			const lot = landingLotOf()
			const handMade = handMadeWorktreeOf(lot)
			const { seams } = startSeamsOf({ free: ENOUGH, processes: [] })

			const result = startBeside({ lot, seams, name: 'lot-b', extra })

			expect({
				exitCode: result.exitCode,
				lines: outsideLinesOf(result),
				stands: existsSync(handMade),
			}).toEqual({ exitCode: 0, lines: [ONE_OUTSIDE], stands: true })
		},
	)

	it('lot start with a hand-made worktree beside a settled lot → the sweep line counts it outside', () => {
		const lot = landedLotOf()
		handMadeWorktreeOf(lot)
		const { seams } = startSeamsOf({ free: ENOUGH, processes: [] })

		const result = startBeside({ lot, seams, name: 'lot-b', extra: [] })

		expect({ swept: sweepLinesOf(result), outside: outsideLinesOf(result) }).toEqual({
			swept: [fillMessage({ template: SWEEP_LINE_NONE_KEPT, values: { n: '1', c: '1', o: '1' } })],
			outside: [ONE_OUTSIDE],
		})
	})

	it('lot start beside a settled lot, hand-made worktrees cut at its tip → both stand, counted outside alone', () => {
		const lot = landedLotOf()
		const clean = cutAtTipOf({ lot, name: 'my-next-work' })
		const dirty = cutAtTipOf({ lot, name: 'my-notes' })
		writeFileSync(join(dirty, 'notes.md'), 'not committed\n')
		const { seams } = startSeamsOf({ free: ENOUGH, processes: [] })

		const result = startBeside({ lot, seams, name: 'lot-b', extra: [] })

		expect({
			stands: [clean, dirty, lot.worktree].map((path) => existsSync(path)),
			swept: sweepLinesOf(result),
			outside: outsideLinesOf(result),
		}).toEqual({
			stands: [true, true, false],
			swept: [fillMessage({ template: SWEEP_LINE_NONE_KEPT, values: { n: '1', c: '1', o: '2' } })],
			outside: [fillMessage({ template: SWEEP_OUTSIDE_LINE, values: { k: '2' } })],
		})
	})

	it('lot start --json beside a hand-made worktree → key outside names it; absent when none', () => {
		const beside = landingLotOf()
		const path = handMadeWorktreeOf(beside)

		const answers = [beside, landingLotOf()].map(function started(lot) {
			const { seams } = startSeamsOf({ free: ENOUGH, processes: [] })
			const result = startBeside({ lot, seams, name: 'lot-b', extra: ['--json'] })
			const json = JSON.parse(result.output) as Record<string, unknown>
			return { exitCode: result.exitCode, keyed: 'outside' in json, outside: json.outside }
		})

		expect(answers).toStrictEqual([
			{ exitCode: 0, keyed: true, outside: [{ path, branch: HAND_MADE_BRANCH }] },
			{ exitCode: 0, keyed: false, outside: undefined },
		])
	})
})

describe('lot close beside a hand-made worktree', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('lot close beside a hand-made worktree → counted in one line, still on disk', () => {
		const lot = landedLotOf()
		const handMade = handMadeWorktreeOf(lot)
		const args = closeArgumentsOf({ lot, names: [lot.name], host: landingHostOf({}).host })

		const result = runLotClose({ ...args, argv: [lot.name] })

		expect({
			exitCode: result.exitCode,
			lines: outsideLinesOf(result),
			stands: existsSync(handMade),
		}).toEqual({ exitCode: 0, lines: [ONE_OUTSIDE], stands: true })
	})
})

describe('lot start beside a canceled lot', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('lot start beside a canceled lot → its worktree and ledger untouched', () => {
		const lot = landingLotOf()
		cancelLot(lot)
		// one hand-made beside it: the count is that one alone, the canceled lot's worktree being its own
		handMadeWorktreeOf(lot)
		const ledger = ledgerPath(lot.worktree)
		writeFileSync(ledger, LEDGER_TEXT)
		const before = [lot.worktree, lot.lotFolder].map(snapshotOf)
		const { seams, calls } = startSeamsOf({ free: ENOUGH, processes: [] })

		const result = startBeside({ lot, seams, name: 'lot-b', extra: [] })

		expect({
			exitCode: result.exitCode,
			state: lotStateNameOf(lot),
			removals: calls,
			swept: sweepLinesOf(result),
			outside: outsideLinesOf(result),
			present: [lot.worktree, lot.lotFolder].map((folder) => existsSync(folder)),
			folders: [lot.worktree, lot.lotFolder].map(snapshotOf),
			ledger: readFileSync(ledger, 'utf8'),
		}).toEqual({
			exitCode: 0,
			state: 'canceled',
			removals: [],
			swept: [],
			outside: [ONE_OUTSIDE],
			present: [true, true],
			folders: before,
			ledger: LEDGER_TEXT,
		})
	})
})

describe('the help of the lot verbs', () => {
	it.each([
		{
			verb: 'start',
			named: ['settled lots', `${DISK_FLOOR_GIGABYTES} GB`, 'outside the engine'],
		},
		{ verb: 'close', named: ['settled lots', 'outside the engine'] },
	])(
		"`LOT_DEFINITION`'s $verb note → names the sweep, the floor it applies and the outside count",
		({ verb, named }) => {
			const note = COMMAND_MAP.lot.notes?.find((text) => text.startsWith(`${verb} - `))

			expect(named.filter((words) => note?.includes(words) !== true)).toEqual([])
		},
	)
})
