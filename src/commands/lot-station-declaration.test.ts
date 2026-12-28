import { runCliProcess } from '../../test/forged-cli-run.ts'
/**
 * The station verbs and checks over a declaration that cannot be read (the lot base names a branch that does not
 * exist): a start and a snapshot stop with the refusal, and the station checks answer `unread` with it.
 */
import { FROZEN_EDIT_REWRITE } from '../../test/frozen-edit-lot.constants.ts'
import { createFrozenEditLot, overwriteFile, startStep } from '../../test/frozen-edit-lot.ts'
import { eventsOf, recordWalkUpTo, workplaceOf } from '../../test/lot-station-workspace.ts'
import { unreadTextOf, unresolveBase } from '../../test/package-declaration-lot.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { STATION_TREE_ANCHOR_STATION } from '../../test/station-tree-lot.constants.ts'
import { createStationTreeLot, recordAnchorEnd, snapshotLot } from '../../test/station-tree-lot.ts'
import {
	createLotVitestPackage,
	handToImplementer,
	startTestWriter,
} from '../../test/tdd-store-lot-package.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { frozenEditRefusal } from '../lib/store/frozen-edit-refusal.ts'
import { readLotStateInput, registryOfLotFolder } from '../lib/store/lot-records.ts'
import { runningStationCheck, stationIssuesCheck } from '../lib/store/station-issues.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { StationCheck } from '../lib/store/station-check.types.ts'
import type { LotStateInput } from '../lib/store/store.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Stopped = { lot: StationLot; exitCode: number | null; said: string; events: number }

type VerbRow = { name: string; run: () => Promise<Stopped> }

type CheckRow = { name: string; run: () => { lot: StationLot; check: StationCheck } }

/** A production file changed since the last end, then the lot base made unresolvable. */
function changedSinceEnd(): StationLot {
	const lot = createStationTreeLot()
	recordWalkUpTo({ lot, station: STATION_TREE_ANCHOR_STATION, step: 1 })
	recordAnchorEnd({ lot })
	writeFiles({ root: lot.worktree, files: { 'src/a.ts': 'export const a = 2\n' } })
	unresolveBase(lot.worktree)
	return lot
}

async function startStation(): Promise<Stopped> {
	const lot = changedSinceEnd()
	const before = eventsOf(lot).length
	const run = await runCliProcess({
		argv: ['lot', 'station', lot.name, 'start', 'implementer', '--step', '1'],
		cwd: workplaceOf({ lot }),
		timeout: STORE_CASE_TIMEOUT,
	})
	return { lot, exitCode: run.exitCode, said: run.stderr, events: eventsOf(lot).length - before }
}

async function takeSnapshot(): Promise<Stopped> {
	const lot = changedSinceEnd()
	const before = eventsOf(lot).length
	const result = snapshotLot({ lot, round: 1 })
	return {
		lot,
		exitCode: result.exitCode,
		said: result.output,
		events: eventsOf(lot).length - before,
	}
}

function inputOf(lot: StationLot): LotStateInput {
	const { lotFolder } = lot
	const input = readLotStateInput({ lotFolder, registry: registryOfLotFolder(lotFolder) })
	if (input === undefined) throw new Error(`no lot state in ${lotFolder}`)
	return input
}

function checkRunningStation(): { lot: StationLot; check: StationCheck } {
	const lot = createStationTreeLot()
	recordWalkUpTo({ lot, station: STATION_TREE_ANCHOR_STATION, step: 1 })
	recordAnchorEnd({ lot })
	startStep({ lot, name: 'implementer' })
	writeFiles({ root: lot.worktree, files: { 'src/a.test.ts': 'export const a = 2\n' } })
	unresolveBase(lot.worktree)
	const { lotFolder } = lot
	const check = stationIssuesCheck({ input: inputOf(lot), lotFolder, verb: 'tdd red' })
	return { lot, check }
}

function checkFrozenEdit(): { lot: StationLot; check: StationCheck } {
	const lot = createFrozenEditLot()
	recordAnchorEnd({ lot })
	overwriteFile({ lot, file: 'src/a.test.ts', text: FROZEN_EDIT_REWRITE })
	unresolveBase(lot.worktree)
	const check = frozenEditRefusal({
		moment: 'end',
		station: 'implementer',
		verb: 'lot station',
		input: inputOf(lot),
		lotFolder: lot.lotFolder,
	})
	return { lot, check }
}

describe('a station verb over an unread declaration', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each<VerbRow>([
		{ name: 'lot station start', run: startStation },
		{ name: 'lot snapshot', run: takeSnapshot },
	])('$name → stopped with the refusal, no event', async (row) => {
		const { lot, exitCode, said, events } = await row.run()

		expect(exitCode).toBe(2)
		expect(said).toContain(unreadTextOf(lot.worktree))
		expect(events).toBe(0)
	})
})

describe(
	'a snapshot over a lot base that cannot be resolved',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('lot snapshot → the verb, then the whole refusal', async () => {
			const { said } = await takeSnapshot()

			expect(said).toBe(
				'lot snapshot: dialecte.baseBranch names nowhere, but there is no such branch, local or on origin; dialecte tdd red --base <ref> names the commit the declaration is read at',
			)
		})
	},
)

describe('a station check over an unread declaration', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each<CheckRow>([
		{ name: 'the check of the running station', run: checkRunningStation },
		{ name: 'the frozen-test check of an end', run: checkFrozenEdit },
	])('$name → unread, with the refusal', (row) => {
		const { lot, check } = row.run()

		const line = expect.stringContaining(unreadTextOf(lot.worktree))
		expect(check).toEqual({ kind: 'unread', lines: expect.arrayContaining([line]) })
	})
})

type LeftOutRow = {
	name: string
	/** What moves the running test-writer on, before the write. */
	arrange: (made: { root: string }) => Promise<void>
	kind: 'clear' | 'refused'
}

async function stayWithTestWriter(): Promise<void> {}

const LEFT_OUT_ROWS: LeftOutRow[] = [
	{
		name: 'a test-writer changed a file left out by name → test code, clear',
		arrange: stayWithTestWriter,
		kind: 'clear',
	},
	{
		name: 'an implementer changed a file left out by name → test code, refused',
		arrange: handToImplementer,
		kind: 'refused',
	},
]

describe('the station write check over a file left out by name', () => {
	it.each(LEFT_OUT_ROWS)('$name', { timeout: STORE_CASE_TIMEOUT }, async (row) => {
		const made = createLotVitestPackage({
			files: {
				'tsconfig.build.json': '{ "include": ["src"], "exclude": ["**/*.fixtures.ts"] }\n',
				'src/sum.fixtures.ts': 'export const SUM = 3\n',
			},
		})
		await startTestWriter(made)
		await row.arrange({ root: made.root })
		writeFiles({ root: made.root, files: { 'src/sum.fixtures.ts': 'export const SUM = 4\n' } })

		const check = runningStationCheck({ cwd: made.root, verb: 'tdd red' })

		expect(check.kind).toBe(row.kind)
	})
})
