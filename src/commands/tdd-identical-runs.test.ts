/**
 * The note of an accept of another version and the route it names, and two identical runs of a verb answering the
 * same side. One exception stands, pinned by `tdd-rollback-uncounted.test.ts`: a green taken with a file put back.
 */
import {
	LOT_ACCEPT_REASON,
	LOT_BUGGY,
	LOT_DONE,
	LOT_DOUBLE_CALL,
	LOT_DOUBLE_CASE,
	LOT_FILE_TEST,
	LOT_NEGATIVE_CALL,
	LOT_PRODUCTION,
	LOT_SUM_CALL,
} from '../../test/accept-standing-lot.constants.ts'
import {
	addTestOf,
	caseHashNoteOf,
	laneRouteOf,
	lineOf,
	otherVersionLot,
	personRouteOf,
} from '../../test/accept-standing-lot.ts'
import { tddIn } from '../../test/carry-tdd-workspace.ts'
import { TDD_NOW } from '../../test/carry-workspace.constants.ts'
import { verbTwice, wordOf } from '../../test/identical-runs.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import {
	acceptOnEvidence,
	createLotVitestPackage,
	reviseInStation,
} from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readAcceptLines } from '../lib/tdd/accept-evidence.ts'
import { acceptStandingNoteOf } from '../lib/tdd/accept-standing.ts'
import { readCaseHashes } from '../lib/tdd/tdd-state.ts'
import { runTdd } from './tdd.ts'

import { describe, expect, it } from 'vitest'

import type { RunLot } from '../../test/identical-runs.types.ts'

describe('the note of an accept of another version', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('names tdd red, then the lane accept, then the person accept', () => {
		const note = acceptStandingNoteOf({
			standing: 'other-version',
			testCase: { file: LOT_FILE_TEST, name: 'a case', project: '' },
			lot: 'a-lot',
		})
		const laneRoute = laneRouteOf(`${LOT_FILE_TEST}::a case`)

		expect(note ?? '').toContain(
			`tdd red ${LOT_FILE_TEST} says it passes on the lot base, ${laneRoute};`,
		)
		expect(note?.indexOf('--by')).toBeGreaterThan(note?.indexOf(`, ${laneRoute};`) ?? -1)
	})

	it('tdd red refuses the case with the lane accept; followed, the case is accepted at its new version', async () => {
		const lot = await otherVersionLot()
		const refused = await runTdd({ cwd: lot.worktree, argv: ['red'], now: () => TDD_NOW })

		await lotCommand({
			cwd: lot.worktree,
			argv: ['accept', LOT_DOUBLE_CASE, LOT_ACCEPT_REASON],
			now: TDD_NOW,
		})
		const followed = await tddIn({ cwd: lot.worktree, argv: ['red'] })

		const line = lineOf(refused.output)
		expect(line).toContain(`says it passes on the lot base, ${laneRouteOf(LOT_DOUBLE_CASE)};`)
		expect(line).toContain(
			caseHashNoteOf({ lot, label: LOT_DOUBLE_CASE, standing: 'other-version' }),
		)
		expect(line).toContain(personRouteOf({ lot, label: LOT_DOUBLE_CASE }))
		const listing = await readCaseHashes({ root: lot.worktree })
		const hash = 'hashes' in listing ? listing.hashes.get(LOT_DOUBLE_CASE)?.caseHash : undefined
		const atNewHash = readAcceptLines({ lotFolder: lot.lotFolder, package: '' }).filter(
			(each) => each.kind === 'accept' && each.caseHash === hash,
		)
		expect({ word: lineOf(followed.output).split(' ')[0], atNewHash: atNewHash.length }).toEqual({
			word: 'accepted',
			atNewHash: 1,
		})
	})
})

const ONE = 'one plus two → three'
const TWO = 'two plus two → four'
const NEGATIVE = 'minus one plus two → one'

const ONE_EDITED = "\tit('one plus two → three', () => { expect(add(1, 2)).toEqual(3) })"
/** Passes against the buggy production, where the negative call fails. */
const NEGATIVE_PASSING = "\tit('minus one plus two → one', () => { expect(add(-1, 2)).toBe(3) })"
const CALLS_NOTHING = "\tit('three minus one → two', () => { expect(sub(3, 1)).toBe(2) })"
const HOOK_FAILS_ON_BASE = [
	"import { add } from './add.ts'",
	"import { beforeAll, describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tbeforeAll(() => { if (add(-1, 2) !== 1) throw new Error('no setup') })",
	LOT_SUM_CALL,
	LOT_NEGATIVE_CALL,
	'})',
	'',
].join('\n')

/** A lot whose base holds `production` and the sum case; its worktree then holds `calls`. */
async function addLot(params: { calls: string[]; production?: string }) {
	const { calls, production = LOT_DONE } = params
	const made = createLotVitestPackage({
		files: { [LOT_PRODUCTION]: production, [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL]) },
	})
	writeFiles({ root: made.root, files: { [LOT_FILE_TEST]: addTestOf(calls) } })
	return made
}

async function rootOf(params: { calls: string[]; production?: string }): Promise<string> {
	return (await addLot(params)).root
}

