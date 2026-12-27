/** An accept counts for the version its line names: what the ledger's refusals do to it, and what they never do. */
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	LABEL,
	NOW_HASH,
	OTHER_HASH,
	RED_AT,
	TEST_CASE,
} from '../../../test/accept-standing-fixtures.constants.ts'
import { acceptLineOf, ledgerOf, receiptOf } from '../../../test/accept-standing-fixtures.ts'
import {
	LOT_DOUBLE_CASE,
	LOT_EDITED_DOUBLE_CALL,
	LOT_FILE_TEST,
	LOT_SUM_CALL,
} from '../../../test/accept-standing-lot.constants.ts'
import {
	acceptedLot,
	addTestOf,
	greenAndGateOfAdds,
	healByOlderEngine,
	receiptNotWrittenLot,
	revisedThenEditedLot,
} from '../../../test/accept-standing-lot.ts'
import {
	ADDS,
	LOST_PASS,
	LOST_PASS_OLDER_ACCEPT,
	PASSES_ON_BASE_TOO_TEXT,
	PASSES_ON_LOT_BASE_TEXT,
	UNRELATED_MOVE,
} from '../../../test/base-rejudge-lot.constants.ts'
import { baseRejudgeLot } from '../../../test/base-rejudge-lot.ts'
import { tddIn } from '../../../test/carry-tdd-workspace.ts'
import { redTwice } from '../../../test/identical-runs.ts'
import { NO_CARRY } from '../../../test/no-carry.constants.ts'
import {
	RETIRED_ACCEPT_REASON,
	RETIRED_GATE_CONFIG,
	RETIRED_NOW,
} from '../../../test/revised-retired-accept.constants.ts'
import { writeFiles } from '../../../test/scratch-repository.ts'
import { createLotVitestPackage } from '../../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { acceptEvidenceOf, appendAcceptLine } from './accept-evidence.ts'
import { recordRejudge, rejudgeBaseEvidence } from './base-rejudge.ts'
import { readAcceptances } from './lot-declaration.ts'
import { ledgerPath } from './tdd-files.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RejudgeScenario } from '../../../test/base-rejudge-lot.types.ts'
import type { AcceptEvidence, AcceptStoreLine } from './accept-evidence.types.ts'
import type { RetiredRed } from './retired-reds.types.ts'
import type { TddReceipt } from './tdd.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const FIRST_AT = '2026-11-21T10:00:00.000Z'
const SECOND_AT = '2026-11-22T10:00:00.000Z'
const THIRD_AT = '2026-11-23T10:00:00.000Z'

/** The two verdicts of a run on the lot base, whole. */
const BASE_PASS = 'it ran green and passes on the lot base: existing behaviour'
const AFTER_CODE = 'it ran green and fails on the lot base: written after the code'
const AFTER_RED =
	'passes on the base too: the revision proves nothing, and its red receipt rules out an accept; prove it red: an edit that makes the case fail, then tdd red'

/** Refusals marked as of the lot base that are no verdict of the case, each by what gave it. */
const NO_VERDICTS = [
	{
		by: 'a base that cannot judge a case that ran green',
		reason:
			'it ran green: this test proves nothing yet; the lot base cannot judge it: the hook "beforeAll" failed',
	},
	{
		by: 'a revised case that did not run',
		reason: 'did not run on the base: the revision proves nothing',
	},
	{ by: 'a whole run that failed', reason: 'vitest wrote no report (exit 1):' },
] as const

/** A refusal of the case at its hash, marked as of the lot base unless `unmarked`. */
function refusalOf(params: { reason: string; at: string; unmarked?: true }): TddReceipt {
	return receiptOf({
		kind: 'refused',
		caseHash: NOW_HASH,
		at: params.at,
		reason: params.reason,
		...(params.unmarked === undefined && { onLotBase: true as const }),
	})
}

/** The answer of a case whose newest refusal is the reason's, and that no evidence backs. */
function noneFor(params: { reason: string; at: string }): AcceptEvidence {
	return {
		none: `${LABEL}: ${params.reason} (${params.at}); an accept records what tdd saw`,
	}
}

const BASE_LINE = acceptLineOf({ evidence: 'base', caseHash: NOW_HASH })

/** The case's red retired: the refusal of a later pass stands, the red does not. */
const RETIRED: RetiredRed = {
	case: LABEL,
	redAt: RED_AT,
	through: RED_AT,
	reason: 'the red is void',
	by: 'person-a',
	at: FIRST_AT,
}

type EvidenceRow = {
	row: string
	receipts: TddReceipt[]
	lines?: AcceptStoreLine[]
	retired?: RetiredRed[]
	answer: AcceptEvidence
}

