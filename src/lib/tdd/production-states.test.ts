import { mkdirSync, symlinkSync, unlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

import { outcomeOf } from '../../../test/call-outcome.ts'
import { counted } from '../../../test/counting-fs.ts'
import { presenceOf } from '../../../test/presence.ts'
import {
	createScratchRepository,
	git,
	initializeRepository,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { writeManifest } from '../../../test/sync-outputs-workspace.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { AGENT_SKILL_FOLDERS, MANIFEST_FILE } from '../skills/sync-skills.constants.ts'
import { writeSyncManifest } from '../skills/sync-skills.ts'
import * as stationAgentConstants from '../stations/station-agents.constants.ts'
import { declarationOfManifest } from './package-declaration.ts'
import {
	advancesState,
	filesMovedBack,
	rollbackCasesOf,
	readProductionState,
} from './production-states.ts'
import { hashProduction, hashText, readSyncOutputs } from './tdd-files.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { SyncManifest } from '../skills/sync-skills.types.ts'
import type {
	ProductionState,
	ReceiptFlag,
	ReceiptKind,
	TddEntry,
	TddLedger,
	TddReceipt,
	TestCaseId,
} from './tdd.types.ts'

/** The git processes spawned while armed: the sync outputs are read once per run, never with a git call per file. */
const spawned = vi.hoisted(() => ({ armed: false, count: 0 }))

vi.mock('node:fs', async (importOriginal) => {
	const { countingFs } = await import('../../../test/counting-fs.ts')
	const actual = await importOriginal<typeof import('node:fs')>()
	return countingFs(actual)
})

vi.mock('node:child_process', async (importOriginal) => {
	const actual = await importOriginal<typeof import('node:child_process')>()
	return {
		...actual,
		spawnSync: function countingSpawn(...args: unknown[]): unknown {
			if (spawned.armed) spawned.count += 1
			return Reflect.apply(actual.spawnSync, undefined, args)
		},
	}
})

afterEach(function disarmCounters() {
	counted.armed = false
	counted.paths.length = 0
	counted.reads.length = 0
	spawned.armed = false
	spawned.count = 0
})

/** The base the states of the rows are read with, unless a row names another. */
const BASE = 'base-1'

/** A red receipt of one case of `add`, taken at the production state `productionHash`. */
function receiptAt(productionHash: string): TddReceipt {
	return {
		kind: 'red',
		file: 'src/add.test.ts',
		name: 'add > one plus two',
		project: '',
		testFileHash: 'test',
		caseHash: 'case',
		productionHash,
		at: '2026-11-01T12:00:00.000Z',
	}
}

/** The states of a ledger under their base: `BASE` unless `bases` names another. */
function statesOf(params: {
	production: Record<string, Record<string, string>>
	bases?: Record<string, string>
}): Record<string, Record<string, Record<string, string>>> {
	const states: Record<string, Record<string, Record<string, string>>> = {}
	for (const [hash, files] of Object.entries(params.production)) {
		const base = params.bases?.[hash] ?? BASE
		states[base] = { ...states[base], [hash]: files }
	}
	return states
}

/** A ledger of one receipt per state, in order, with the states it records. */
function ledgerOf(params: {
	receipts: string[]
	production?: Record<string, Record<string, string>>
	bases?: Record<string, string>
}): TddLedger {
	return {
		version: 3,
		entries: params.receipts.map(receiptAt),
		...(params.production && {
			production: statesOf({ production: params.production, bases: params.bases }),
		}),
	}
}

/** A receipt step: the state it was taken at, a red unless `kind` says otherwise. */
type Step = string | { state: string; kind: ReceiptKind; flags?: ReceiptFlag[] }

/** A ledger of one receipt per step, in order, its states read with `BASE`. */
function walkLedgerOf(params: {
	steps: Step[]
	production: Record<string, Record<string, string>>
}): TddLedger {
	return {
		version: 3,
		entries: params.steps.map((step) =>
			typeof step === 'string'
				? receiptAt(step)
				: {
						...receiptAt(step.state),
						kind: step.kind,
						...(step.flags && { flags: step.flags }),
					},
		),
		production: statesOf({ production: params.production }),
	}
}

/** `src/add.ts` at `add-1` (`one`), then at `add-2` (`two`). */
const PROVEN = { one: { 'src/add.ts': 'add-1' }, two: { 'src/add.ts': 'add-2' } }

/** An experiment: `src/extra.ts` added (`added`), then undone (`undone`, as at the base). */
const EXPERIMENT = { added: { 'src/extra.ts': 'extra-1' }, undone: {} }

const MOVED_BACK_CASES: Record<
	string,
	{ ledger: TddLedger; current: Omit<ProductionState, 'base'>; base?: string; moved: string[] }
> = {
	'a ledger recording no state → nothing moved back': {
		ledger: ledgerOf({ receipts: ['one', 'two'] }),
		current: { hash: 'one', files: {} },
		moved: [],
	},
	'production as at the last receipt → nothing moved back': {
		ledger: ledgerOf({
			receipts: ['one', 'two'],
			production: { one: { 'src/add.ts': 'add-1' }, two: { 'src/add.ts': 'add-2' } },
		}),
		current: { hash: 'two', files: { 'src/add.ts': 'add-2' } },
		moved: [],
	},
	'a file back at its content at the base → named': {
		ledger: ledgerOf({ receipts: ['one'], production: { one: { 'src/add.ts': 'add-1' } } }),
		current: { hash: 'base', files: {} },
		moved: ['src/add.ts'],
	},
	'a file of the base deleted at the last receipt, back now → named': {
		ledger: ledgerOf({ receipts: ['one'], production: { one: { 'src/add.ts': 'deleted' } } }),
		current: { hash: 'base', files: {} },
		moved: ['src/add.ts'],
	},
	"a file back at an earlier receipt's content → named": {
		ledger: ledgerOf({
			receipts: ['one', 'two'],
			production: { one: { 'src/add.ts': 'add-1' }, two: { 'src/add.ts': 'add-2' } },
		}),
		current: { hash: 'three', files: { 'src/add.ts': 'add-1' } },
		moved: ['src/add.ts'],
	},
	'a file at a content never seen → nothing moved back': {
		ledger: ledgerOf({
			receipts: ['one', 'two'],
			production: { one: { 'src/add.ts': 'add-1' }, two: { 'src/add.ts': 'add-2' } },
		}),
		current: { hash: 'three', files: { 'src/add.ts': 'add-3' } },
		moved: [],
	},
	'two files changed, one back at an earlier content → only it': {
		ledger: ledgerOf({
			receipts: ['one', 'two'],
			production: {
				one: { 'src/add.ts': 'add-1', 'src/sub.ts': 'sub-1' },
				two: { 'src/add.ts': 'add-2', 'src/sub.ts': 'sub-2' },
			},
		}),
		current: { hash: 'three', files: { 'src/add.ts': 'add-1', 'src/sub.ts': 'sub-3' } },
		moved: ['src/add.ts'],
	},
	'two files back → both, sorted': {
		ledger: ledgerOf({
			receipts: ['one', 'two'],
			production: {
				one: { 'src/sub.ts': 'sub-1', 'src/add.ts': 'add-1' },
				two: { 'src/sub.ts': 'sub-2', 'src/add.ts': 'add-2' },
			},
		}),
		current: { hash: 'one', files: { 'src/sub.ts': 'sub-1', 'src/add.ts': 'add-1' } },
		moved: ['src/add.ts', 'src/sub.ts'],
	},
	'the last receipt an unchanged one (any kind counts), a file back at the earlier content → named':
		{
			ledger: {
				version: 3,
				entries: [receiptAt('one'), { ...receiptAt('two'), kind: 'unchanged' }],
				production: statesOf({
					production: { one: { 'src/add.ts': 'add-1' }, two: { 'src/add.ts': 'add-2' } },
				}),
			},
			current: { hash: 'three', files: { 'src/add.ts': 'add-1' } },
			moved: ['src/add.ts'],
		},
	'the last receipt without a recorded state → measured from the last receipt that has one': {
		ledger: ledgerOf({
			receipts: ['one', 'two', 'three'],
			production: { one: { 'src/add.ts': 'add-1' }, two: { 'src/add.ts': 'add-2' } },
		}),
		current: { hash: 'four', files: { 'src/add.ts': 'add-1' } },
		moved: ['src/add.ts'],
	},
	'the states recorded at an earlier base, the current at another (the earlier lot committed) → nothing moved back':
		{
			ledger: ledgerOf({
				receipts: ['one', 'two'],
				production: { one: { 'src/add.ts': 'add-1' }, two: { 'src/add.ts': 'add-2' } },
			}),
			base: 'base-2',
			current: { hash: 'three', files: { 'src/sub.ts': 'sub-1' } },
			moved: [],
		},
	"a file at the content of a state of another base, the last receipt's state of the current base → nothing moved back":
		{
			ledger: ledgerOf({
				receipts: ['one', 'two'],
				production: { one: { 'src/sub.ts': 'sub-1' }, two: { 'src/sub.ts': 'sub-2' } },
				bases: { two: 'base-2' },
			}),
			base: 'base-2',
			current: { hash: 'three', files: { 'src/sub.ts': 'sub-1' } },
			moved: [],
		},
}

/**
 * The ledger walked in order: a receipt moves the newest content of each file to its state's when it is a
 * green or its state moved nothing back.
 */
const WALK_CASES: Record<
	string,
	{ ledger: TddLedger; current: Omit<ProductionState, 'base'>; moved: string[] }
> = {
	'production put back to an earlier state after a green, two reds there since → named': {
		ledger: walkLedgerOf({
			steps: ['one', { state: 'two', kind: 'green' }, 'one', 'one'],
			production: PROVEN,
		}),
		current: { hash: 'one', files: { 'src/add.ts': 'add-1' } },
		moved: ['src/add.ts'],
	},
	'put back after a green, then restored and green again, a red there → nothing moved back': {
		ledger: walkLedgerOf({
			steps: ['one', { state: 'two', kind: 'green' }, 'one', { state: 'two', kind: 'green' }],
			production: PROVEN,
		}),
		current: { hash: 'two', files: { 'src/add.ts': 'add-2' } },
		moved: [],
	},
	'put back after a green, a run there that only refused, then a red → named': {
		ledger: walkLedgerOf({
			steps: ['one', { state: 'two', kind: 'green' }, { state: 'one', kind: 'refused' }],
			production: PROVEN,
		}),
		current: { hash: 'one', files: { 'src/add.ts': 'add-1' } },
		moved: ['src/add.ts'],
	},
	'put back, a red there, then restored with no green yet → nothing moved back': {
		ledger: walkLedgerOf({
			steps: ['one', 'two', 'one'],
			production: PROVEN,
		}),
		current: { hash: 'two', files: { 'src/add.ts': 'add-2' } },
		moved: [],
	},
	'an experiment undone (a file added, then back as at the base) → named': {
		ledger: walkLedgerOf({ steps: ['added'], production: EXPERIMENT }),
		current: { hash: 'undone', files: {} },
		moved: ['src/extra.ts'],
	},
	'an experiment undone, a red there, then a green at a state keeping the undo, a later red → nothing moved back':
		{
			ledger: walkLedgerOf({
				steps: ['added', 'undone', { state: 'next', kind: 'green' }],
				production: { ...EXPERIMENT, next: { 'src/sub.ts': 'sub-1' } },
			}),
			current: { hash: 'later', files: { 'src/sub.ts': 'sub-2' } },
			moved: [],
		},
	'a file of the base deleted, then restored, a green at a state keeping it, a later red → nothing moved back':
		{
			ledger: walkLedgerOf({
				steps: ['dropped', 'restored', { state: 'next', kind: 'green' }],
				production: {
					dropped: { 'src/old.ts': 'deleted' },
					restored: {},
					next: { 'src/sub.ts': 'sub-1' },
				},
			}),
			current: { hash: 'later', files: { 'src/sub.ts': 'sub-2' } },
			moved: [],
		},
	'two reverts in a row → the second named too': {
		ledger: walkLedgerOf({
			steps: ['one', 'two', 'three', 'two'],
			production: { ...PROVEN, three: { 'src/add.ts': 'add-3' } },
		}),
		current: { hash: 'one', files: { 'src/add.ts': 'add-1' } },
		moved: ['src/add.ts'],
	},
	'a red at a state putting one file back and moving another forward, then the first restored → nothing moved back (a state that did not advance adds no content)':
		{
			ledger: walkLedgerOf({
				steps: ['one', { state: 'two', kind: 'green' }, 'mixed'],
				production: {
					one: { 'src/add.ts': 'add-1' },
					two: { 'src/add.ts': 'add-2', 'src/sub.ts': 'sub-1' },
					mixed: { 'src/add.ts': 'add-1', 'src/sub.ts': 'sub-2' },
				},
			}),
			current: { hash: 'three', files: { 'src/add.ts': 'add-2', 'src/sub.ts': 'sub-2' } },
			moved: [],
		},
	'a state putting one file back and moving another forward → only the file put back': {
		ledger: walkLedgerOf({
			steps: ['one', { state: 'two', kind: 'green' }, 'mixed'],
			production: {
				one: { 'src/add.ts': 'add-1' },
				two: { 'src/add.ts': 'add-2', 'src/sub.ts': 'sub-1' },
				mixed: { 'src/add.ts': 'add-1', 'src/sub.ts': 'sub-2' },
			},
		}),
		current: { hash: 'mixed', files: { 'src/add.ts': 'add-1', 'src/sub.ts': 'sub-2' } },
		moved: ['src/add.ts'],
	},
	'a green at a state dropping a file the lot added (a refactor), a red there, then the file back at its content before the refactor → named':
		{
			ledger: walkLedgerOf({
				steps: [
					'stub',
					{ state: 'helped', kind: 'green' },
					{ state: 'refactored', kind: 'green' },
					'refactored',
				],
				production: {
					stub: { 'src/add.ts': 'add-0' },
					helped: { 'src/add.ts': 'add-1', 'src/helper.ts': 'helper-1' },
					refactored: { 'src/add.ts': 'add-2' },
				},
			}),
			current: { hash: 'back', files: { 'src/add.ts': 'add-2', 'src/helper.ts': 'helper-1' } },
			moved: ['src/helper.ts'],
		},
	'a red, a green, then a green flagged rollback at the put-back state (it does not advance) → the file put back is still named':
		{
			ledger: walkLedgerOf({
				steps: [
					'one',
					{ state: 'two', kind: 'green' },
					{ state: 'one', kind: 'green', flags: ['rollback'] },
				],
				production: PROVEN,
			}),
			current: { hash: 'one', files: { 'src/add.ts': 'add-1' } },
			moved: ['src/add.ts'],
		},
	'a green not flagged at the put-back state (it advances: the control of the row above) → nothing moved back':
		{
			ledger: walkLedgerOf({
				steps: ['one', { state: 'two', kind: 'green' }, { state: 'one', kind: 'green' }],
				production: PROVEN,
			}),
			current: { hash: 'one', files: { 'src/add.ts': 'add-1' } },
			moved: [],
		},
	'a green flagged rollback at a state putting a file back and moving another forward → the file put back is still named (the state adds no content)':
		{
			ledger: walkLedgerOf({
				steps: [
					'one',
					{ state: 'two', kind: 'green' },
					{ state: 'mixed', kind: 'green', flags: ['rollback'] },
				],
				production: {
					one: { 'src/add.ts': 'add-1' },
					two: { 'src/add.ts': 'add-2', 'src/sub.ts': 'sub-1' },
					mixed: { 'src/add.ts': 'add-1', 'src/sub.ts': 'sub-2' },
				},
			}),
			current: { hash: 'mixed', files: { 'src/add.ts': 'add-1', 'src/sub.ts': 'sub-2' } },
			moved: ['src/add.ts'],
		},
	'two files put back after a green, one restored → only the file still back': {
		ledger: walkLedgerOf({
			steps: ['one', { state: 'two', kind: 'green' }, 'one'],
			production: {
				one: { 'src/add.ts': 'add-1', 'src/sub.ts': 'sub-1' },
				two: { 'src/add.ts': 'add-2', 'src/sub.ts': 'sub-2' },
			},
		}),
		current: { hash: 'three', files: { 'src/add.ts': 'add-1', 'src/sub.ts': 'sub-2' } },
		moved: ['src/add.ts'],
	},
}

describe('filesMovedBack', () => {
	for (const [name, row] of Object.entries(MOVED_BACK_CASES))
		it(name, () => {
			expect(
				filesMovedBack({ ledger: row.ledger, current: { ...row.current, base: row.base ?? BASE } }),
			).toEqual(row.moved)
		})
})

describe('filesMovedBack, the ledger walked', () => {
	for (const [name, row] of Object.entries(WALK_CASES))
		it(name, () => {
			expect(
				filesMovedBack({ ledger: row.ledger, current: { ...row.current, base: BASE } }),
			).toEqual(row.moved)
		})
})

/** The case `name` of `src/add.test.ts` in the default project. */
function caseOf(name: string): TestCaseId & { caseHash: string } {
	return { file: 'src/add.test.ts', name, project: '', caseHash: 'case' }
}

/** A receipt of `kind` of the case `name`, at the state `state`. */
function receiptOf(params: {
	name: string
	kind: ReceiptKind
	state?: string
	project?: string
	caseHash?: string
	flags?: ReceiptFlag[]
}): TddReceipt {
	return {
		...receiptAt(params.state ?? 'one'),
		name: params.name,
		kind: params.kind,
		project: params.project ?? '',
		caseHash: params.caseHash ?? 'case',
		...(params.flags && { flags: params.flags }),
	}
}

/** A ledger of these receipts, recording no state (the decision reads the receipts of the cases only). */
function receiptsLedger(receipts: TddReceipt[]): TddLedger {
	return { version: 3, entries: receipts }
}

/**
 * The cases of a green run at the current state that are flagged `rollback`: when a file moved back, each case it
 * proves with no unflagged green of its own test call before; a refactor keeping proven cases green flags none.
 */
const ROLLBACK_GREEN_CASES: Record<
	string,
	{
		ledger: TddLedger
		cases: (TestCaseId & { caseHash: string })[]
		movedBack: string[]
		/** The names of the cases flagged. */
		flagged: string[]
	}
> = {
	'nothing moved back, a case green for the first time → not flagged': {
		ledger: receiptsLedger([receiptOf({ name: 'A', kind: 'red' })]),
		cases: [caseOf('A')],
		movedBack: [],
		flagged: [],
	},
	'a file moved back, the case green before (a refactor dropping a file) → not flagged': {
		ledger: receiptsLedger([
			receiptOf({ name: 'A', kind: 'red' }),
			receiptOf({ name: 'A', kind: 'green', state: 'two' }),
		]),
		cases: [caseOf('A')],
		movedBack: ['src/helper.ts'],
		flagged: [],
	},
	'a file moved back, two cases both green before → not flagged': {
		ledger: receiptsLedger([
			receiptOf({ name: 'A', kind: 'red' }),
			receiptOf({ name: 'B', kind: 'red' }),
			receiptOf({ name: 'A', kind: 'green', state: 'two' }),
			receiptOf({ name: 'B', kind: 'green', state: 'two' }),
		]),
		cases: [caseOf('A'), caseOf('B')],
		movedBack: ['src/helper.ts'],
		flagged: [],
	},
	'a file moved back, the case green before only at a green itself flagged rollback (that green proves nothing) → flagged':
		{
			ledger: receiptsLedger([
				receiptOf({ name: 'A', kind: 'red' }),
				receiptOf({ name: 'A', kind: 'green', state: 'two', flags: ['rollback'] }),
			]),
			cases: [caseOf('A')],
			movedBack: ['src/helper.ts'],
			flagged: ['A'],
		},
	'a file moved back, the case green before only at an older test call (another caseHash) → flagged':
		{
			ledger: receiptsLedger([
				receiptOf({ name: 'A', kind: 'red', caseHash: 'case-before' }),
				receiptOf({ name: 'A', kind: 'green', state: 'two', caseHash: 'case-before' }),
				receiptOf({ name: 'A', kind: 'red', state: 'two' }),
			]),
			cases: [caseOf('A')],
			movedBack: ['src/helper.ts'],
			flagged: ['A'],
		},
	'a file moved back, case A never green and case B green before → only A flagged (per case)': {
		ledger: receiptsLedger([
			receiptOf({ name: 'A', kind: 'red' }),
			receiptOf({ name: 'B', kind: 'red' }),
			receiptOf({ name: 'B', kind: 'green', state: 'two' }),
		]),
		cases: [caseOf('A'), caseOf('B')],
		movedBack: ['src/helper.ts'],
		flagged: ['A'],
	},
	'a file moved back, case A green before only at a flagged green and case B green before unflagged → only A flagged':
		{
			ledger: receiptsLedger([
				receiptOf({ name: 'A', kind: 'red' }),
				receiptOf({ name: 'B', kind: 'red' }),
				receiptOf({ name: 'A', kind: 'green', state: 'two', flags: ['rollback'] }),
				receiptOf({ name: 'B', kind: 'green', state: 'two' }),
			]),
			cases: [caseOf('A'), caseOf('B')],
			movedBack: ['src/helper.ts'],
			flagged: ['A'],
		},
	'a file moved back, the case proven green for the first time → flagged': {
		ledger: receiptsLedger([receiptOf({ name: 'B', kind: 'red' })]),
		cases: [caseOf('B')],
		movedBack: ['src/helper.ts'],
		flagged: ['B'],
	},
	'a file moved back, one case green before and one green for the first time → flagged': {
		ledger: receiptsLedger([
			receiptOf({ name: 'A', kind: 'red' }),
			receiptOf({ name: 'A', kind: 'green', state: 'two' }),
			receiptOf({ name: 'B', kind: 'red', state: 'two' }),
		]),
		cases: [caseOf('A'), caseOf('B')],
		movedBack: ['src/helper.ts'],
		flagged: ['B'],
	},
	'a file moved back, only another case green before → flagged': {
		ledger: receiptsLedger([
			receiptOf({ name: 'A', kind: 'red' }),
			receiptOf({ name: 'A', kind: 'green', state: 'two' }),
			receiptOf({ name: 'B', kind: 'red', state: 'two' }),
		]),
		cases: [caseOf('B')],
		movedBack: ['src/helper.ts'],
		flagged: ['B'],
	},
	'a file moved back, the case only refused at an earlier green → flagged': {
		ledger: receiptsLedger([
			receiptOf({ name: 'B', kind: 'red' }),
			receiptOf({ name: 'B', kind: 'refused', state: 'two' }),
		]),
		cases: [caseOf('B')],
		movedBack: ['src/helper.ts'],
		flagged: ['B'],
	},
	'a file moved back, the same case name green before in another project → flagged': {
		ledger: receiptsLedger([
			receiptOf({ name: 'B', kind: 'red', project: 'browser' }),
			receiptOf({ name: 'B', kind: 'green', state: 'two', project: 'browser' }),
			receiptOf({ name: 'B', kind: 'red', state: 'two' }),
		]),
		cases: [caseOf('B')],
		movedBack: ['src/helper.ts'],
		flagged: ['B'],
	},
}

describe('rollbackCasesOf', () => {
	for (const [name, row] of Object.entries(ROLLBACK_GREEN_CASES))
		it(name, () => {
			expect(
				rollbackCasesOf({ ledger: row.ledger, cases: row.cases, movedBack: row.movedBack }).map(
					(testCase) => testCase.name,
				),
			).toEqual(row.flagged)
		})
})

describe('advancesState', () => {
	it.each<{ row: string; entry: TddEntry; advances: boolean }>([
		{ row: 'a green → advances', entry: receiptOf({ name: 'A', kind: 'green' }), advances: true },
		{
			row: 'a green flagged rollback → does not advance',
			entry: receiptOf({ name: 'A', kind: 'green', flags: ['rollback'] }),
			advances: false,
		},
		{
			row: 'a green flagged otherwise (red after green) → advances',
			entry: receiptOf({ name: 'A', kind: 'green', flags: ['red after green'] }),
			advances: true,
		},
		{
			row: 'a red → does not advance',
			entry: receiptOf({ name: 'A', kind: 'red' }),
			advances: false,
		},
		{
			row: 'a refused entry → does not advance',
			entry: receiptOf({ name: 'A', kind: 'refused' }),
			advances: false,
		},
		{
			row: 'a freeze → does not advance',
			entry: { kind: 'freeze', files: {}, at: '2026-11-01T12:00:00.000Z' },
			advances: false,
		},
	])('$row', ({ entry, advances }) => {
		expect(advancesState(entry)).toBe(advances)
	})
})

describe('readProductionState', () => {
	it('a production file changed, one of the base deleted, one new, one untouched → the changed, deleted and new ones, hashed; the hash is hashProduction, the base the one read with', () => {
		const packageJson = { name: 'demo' }
		const root = createScratchRepository({
			'package.json': `${JSON.stringify(packageJson)}\n`,
			'src/add.ts': 'export const ADD = 1\n',
			'src/gone.ts': 'export const GONE = 1\n',
			'src/kept.ts': 'export const KEPT = 1\n',
			'src/add.test.ts': "it('adds', () => {})\n",
		})
		const base = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
		writeFiles({
			root,
			files: {
				'src/add.ts': 'export const ADD = 2\n',
				'src/new.ts': 'export const NEW = 1\n',
				'src/add.test.ts': "it('adds two', () => {})\n",
			},
		})
		unlinkSync(join(root, 'src/gone.ts'))

		expect(
			readProductionState({ root, base, presence: presenceOf({ root, base }), packageJson }),
		).toEqual({
			hash: hashProduction({
				root,
				declaration: declarationOfManifest(packageJson),
				syncOutputs: readSyncOutputs(root),
			}),
			base,
			files: {
				'src/add.ts': hashText('export const ADD = 2\n'),
				'src/gone.ts': 'deleted',
				'src/new.ts': hashText('export const NEW = 1\n'),
			},
		})
	})
})

/** The package of the link and folder rows: a production file, and two skill folders a link may point at. */
const LINKED_PACKAGE = {
	'package.json': `${JSON.stringify({ name: 'demo' })}\n`,
	'src/add.ts': 'export const ADD = 1\n',
	'skills-source/dialecte/SKILL.md': '# dialecte\n',
	'skills-source/other/SKILL.md': '# other\n',
}

const PACKAGE_JSON = { name: 'demo' }

/** The refusal of the nested repository `src/nested`, its path written with or without its trailing slash. */
const NESTED_REFUSAL =
	/^src\/nested\/? is a folder git lists as one entry \(a nested repository\); tdd hashes files and links only: add it to \.git\/info\/exclude or remove it$/

/** Everything in the repository committed; HEAD's commit. */
function commitAll(root: string): string {
	git({ root, args: ['add', '-A'] })
	git({ root, args: ['commit', '-q', '-m', 'chore: base'] })
	return git({ root, args: ['rev-parse', 'HEAD'] }).trim()
}

/**
 * The production state read with `base` and `hashProduction`, in one call: whether they agree on the hash, or the
 * refusal each gives (a value that holds no `hash`).
 */
function stateAndHashOf(params: { root: string; base: string }) {
	const { root, base } = params
	const state = readProductionState({
		root,
		base,
		presence: presenceOf({ root, base }),
		packageJson: PACKAGE_JSON,
	})
	const hash = hashProduction({
		root,
		declaration: declarationOfManifest(PACKAGE_JSON),
		syncOutputs: readSyncOutputs(root),
	})
	return { state, hash }
}

describe(
	'readProductionState and hashProduction: links and folders',
	{
		timeout: SCRATCH_GIT_CASE_TIMEOUT,
	},
	() => {
		it('a production link to a folder, new since the base → hashed as its target text, never followed; hashProduction agrees', () => {
			const root = createScratchRepository(LINKED_PACKAGE)
			const base = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
			symlinkSync('../skills-source/dialecte', join(root, 'src/shared'))

			expect(
				outcomeOf(() => {
					const { state, hash } = stateAndHashOf({ root, base })
					return { state, sameHash: 'hash' in state && state.hash === hash }
				}),
			).toEqual({
				value: {
					state: {
						hash: expect.any(String),
						base,
						files: { 'src/shared': hashText('../skills-source/dialecte') },
					},
					sameHash: true,
				},
			})
		})

		it("a production link to a file, new since the base → hashed as its target text, never as the file's content", () => {
			const root = createScratchRepository(LINKED_PACKAGE)
			const base = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
			symlinkSync('add.ts', join(root, 'src/alias.ts'))

			expect(outcomeOf(() => stateAndHashOf({ root, base }))).toEqual({
				value: {
					state: { hash: expect.any(String), base, files: { 'src/alias.ts': hashText('add.ts') } },
					hash: expect.any(String),
				},
			})
		})

		it('an untracked nested repository among the production files → a refusal naming its path, from both; nothing hashed', () => {
			const root = createScratchRepository(LINKED_PACKAGE)
			const base = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
			initializeRepository({
				root: join(root, 'src/nested'),
				files: { 'index.ts': 'export {}\n' },
			})

			expect(outcomeOf(() => stateAndHashOf({ root, base }))).toEqual({
				value: {
					state: { refusal: expect.stringMatching(NESTED_REFUSAL) },
					hash: { refusal: expect.stringMatching(NESTED_REFUSAL) },
				},
			})
		})
	},
)

/** The string constant of `module` ending with `suffix`: a host path, read without naming the host. */
function pathConstantOf(params: { module: Record<string, unknown>; suffix: string }): string {
	const found = Object.values(params.module).find(
		(value): value is string => typeof value === 'string' && value.endsWith(params.suffix),
	)
	if (found === undefined)
		throw new Error(
			`no string constant ending in ${params.suffix}: the rows would name no real path`,
		)
	return found
}

/** The folder the station agent files are written to, the settings file of the same host, and its skills folder. */
const AGENTS_FOLDER = pathConstantOf({ module: stationAgentConstants, suffix: '/agents' })
const SETTINGS_FILE = `${dirname(AGENTS_FOLDER)}/settings.json`
const HOST_SKILLS_FOLDER = hostSkillsFolderOf(AGENTS_FOLDER)

/** The skills folder of the host whose agents folder is `agentsFolder`; throws when no host folder sits beside it. */
function hostSkillsFolderOf(agentsFolder: string): string {
	const found = Object.values(AGENT_SKILL_FOLDERS).find(
		(folder) => dirname(folder) === dirname(agentsFolder),
	)
	if (found === undefined) throw new Error(`no skills folder beside ${agentsFolder}`)
	return found
}

/** The first skills folder, for the rows of one folder. */
const [FIRST_SKILLS_FOLDER = ''] = Object.values(AGENT_SKILL_FOLDERS)

const SYNC_OUTPUT_CASES: Record<
	string,
	{
		folder: string
		manifest: Omit<SyncManifest, 'versions'>
		/** Written after the base, untracked. */
		untracked: Record<string, string>
		/** The untracked files that stay production, with their content. */
		production: Record<string, string>
	}
> = {
	'an untracked station agent file named dialecte-* the manifest lists, next to a listed one not named so → only the latter is production':
		{
			folder: HOST_SKILLS_FOLDER,
			manifest: { installed: [], stationAgents: ['dialecte-test-writer.md', 'my-helper.md'] },
			untracked: {
				[`${AGENTS_FOLDER}/dialecte-test-writer.md`]: '# test writer\n',
				[`${AGENTS_FOLDER}/my-helper.md`]: '# my helper\n',
			},
			production: { [`${AGENTS_FOLDER}/my-helper.md`]: '# my helper\n' },
		},
	'the settings file untracked, the manifest not recording it as created (control) → production': {
		folder: HOST_SKILLS_FOLDER,
		manifest: { installed: [] },
		untracked: { [SETTINGS_FILE]: '{}\n' },
		production: { [SETTINGS_FILE]: '{}\n' },
	},
	'an untracked skill the manifest lists, next to one it does not list in the same folder → only the unlisted one is production':
		{
			folder: FIRST_SKILLS_FOLDER,
			manifest: { installed: ['dialecte'] },
			untracked: {
				[`${FIRST_SKILLS_FOLDER}/dialecte/SKILL.md`]: '# dialecte\n',
				[`${FIRST_SKILLS_FOLDER}/mine/SKILL.md`]: '# mine\n',
			},
			production: { [`${FIRST_SKILLS_FOLDER}/mine/SKILL.md`]: '# mine\n' },
		},
}

/**
 * A package whose first skills folder's manifest lists `dialecte`, committed at the base, then `count` untracked files
 * of that skill written; the state and hash read with the counters armed: whether both left the files out (the hash
 * as before them), and the manifest reads and git processes the reading took.
 */
function countedSyncRead(count: number) {
	const root = createScratchRepository(LINKED_PACKAGE)
	writeManifest({ root, folder: FIRST_SKILLS_FOLDER, installed: ['dialecte'] })
	const base = commitAll(root)
	const before = hashProduction({
		root,
		declaration: declarationOfManifest(PACKAGE_JSON),
		syncOutputs: readSyncOutputs(root),
	})
	writeFiles({
		root,
		files: Object.fromEntries(
			Array.from({ length: count }, (_unused, index) => [
				`${FIRST_SKILLS_FOLDER}/dialecte/note-${index}.md`,
				`note ${index}\n`,
			]),
		),
	})
	counted.reads.length = 0
	spawned.count = 0
	counted.armed = true
	spawned.armed = true
	const outcome = outcomeOf(() => stateAndHashOf({ root, base }))
	counted.armed = false
	spawned.armed = false
	return {
		leftOut: isDeepStrictEqual(outcome, {
			value: { state: { hash: before, base, files: {} }, hash: before },
		}),
		manifestReads: counted.reads.filter((path) => path.endsWith(MANIFEST_FILE)).length,
		spawns: spawned.count,
	}
}

describe(
	'readProductionState and hashProduction: the outputs of a skills sync',
	{
		timeout: SCRATCH_GIT_CASE_TIMEOUT,
	},
	() => {
		for (const [index, folder] of Object.values(AGENT_SKILL_FOLDERS).entries())
			it(`an untracked link a sync wrote in host skills folder ${index + 1}, its manifest listing it → not production: no file of the state, the hash as before the link`, () => {
				const root = createScratchRepository(LINKED_PACKAGE)
				writeManifest({ root, folder, installed: ['dialecte'] })
				const base = commitAll(root)
				const before = hashProduction({
					root,
					declaration: declarationOfManifest(PACKAGE_JSON),
					syncOutputs: readSyncOutputs(root),
				})
				const depth = folder.split('/').length
				symlinkSync(`${'../'.repeat(depth)}skills-source/dialecte`, join(root, folder, 'dialecte'))

				expect(outcomeOf(() => stateAndHashOf({ root, base }))).toEqual({
					value: { state: { hash: before, base, files: {} }, hash: before },
				})
			})

		it('a manifest planted outside the host folders, listing an untracked link → hides nothing: the link is production, hashed as its text', () => {
			const root = createScratchRepository(LINKED_PACKAGE)
			writeManifest({ root, folder: 'src', installed: ['plugin'] })
			const base = commitAll(root)
			symlinkSync('../skills-source/other', join(root, 'src/plugin'))

			expect(outcomeOf(() => stateAndHashOf({ root, base }))).toEqual({
				value: {
					state: {
						hash: expect.any(String),
						base,
						files: { 'src/plugin': hashText('../skills-source/other') },
					},
					hash: expect.any(String),
				},
			})
		})

		it('a tracked link in a host skills folder its manifest lists, changed since the base → production: a tracked path is never left out', () => {
			const [folder = ''] = Object.values(AGENT_SKILL_FOLDERS)
			const root = createScratchRepository(LINKED_PACKAGE)
			writeManifest({ root, folder, installed: ['dialecte'] })
			const up = '../'.repeat(folder.split('/').length)
			symlinkSync(`${up}skills-source/dialecte`, join(root, folder, 'dialecte'))
			const base = commitAll(root)
			unlinkSync(join(root, folder, 'dialecte'))
			symlinkSync(`${up}skills-source/other`, join(root, folder, 'dialecte'))

			expect(outcomeOf(() => stateAndHashOf({ root, base }))).toEqual({
				value: {
					state: {
						hash: expect.any(String),
						base,
						files: { [`${folder}/dialecte`]: hashText(`${up}skills-source/other`) },
					},
					hash: expect.any(String),
				},
			})
		})

		it('the settings file untracked, an earlier sync’s manifest recording it as created → production', () => {
			const root = createScratchRepository(LINKED_PACKAGE)
			// written as it is: a field a sync no longer records stays in the file
			writeFiles({
				root,
				files: {
					[`${HOST_SKILLS_FOLDER}/${MANIFEST_FILE}`]: '{"installed":[],"settingsCreated":true}',
				},
			})
			const base = commitAll(root)
			writeFiles({ root, files: { [SETTINGS_FILE]: '{}\n' } })

			expect(outcomeOf(() => stateAndHashOf({ root, base }))).toEqual({
				value: {
					state: {
						hash: expect.any(String),
						base,
						files: { [SETTINGS_FILE]: hashText('{}\n') },
					},
					hash: expect.any(String),
				},
			})
		})

		for (const [title, testCase] of Object.entries(SYNC_OUTPUT_CASES))
			it(title, () => {
				const root = createScratchRepository(LINKED_PACKAGE)
				mkdirSync(join(root, testCase.folder), { recursive: true })
				writeSyncManifest({ folder: join(root, testCase.folder), manifest: testCase.manifest })
				const base = commitAll(root)
				const before = hashProduction({
					root,
					declaration: declarationOfManifest(PACKAGE_JSON),
					syncOutputs: readSyncOutputs(root),
				})
				writeFiles({ root, files: testCase.untracked })
				const files = Object.fromEntries(
					Object.entries(testCase.production).map(([file, text]) => [file, hashText(text)]),
				)
				const hash = Object.keys(files).length === 0 ? before : expect.any(String)

				expect(outcomeOf(() => stateAndHashOf({ root, base }))).toEqual({
					value: { state: { hash, base, files }, hash },
				})
			})

		it('the sync outputs read once per run: one untracked skill file or six → both left out, the same manifest reads (at least one) and the same git processes', () => {
			expect(
				[countedSyncRead(1), countedSyncRead(6)].map((run, _index, [few]) => ({
					leftOut: run.leftOut,
					readsManifest: run.manifestReads > 0,
					sameManifestReads: run.manifestReads === few?.manifestReads,
					sameSpawns: run.spawns === few?.spawns,
				})),
			).toEqual([
				{ leftOut: true, readsManifest: true, sameManifestReads: true, sameSpawns: true },
				{ leftOut: true, readsManifest: true, sameManifestReads: true, sameSpawns: true },
			])
		})
	},
)
