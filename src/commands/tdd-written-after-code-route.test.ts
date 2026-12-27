/**
 * The line of a case refused as written after the code names, in a lot, the accept a person signs from the main
 * checkout; the recorded reason does not change. No such route outside a lot, on another verdict of the lot base, or
 * for a case holding a red that was rolled back (the accept is refused there), and never twice on one line.
 */
import { rmSync } from 'node:fs'
import { basename, join } from 'node:path'

import {
	LOT_BUGGY,
	LOT_DONE,
	LOT_DOUBLE_CASE,
	LOT_FILE_TEST,
	LOT_NEGATIVE_CALL,
	LOT_NEGATIVE_CASE,
	LOT_PERSON,
	LOT_PRODUCTION,
	LOT_SUM_CALL,
} from '../../test/accept-standing-lot.constants.ts'
import {
	addTestOf,
	afterCodeLot,
	existingBehaviourLot,
	lineOf,
	otherVersionFailingOnBaseLot,
} from '../../test/accept-standing-lot.ts'
import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RebuiltLot } from '../../test/carry-tdd-workspace.types.ts'
import type { TddReceipt } from '../lib/tdd/tdd.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const VERDICT = 'it ran green and fails on the lot base: written after the code'
const ROUTE_HEAD = 'from the main checkout: dialecte lot accept'
const PERSON_ROUTE_MARK = 'a person accepts it'
const REASON_SLOT = '"<reason>"'
const WHO_SLOT = '<who>'

/** What the line ends with in a lot. */
function routeNote(params: { testCase: string; lot: string }): string {
	return `in a test-writer station (dialecte lot station ${params.lot} start test-writer --step <n>) run dialecte lot revised '${params.testCase}' ${REASON_SLOT}, then dialecte tdd red judges it on the lot base; else, with no red of it in a review round, ${PERSON_ROUTE_MARK} ${ROUTE_HEAD} '${params.testCase}' ${REASON_SLOT} --by ${WHO_SLOT} --lot ${params.lot}`
}

/** The receipts of the case in the worktree's ledger, oldest first. */
function receiptsOf(root: string, label: string): TddReceipt[] {
	const ledger = readLedger(root)
	if ('failure' in ledger) return []
	return ledger.entries.filter(
		(entry): entry is TddReceipt =>
			entry.kind !== 'freeze' && `${entry.file}::${entry.name}` === label,
	)
}

/** `tdd red` in a lot whose new negative case was written after the code. */
async function refusedRed(): Promise<{ lot: RebuiltLot; exitCode: number; line: string }> {
	const lot = await afterCodeLot()
	const red = await tddIn({ cwd: lot.worktree, argv: ['red'] })

	return { lot, exitCode: red.exitCode, line: lineOf(red.output, LOT_NEGATIVE_CASE) }
}

const TWICE = 'src/dataflow/twice.ts'
const TWICE_FILE = 'src/dataflow/twice.test.ts'
const HELPER = 'src/dataflow/helper.ts'
const OTHER = 'src/dataflow/other.ts'
const TWICE_STUB =
	"export function twice(value: number): number {\n\tthrow new Error('not implemented: twice')\n}\n"
const TWICE_HELPED =
	"import { double } from './helper.ts'\n\nexport function twice(value: number): number {\n\treturn double(value)\n}\n"
const TWICE_INLINE = 'export function twice(value: number): number {\n\treturn value * 2\n}\n'
const HELPER_CODE = 'export function double(value: number): number {\n\treturn value * 2\n}\n'
const TWICE_TEST = [
	"import { twice } from './twice.ts'",
	"import { expect, it } from 'vitest'",
	"it('twice two', () => { expect(twice(2)).toBe(4) })",
	'',
].join('\n')

/**
 * A lot whose negative case has one red, flagged `rollback`: a file a green added is taken back while another is new.
 * The code is then written.
 */
async function rolledBackRedLot(): Promise<RebuiltLot> {
	const lot = await rebuiltLot({
		committed: { [LOT_PRODUCTION]: LOT_BUGGY, [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL]) },
		source: { canned: true },
		rebuilt: { [TWICE]: TWICE_STUB, [TWICE_FILE]: TWICE_TEST },
		from: false,
	})
	const root = lot.worktree
	await tddIn({ cwd: root, argv: ['red', TWICE_FILE] })
	writeFiles({ root, files: { [TWICE]: TWICE_HELPED, [HELPER]: HELPER_CODE } })
	await tddIn({ cwd: root, argv: ['green', TWICE_FILE] })
	rmSync(join(root, HELPER))
	writeFiles({
		root,
		files: {
			[TWICE]: TWICE_INLINE,
			[OTHER]: 'export const OTHER = 1\n',
			[LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL, LOT_NEGATIVE_CALL]),
		},
	})
	await tddIn({ cwd: root, argv: ['red', LOT_FILE_TEST] })
	writeFiles({ root, files: { [LOT_PRODUCTION]: LOT_DONE } })

	return lot
}

/** The same code and case as `afterCodeLot`, in a package that is no lot. */
async function plainAfterCode(): Promise<{ cwd: string; label: string }> {
	const cwd = createVitestPackage({
		files: { [LOT_PRODUCTION]: LOT_BUGGY, [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL]) },
	})
	writeFiles({
		root: cwd,
		files: {
			[LOT_PRODUCTION]: LOT_DONE,
			[LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL, LOT_NEGATIVE_CALL]),
		},
	})

	return { cwd, label: LOT_NEGATIVE_CASE }
}