const EVIDENCE_ROWS: EvidenceRow[] = [
	{
		row: 'a base line, no receipt → base',
		receipts: [],
		answer: { evidence: 'base' },
	},
	{
		row: 'a base pass, then a later failure on the base → none',
		receipts: [
			refusalOf({ reason: BASE_PASS, at: FIRST_AT }),
			refusalOf({ reason: AFTER_CODE, at: SECOND_AT }),
		],
		answer: noneFor({ reason: AFTER_CODE, at: SECOND_AT }),
	},
	{
		row: 'a pass, a failure, then a later pass → base',
		receipts: [
			refusalOf({ reason: BASE_PASS, at: FIRST_AT }),
			refusalOf({ reason: AFTER_CODE, at: SECOND_AT }),
			refusalOf({ reason: BASE_PASS, at: THIRD_AT }),
		],
		answer: { evidence: 'base' },
	},
	...NO_VERDICTS.flatMap(({ by, reason }): EvidenceRow[] => [
		{
			row: `a base pass, then ${by} → the pass stands`,
			receipts: [
				refusalOf({ reason: BASE_PASS, at: FIRST_AT }),
				refusalOf({ reason, at: SECOND_AT }),
			],
			answer: { evidence: 'base' },
		},
		{
			row: `${by}, alone → the line stands`,
			receipts: [refusalOf({ reason, at: FIRST_AT })],
			answer: { evidence: 'base' },
		},
		{
			row: `a failure on the base, then ${by} → none`,
			receipts: [
				refusalOf({ reason: AFTER_CODE, at: FIRST_AT }),
				refusalOf({ reason, at: SECOND_AT }),
			],
			answer: noneFor({ reason, at: SECOND_AT }),
		},
	]),
	{
		row: 'an unmarked timeout, alone → the line stands',
		receipts: [refusalOf({ reason: 'the run timed out', at: FIRST_AT, unmarked: true })],
		answer: { evidence: 'base' },
	},
	{
		row: 'a pass recorded while a red stood, the red retired, with the line → base',
		receipts: [
			receiptOf({ kind: 'red', caseHash: NOW_HASH, at: RED_AT }),
			refusalOf({ reason: AFTER_RED, at: SECOND_AT }),
		],
		retired: [RETIRED],
		answer: { evidence: 'base' },
	},
	{
		row: 'the same with no line → none',
		receipts: [
			receiptOf({ kind: 'red', caseHash: NOW_HASH, at: RED_AT }),
			refusalOf({ reason: AFTER_RED, at: SECOND_AT }),
		],
		lines: [],
		retired: [RETIRED],
		answer: noneFor({ reason: AFTER_RED, at: SECOND_AT }),
	},
]

describe('acceptEvidenceOf a base line at the case hash', () => {
	it.each(EVIDENCE_ROWS)('$row', ({ receipts, lines, retired, answer }) => {
		const evidence = acceptEvidenceOf({
			testCase: TEST_CASE,
			current: { caseHash: NOW_HASH },
			ledger: ledgerOf(receipts),
			storeLines: lines ?? [BASE_LINE],
			...(retired && { retired }),
		})

		expect(evidence).toEqual(answer)
	})
})

/** What a `tdd red` answered of the accepted case: its exit and the word of its line. */
function acceptedCaseAnswer(result: { exitCode: number; output: string }) {
	const line = result.output.split('\n').find((each) => each.includes(`  ${LOT_DOUBLE_CASE}`))
	return { exitCode: result.exitCode, word: line?.trim().split(' ')[0] }
}

describe(
	'tdd red on an accepted case whose ledger is gone',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('two runs → accepted both times', async () => {
			const lot = await acceptedLot()
			rmSync(ledgerPath(lot.worktree))

			const first = await tddIn({ cwd: lot.worktree, argv: ['red'] })
			const second = await tddIn({ cwd: lot.worktree, argv: ['red'] })

			expect([first, second].map(acceptedCaseAnswer)).toEqual([
				{ exitCode: 0, word: 'accepted' },
				{ exitCode: 0, word: 'accepted' },
			])
		})
	},
)

describe('acceptEvidenceOf a base line at another case hash', () => {
	it('no run at this version', () => {
		const evidence = acceptEvidenceOf({
			testCase: TEST_CASE,
			current: { caseHash: NOW_HASH },
			ledger: ledgerOf([]),
			storeLines: [acceptLineOf({ evidence: 'base', caseHash: OTHER_HASH })],
		})

		expect(evidence).toEqual({
			none: `${LABEL}: no tdd red run at this version; run tdd red first`,
		})
	})
})

