/** The re-judge of a lot's base-evidence cases after its base moved: its cases, its holds answer and its plan. */
import { readFileSync } from 'node:fs'

import {
	ADD_FILE,
	ADD_TEST,
	ADD_TEST_FILES,
	ADDING,
	ADDS,
	ADDS_IN_UNIT,
	LOST_PASS,
	LOST_PASS_OLDER_ACCEPT,
	LOST_REVISED_PASS,
	OTHER_FILE,
	PASSES_ON_LOT_BASE_TEXT,
	SUBTRACTING,
	SUMS,
	TWO_TEST_FILES,
	UNIT_PROJECT_FILES,
	UNRELATED_MOVE,
	WRITTEN_AFTER_CODE_TEXT,
} from '../../../test/base-rejudge-lot.constants.ts'
import { baseRejudgeLot, countingObserver } from '../../../test/base-rejudge-lot.ts'
import { git } from '../../../test/scratch-repository.ts'
import { rejudgeBaseEvidence } from './base-rejudge.ts'
import { hashTestCode, ledgerPath } from './tdd-files.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RejudgeScenario } from '../../../test/base-rejudge-lot.types.ts'
import type { BaseRunBound } from './base-red.types.ts'
import type { BaseRejudge } from './base-rejudge.types.ts'

// the lots stub XDG_STATE_HOME and git's config into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-12-01T10:00:00.000Z')
const PASSED_VERDICT = [{ case: ADDS, reason: PASSES_ON_LOT_BASE_TEXT }]
const AFTER_CODE_ENTRY = { kind: 'refused', reason: WRITTEN_AFTER_CODE_TEXT, onLotBase: true }
const KEPT_CASE = {
	case: ADDS,
	shape: 'ran green',
	was: 'passes',
	now: 'passes',
	planned: false,
}
const LOST_CASE = { case: ADDS, shape: 'ran green', was: 'passes', now: 'fails', planned: true }

type Row = {
	row: string
	scenario: RejudgeScenario
	bound?: BaseRunBound
	/** The runner starts the observer is told of, where the row is about them. */
	starts?: number
	/** What the row's planned entry records beside its verdict, where the row is about it. */
	recorded?: { headProduction: boolean; message: boolean }
	expected: { cases: object[]; holds: boolean; planned: object[] }
}

/** The answer as the rows compare it: the cases by their label, each planned entry's verdict alone. */
function summaryOf(answer: BaseRejudge) {
	if ('refused' in answer) return answer
	return {
		cases: [...answer.cases].sort((left, right) => left.case.localeCompare(right.case)),
		holds: answer.holds,
		planned: (answer.planned?.entries ?? []).map(({ kind, reason, onLotBase, flags }) => ({
			kind,
			reason,
			onLotBase,
			flags,
		})),
	}
}

/** What the plan records beside the verdicts, against the fixture's `main`, test file and production. */
function recordedOf(params: { root: string; answer: BaseRejudge }) {
	const { root, answer } = params
	if ('refused' in answer || !answer.planned) return answer
	const main = git({ root, args: ['rev-parse', 'main'] }).trim()
	const testFileHash = hashTestCode({ root, file: ADD_TEST })
	const { production, entries } = answer.planned
	return {
		baseIsMain: answer.base === main,
		productionBaseIsMain: production.base === main,
		namesProductionFile: Object.keys(production.files).includes(OTHER_FILE),
		entries: entries.map((entry) => ({
			at: entry.at,
			testFileHashIsNow: entry.testFileHash === testFileHash,
			headProduction: entry.productionHash === production.hash,
			message: typeof entry.message === 'string',
		})),
	}
}

/** The same, as a row states it. */
function recordedExpected(recorded: { headProduction: boolean; message: boolean }) {
	return {
		baseIsMain: true,
		productionBaseIsMain: true,
		namesProductionFile: true,
		entries: [{ at: NOW.toISOString(), testFileHashIsNow: true, ...recorded }],
	}
}