async function passingOnBase(): Promise<{ cwd: string; label: string }> {
	const lot = await existingBehaviourLot()

	return { cwd: lot.worktree, label: LOT_DOUBLE_CASE }
}

const NEW_FILE_TEST = 'src/dataflow/triple.test.ts'

/** A new case importing a module the lot adds: the lot base cannot run it. */
async function baseCannotRun(): Promise<{ cwd: string; label: string }> {
	const lot = await rebuiltLot({
		committed: { [LOT_PRODUCTION]: LOT_DONE, [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL]) },
		source: { canned: true },
		rebuilt: {
			'src/dataflow/triple.ts':
				'export function triple(value: number): number {\n\treturn value * 3\n}\n',
			[NEW_FILE_TEST]: [
				"import { triple } from './triple.ts'",
				"import { expect, it } from 'vitest'",
				"it('triple two', () => { expect(triple(2)).toBe(6) })",
				'',
			].join('\n'),
		},
		from: false,
	})

	return { cwd: lot.worktree, label: `${NEW_FILE_TEST}::triple two` }
}

type NoRouteRow = {
	arrange: () => Promise<{ cwd: string; label: string }>
	/** What the case's line holds, so the row is about the verdict it names. */
	holds: string
}

const NO_ROUTE_ROWS: [string, NoRouteRow][] = [
	// guard
	[
		'outside a lot → written after the code, no person route',
		{ arrange: plainAfterCode, holds: VERDICT },
	],
	// guard
	[
		'a case that passes on the base → no person route',
		{ arrange: passingOnBase, holds: 'passes on the lot base' },
	],
	// guard
	[
		'a case the base cannot run → no person route',
		{ arrange: baseCannotRun, holds: 'the lot base cannot judge it' },
	],
]

describe('tdd red on a case written after the code', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('in a lot → the line ends with the accept a person signs; the recorded reason is the verdict alone', async () => {
		const { lot, exitCode, line } = await refusedRed()
		const note = routeNote({ testCase: LOT_NEGATIVE_CASE, lot: basename(lot.lotFolder) })

		expect({
			exitCode,
			line,
			reason: receiptsOf(lot.worktree, LOT_NEGATIVE_CASE).at(-1)?.reason,
		}).toEqual({
			exitCode: 1,
			line: `refused  ${LOT_NEGATIVE_CASE}  ${VERDICT}  ${note}`,
			reason: VERDICT,
		})
	})

	it('the printed route followed from the main checkout → the next red accepts the case', async () => {
		const { lot, line } = await refusedRed()
		const [, testCase = '', name = ''] =
			/lot accept '([^']+)' "<reason>" --by <who> --lot (\S+)$/.exec(line) ?? []

		expect([testCase, name]).toEqual([LOT_NEGATIVE_CASE, basename(lot.lotFolder)])
		const accepted = await lotCommand({
			cwd: lot.start.repository,
			argv: ['accept', testCase, 'the sum of a negative', '--by', LOT_PERSON, '--lot', name],
		})
		const red = await tddIn({ cwd: lot.worktree, argv: ['red'] })

		expect({
			exits: [accepted.exitCode, red.exitCode],
			label: lineOf(red.output, LOT_NEGATIVE_CASE).split(' ')[0],
		}).toEqual({ exits: [0, 0], label: 'accepted' })
	})

	// guard
	it('its only red flagged rollback → the verdict alone, no person route', async () => {
		const lot = await rolledBackRedLot()

		const red = await tddIn({ cwd: lot.worktree, argv: ['red', LOT_FILE_TEST] })
		const line = lineOf(red.output, LOT_NEGATIVE_CASE)
		const [before, last] = receiptsOf(lot.worktree, LOT_NEGATIVE_CASE).slice(-2)

		expect({
			before: [before?.kind, before?.flags],
			last: [last?.kind, last?.reason],
			verdict: line.includes(VERDICT),
			route: line.includes(PERSON_ROUTE_MARK),
		}).toEqual({
			before: ['red', expect.arrayContaining(['rollback'])],
			last: ['refused', VERDICT],
			verdict: true,
			route: false,
		})
	})

	it.each(NO_ROUTE_ROWS)('%s', async (_title, { arrange, holds }) => {
		const { cwd, label } = await arrange()

		const red = await tddIn({ cwd, argv: ['red'] })
		const line = lineOf(red.output, label)

		expect({ holds: line.includes(holds), route: line.includes(PERSON_ROUTE_MARK) }).toEqual({
			holds: true,
			route: false,
		})
	})

	// guard
	it('an accept of another version of the case → the person route once on the line', async () => {
		const lot = await otherVersionFailingOnBaseLot()

		const red = await tddIn({ cwd: lot.worktree, argv: ['red'] })
		const line = lineOf(red.output, LOT_NEGATIVE_CASE)

		expect({
			verdict: line.includes(VERDICT),
			routes: line.split(ROUTE_HEAD).length - 1,
		}).toEqual({ verdict: true, routes: 1 })
	})
})