describe('readAcceptances an accept line at another case hash, a base pass at this one', () => {
	it.each([PASSES_ON_LOT_BASE_TEXT, PASSES_ON_BASE_TOO_TEXT])('%s → other-version', (reason) => {
		const { root, lot } = createLotVitestPackage({ dialecte: RETIRED_GATE_CONFIG })
		writeFileSync(
			join(root, '.dialecte', 'lot.json'),
			JSON.stringify({ accept: [{ case: LABEL, reason: RETIRED_ACCEPT_REASON }] }),
		)
		appendAcceptLine({
			lotFolder: lot.lotFolder,
			line: acceptLineOf({ evidence: 'base', caseHash: OTHER_HASH }),
		})

		const read = readAcceptances({
			root,
			lotFolder: lot.lotFolder,
			current: new Map([[LABEL, { testCase: TEST_CASE, current: { caseHash: NOW_HASH } }]]),
			ledger: ledgerOf([refusalOf({ reason, at: FIRST_AT })]),
			...NO_CARRY,
		})

		expect('failure' in read ? read : read.map((entry) => entry.unverifiedKind)).toEqual([
			'other-version',
		])
	})
})

const REFUSED_TWICE = {
	exitCodes: [1, 1],
	words: ['refused', 'refused'],
	same: true,
	baseVerdicts: [1, 1],
	accepted: 0,
	confirmed: 0,
}

const RENAMED_CALL = "\tit('two plus two is four', () => { expect(add(2, 2)).toEqual(4) })"

describe(
	'tdd red twice on an accepted case since edited',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each([
			{ row: 'edited in place', call: LOT_EDITED_DOUBLE_CALL, title: LOT_DOUBLE_CASE },
			{
				row: 'renamed and edited, no moved entry',
				call: RENAMED_CALL,
				title: 'two plus two is four',
			},
		])('$row → refused both times, nothing confirmed', async ({ call, title }) => {
			const lot = await receiptNotWrittenLot()
			writeFiles({
				root: lot.worktree,
				files: { [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL, call]) },
			})

			const answer = await redTwice({ root: lot.worktree, lotFolder: lot.lotFolder, title })

			expect(answer).toEqual(REFUSED_TWICE)
		})
	},
)

describe(
	'tdd red twice on a revised case holding an accept of its earlier version',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('passing on the base too → refused both times', async () => {
			const { root, lot } = await revisedThenEditedLot()

			const answer = await redTwice({
				root,
				lotFolder: lot.lotFolder,
				title: 'one plus two → three',
			})

			expect(answer).toMatchObject({
				exitCodes: [1, 1],
				words: ['refused', 'refused'],
				same: true,
				accepted: 0,
			})
		})
	},
)

/** `rejudgeBaseEvidence`'s plan of the fixture recorded, when it holds one. */
async function recordPlan(root: string): Promise<void> {
	const answer = await rejudgeBaseEvidence({ root, now: () => RETIRED_NOW })
	if ('planned' in answer && answer.planned) recordRejudge({ root, planned: answer.planned })
}

const OLDER_PERSON: RejudgeScenario = {
	...LOST_PASS,
	accepts: [{ case: ADDS, evidence: 'person', atOlderHash: true }],
}

describe(
	'tdd green and the gate on a case an older engine healed',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		const refusedByBoth = { exitCode: 1, refused: true, gate: 'failed', missing: true }

		it.each([
			{ row: 'a lost pass, its base line older', scenario: LOST_PASS_OLDER_ACCEPT },
			{
				row: 'the base moved elsewhere, its base line older',
				scenario: { ...LOST_PASS_OLDER_ACCEPT, moved: UNRELATED_MOVE },
			},
			{ row: 'a lost pass, its person line older', scenario: OLDER_PERSON },
		])('$row → both refuse it by name', async ({ scenario }) => {
			const root = await baseRejudgeLot(scenario)
			await healByOlderEngine(root)

			const answers = await greenAndGateOfAdds(root)

			expect(answers).toEqual(refusedByBoth)
		})

		it.each([
			{ row: 'the first, its plan recorded', scenario: LOST_PASS_OLDER_ACCEPT },
			{ row: 'the third, its plan recorded', scenario: OLDER_PERSON },
		])('$row → both refuse it by name', async ({ scenario }) => {
			const root = await baseRejudgeLot(scenario)
			await healByOlderEngine(root)
			await recordPlan(root)

			const answers = await greenAndGateOfAdds(root)

			expect(answers).toEqual(refusedByBoth)
		})
	},
)