/** The summary, with what the plan records where the row is about it. */
function viewOf(params: { root: string; row: Row; answer: BaseRejudge }) {
	const { root, row, answer } = params
	return { ...summaryOf(answer), ...(row.recorded && { recorded: recordedOf({ root, answer }) }) }
}

describe('rejudgeBaseEvidence', function () {
	it.each<Row>([
		{
			row: 'J1 a base-accepted pass, the base moved without touching its production: passes, nothing planned, holds',
			scenario: { ...LOST_PASS, moved: UNRELATED_MOVE },
			expected: { cases: [KEPT_CASE], holds: true, planned: [] },
		},
		{
			row: 'J2 a base-accepted pass, the base moved so that it fails: written after the code planned, does not hold',
			scenario: LOST_PASS,
			recorded: { headProduction: true, message: false },
			expected: { cases: [LOST_CASE], holds: false, planned: [AFTER_CODE_ENTRY] },
		},
		{
			row: 'J3 written after the code, the base moved to hold the behaviour: a pass planned, holds',
			scenario: {
				add: SUBTRACTING,
				branch: ADD_TEST_FILES,
				moved: { [ADD_FILE]: ADDING },
				verdicts: [{ case: ADDS, reason: WRITTEN_AFTER_CODE_TEXT }],
			},
			expected: {
				cases: [{ case: ADDS, shape: 'ran green', was: 'fails', now: 'passes', planned: true }],
				holds: true,
				planned: [{ kind: 'refused', reason: PASSES_ON_LOT_BASE_TEXT, onLotBase: true }],
			},
		},
		{
			row: 'J4 two cases in two files: one runner start, one batch',
			scenario: {
				branch: TWO_TEST_FILES,
				moved: UNRELATED_MOVE,
				verdicts: [...PASSED_VERDICT, { case: SUMS, reason: PASSES_ON_LOT_BASE_TEXT }],
			},
			starts: 1,
			expected: { cases: [KEPT_CASE, { ...KEPT_CASE, case: SUMS }], holds: true, planned: [] },
		},
		{
			row: 'J5 a base-accepted pass, a bound of 1 ms: not judged, nothing planned, does not hold',
			scenario: { ...LOST_PASS, moved: UNRELATED_MOVE },
			bound: { floorMs: 1, multiple: 1, capMs: 1 },
			expected: { cases: [{ ...KEPT_CASE, now: 'not judged' }], holds: false, planned: [] },
		},
		{
			row: 'J6 no base-evidence case: no case, holds, no runner start',
			scenario: { branch: ADD_TEST_FILES, moved: UNRELATED_MOVE },
			starts: 0,
			expected: { cases: [], holds: true, planned: [] },
		},
		{
			row: 'J7 a revised case with a base accept, the base moved so that it fails: a red planned, holds by that red',
			scenario: LOST_REVISED_PASS,
			recorded: { headProduction: false, message: true },
			expected: {
				cases: [{ ...LOST_CASE, shape: 'revised' }],
				holds: true,
				planned: [{ kind: 'red', flags: ['red on base'] }],
			},
		},
		{
			row: "J9 a base-accepted pass in a vitest project the base's config lacks: not judged, does not hold",
			scenario: {
				branch: UNIT_PROJECT_FILES,
				moved: UNRELATED_MOVE,
				verdicts: [{ case: ADDS_IN_UNIT, reason: PASSES_ON_LOT_BASE_TEXT }],
				accepts: [{ case: ADDS_IN_UNIT, evidence: 'base' }],
			},
			expected: {
				cases: [{ ...KEPT_CASE, case: ADDS_IN_UNIT, now: 'not judged' }],
				holds: false,
				planned: [],
			},
		},
		{
			row: 'J10 a lost pass on a case accepted by a person alone: planned, holds',
			scenario: { ...LOST_PASS, accepts: [{ case: ADDS, evidence: 'person' }] },
			expected: { cases: [LOST_CASE], holds: true, planned: [AFTER_CODE_ENTRY] },
		},
		{
			row: 'J11 a base accept then a round accept, the base moved so that it fails: planned, holds by the round',
			scenario: {
				...LOST_PASS,
				accepts: [
					{ case: ADDS, evidence: 'base' },
					{ case: ADDS, evidence: 'round-1' },
				],
			},
			expected: { cases: [LOST_CASE], holds: true, planned: [AFTER_CODE_ENTRY] },
		},
		{
			row: 'J12 a base accept then a person accept, the base moved so that it fails: holds by the person',
			scenario: {
				...LOST_PASS,
				accepts: [
					{ case: ADDS, evidence: 'base' },
					{ case: ADDS, evidence: 'person' },
				],
			},
			expected: { cases: [LOST_CASE], holds: true, planned: [AFTER_CODE_ENTRY] },
		},
		{
			row: 'J13 a lost pass whose accept line stays with no lot-file entry: planned, holds',
			scenario: { ...LOST_PASS, declared: [] },
			expected: { cases: [LOST_CASE], holds: true, planned: [AFTER_CODE_ENTRY] },
		},
		{
			row: 'J14 a marked pass, a later red, that red retired: the case is run again, does not hold',
			scenario: { ...LOST_PASS, retiredRed: ADDS },
			expected: { cases: [LOST_CASE], holds: false, planned: [AFTER_CODE_ENTRY] },
		},
		{
			row: 'J15 a lost pass accepted on base at an older case hash: planned, does not hold',
			scenario: LOST_PASS_OLDER_ACCEPT,
			expected: { cases: [LOST_CASE], holds: false, planned: [AFTER_CODE_ENTRY] },
		},
		{
			row: 'J16 the same accept at an older case hash, a bound of 1 ms: not judged, does not hold',
			scenario: { ...LOST_PASS_OLDER_ACCEPT, moved: UNRELATED_MOVE },
			bound: { floorMs: 1, multiple: 1, capMs: 1 },
			expected: { cases: [{ ...KEPT_CASE, now: 'not judged' }], holds: false, planned: [] },
		},
		{
			row: 'J17 a lost pass accepted by a person at an older case hash: no evidence at the hash now, does not hold',
			scenario: { ...LOST_PASS, accepts: [{ case: ADDS, evidence: 'person', atOlderHash: true }] },
			expected: { cases: [LOST_CASE], holds: false, planned: [AFTER_CODE_ENTRY] },
		},
		{
			row: 'J18 a lost pass with a lot-file entry and no accept line: planned, holds',
			scenario: { ...LOST_PASS, accepts: [], declared: [ADDS] },
			expected: { cases: [LOST_CASE], holds: true, planned: [AFTER_CODE_ENTRY] },
		},
	])('$row', { timeout: 60_000 }, async function (row) {
		const root = await baseRejudgeLot(row.scenario)
		const ledger = readLedgerBytes(root)
		const { observer, starts } = countingObserver()

		const answer = await rejudgeBaseEvidence({
			root,
			now: () => NOW,
			observer,
			...(row.bound && { bound: row.bound }),
		})

		expect({
			...viewOf({ root, row, answer }),
			...(row.starts !== undefined && { starts: starts() }),
			ledgerUnchanged: readLedgerBytes(root) === ledger,
		}).toEqual({
			...row.expected,
			...(row.recorded && { recorded: recordedExpected(row.recorded) }),
			...(row.starts !== undefined && { starts: row.starts }),
			ledgerUnchanged: true,
		})
	})
})

/** The ledger's text; undefined while the fixture wrote none. */
function readLedgerBytes(root: string): string | undefined {
	try {
		return readFileSync(ledgerPath(root), 'utf8')
	} catch {
		return undefined
	}
}