function redIn(root: string) {
	return runTdd({ cwd: root, argv: ['red'], now: () => TDD_NOW })
}

/** The negative case alone beside the sum, against the buggy production: an assertion red. */
const NEGATIVE_RED = { calls: [LOT_SUM_CALL, LOT_NEGATIVE_CALL], production: LOT_BUGGY }

const PROOFS: { row: string; word: string; title: string; lot: RunLot }[] = [
	{ row: 'an assertion red', word: 'red', title: NEGATIVE, lot: () => rootOf(NEGATIVE_RED) },
	{
		row: 'a case the file already held',
		word: 'unchanged',
		title: ONE,
		lot: () => rootOf(NEGATIVE_RED),
	},
	{
		row: 'an accepted case',
		word: 'accepted',
		title: TWO,
		lot: async () => {
			const root = await rootOf({ calls: [LOT_SUM_CALL, LOT_DOUBLE_CALL] })
			await redIn(root)
			await acceptOnEvidence({
				root,
				testCase: LOT_DOUBLE_CASE,
				reason: LOT_ACCEPT_REASON,
				now: TDD_NOW,
			})
			return root
		},
	},
	{
		row: 'a revised case',
		word: 'revised',
		title: ONE,
		lot: async () => {
			const { root, lot } = await addLot({ calls: [ONE_EDITED] })
			const entry = { case: `${LOT_FILE_TEST}::add > ${ONE}`, reason: LOT_ACCEPT_REASON }
			await reviseInStation({ root, lot, entries: [entry] })
			return root
		},
	},
]

describe('tdd red twice over a proof', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each(PROOFS)('$row → the case keeps its side', async ({ word, title, lot }) => {
		const root = await lot()

		const [first, second] = await verbTwice({ root, verb: 'red', title })

		expect({
			first: wordOf(first),
			kept: [word, 'kept'].includes(wordOf(second)),
			sameExit: first.exitCode === second.exitCode,
		}).toEqual({ first: word, kept: true, sameExit: true })
	})
})

const REFUSALS: { row: string; says: string; title: string; lot: RunLot }[] = [
	{
		row: 'a pass on the lot base',
		says: 'passes on the lot base',
		title: TWO,
		lot: () => rootOf({ calls: [LOT_SUM_CALL, LOT_DOUBLE_CALL] }),
	},
	{
		row: 'a pass written after the code',
		says: 'written after the code',
		title: NEGATIVE,
		lot: async () => {
			const root = await rootOf(NEGATIVE_RED)
			writeFiles({ root, files: { [LOT_PRODUCTION]: LOT_DONE } })
			return root
		},
	},
	{
		row: 'a base that cannot judge',
		says: 'the lot base cannot judge it',
		title: NEGATIVE,
		lot: async () => {
			const root = await rootOf(NEGATIVE_RED)
			writeFiles({
				root,
				files: { [LOT_PRODUCTION]: LOT_DONE, [LOT_FILE_TEST]: HOOK_FAILS_ON_BASE },
			})
			return root
		},
	},
	{
		row: 'a pass where no lot base resolves',
		says: 'proves nothing yet',
		title: TWO,
		lot: async () => {
			const root = createVitestPackage({
				files: { [LOT_PRODUCTION]: LOT_DONE, [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL]) },
			})
			writeFiles({
				root,
				files: { [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL, LOT_DOUBLE_CALL]) },
			})
			// no branch of the base's name: the run resolves no lot base
			git({ root, args: ['branch', '-m', 'work'] })
			return root
		},
	},
	{
		row: 'a failure that is no red kind',
		says: 'sub is not defined',
		title: 'three minus one → two',
		lot: () => rootOf({ calls: [LOT_SUM_CALL, CALLS_NOTHING] }),
	},
	{
		row: 'a red whose test changed and passes',
		says: 'changed since its receipt and it passes',
		title: NEGATIVE,
		lot: async () => {
			const root = await rootOf(NEGATIVE_RED)
			await redIn(root)
			writeFiles({
				root,
				files: { [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL, NEGATIVE_PASSING]) },
			})
			return root
		},
	},
]

describe('tdd red twice over a refusal', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each(REFUSALS)('$row → the same line and exit', async ({ says, title, lot }) => {
		const root = await lot()

		const [first, second] = await verbTwice({ root, verb: 'red', title })

		expect(second).toEqual(first)
		expect(first.line).toMatch(new RegExp(`^refused .*${says}`))
	})
})

describe('tdd green twice', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each([
		{ row: 'a proven red, the code written', production: LOT_DONE, word: 'green' },
		{ row: 'a proven red, the code not written', production: LOT_BUGGY, word: 'refused' },
	])('$row → the case keeps its side', async ({ production, word }) => {
		const root = await rootOf(NEGATIVE_RED)
		await redIn(root)
		writeFiles({ root, files: { [LOT_PRODUCTION]: production } })

		const [first, second] = await verbTwice({ root, verb: 'green', title: NEGATIVE })

		expect({
			first: wordOf(first),
			kept: [word, 'kept'].includes(wordOf(second)),
			sameExit: first.exitCode === second.exitCode,
		}).toEqual({ first: word, kept: true, sameExit: true })
	})
})
