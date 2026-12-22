/**
 * `lot approve` and `lot review`'s approve line read the lot's gate part by its tree: a part of another tree, a part of
 * this tree that judged no test file of the change, or no part while the change holds test files, refuses with the route
 * of the first gate list that folds; a part of this tree with counts passes whatever head it names; a lot whose change
 * holds no test file is not refused for its gate part.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { recordingHost } from '../../test/land-lot.ts'
import { LOT_FRAGMENT, LOT_NAME } from '../../test/lot-describe.constants.ts'
import { changeRequestLot } from '../../test/lot-describe.ts'
import {
	REVIEW_CHANGE_REQUEST_NUMBER,
	REVIEW_CHANGE_REQUEST_URL,
	REVIEWER,
} from '../../test/lot-review.constants.ts'
import { landedLot } from '../../test/lot-review.ts'
import { git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { gatePartOf } from '../../test/tests-record-file.ts'
import { LANDING_FILE } from '../lib/handover/land-lot.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { CLI_PACKAGE } from '../lib/skills/cli-invocations.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { GATE_EVIDENCE_TEXTS } from '../lib/tdd/gate-evidence.constants.ts'
import { runLotApprove } from './lot-approve.ts'
import { runLotReview } from './lot-review.ts'

import { describe, expect, it } from 'vitest'

import type { LandedLot } from '../../test/lot-review.types.ts'
import type { ChangeRequestChecks } from '../lib/host/host.types.ts'
import type { TestsRecordGate } from '../lib/tdd/tests-record.types.ts'

const READY_LINE = `approve: ready: dialecte lot approve ${LOT_NAME} --by <who>`
const AT = '2026-11-17T00:00:00Z'
const OTHER_TREE = '9'.repeat(64)
const TEST_FILE = 'src/x.test.ts'
const COUNTS = { tests: { passed: 3, failed: 0, skipped: 0, total: 3 } }
const FILE_COUNTS = { testFiles: { passed: 1, failed: 0, total: 1 } }

/**
 * A landed lot (`landedLot`'s records) whose commit holds `TEST_FILE` when `withTestFile`, else only `src/x.ts` and its
 * changelog fragment.
 */
function landedLotOf(params: { withTestFile: boolean }): LandedLot {
	if (!params.withTestFile) return landedLot()
	const lot = changeRequestLot({
		mainFiles: { 'package.json': `${JSON.stringify({ name: CLI_PACKAGE })}\n` },
		lotFiles: {
			'changes/x.md': LOT_FRAGMENT,
			[TEST_FILE]: "import { expect, it } from 'vitest'\nit('x', () => expect(1).toBe(1))\n",
		},
	})
	const head = git({ root: lot.worktree, args: ['rev-parse', 'HEAD'] }).trim()
	writeFileSync(
		join(lot.lotFolder, LANDING_FILE),
		JSON.stringify({
			schema: 1,
			number: REVIEW_CHANGE_REQUEST_NUMBER,
			url: REVIEW_CHANGE_REQUEST_URL,
			branch: 'feat/x',
			head,
			replaced: [],
			at: AT,
		}),
	)
	return {
		...lot,
		head,
		changeRequest: {
			number: REVIEW_CHANGE_REQUEST_NUMBER,
			url: REVIEW_CHANGE_REQUEST_URL,
			title: 'feat(x): x answers one',
			body: '',
			state: 'open',
			draft: true,
			queued: false,
			head,
			filesUrl: `${REVIEW_CHANGE_REQUEST_URL}/files`,
		},
	}
}

/** The lot's tests record (its tdd part kept) holding the gate part `gate`, or none. */
function withGatePart(params: { lot: LandedLot; gate: TestsRecordGate | undefined }): LandedLot {
	const file = join(params.lot.lotFolder, STORE_FILES.tests)
	const record = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
	writeFileSync(file, JSON.stringify({ ...record, gate: params.gate }))
	return params.lot
}

/** A gate part of `mode`, on `stateHash`, naming `head`, holding `counts`. */
function part(params: {
	mode: 'fast' | 'full'
	stateHash: string
	head: string
	counts?: Pick<TestsRecordGate, 'tests' | 'testFiles'>
}): TestsRecordGate {
	return gatePartOf({
		mode: params.mode,
		at: AT,
		head: params.head,
		stateHash: params.stateHash,
		...params.counts,
	})
}

/** Green checks on `head`. */
function greenOn(head: string): ChangeRequestChecks {
	return {
		head,
		state: 'green',
		failing: [],
		pending: [],
		checks: [{ name: 'ci-ok', outcome: 'passed' }],
	}
}

/** The reason and route a refusal prints for a lot. */
function routedOf(params: { lot: LandedLot; reason: string; route: string }): string {
	return `${params.reason}${fillMessage({
		template: GATE_EVIDENCE_TEXTS.route,
		values: { route: params.route, worktree: params.lot.worktree, lot: LOT_NAME },
	})}`
}

/** What both verbs answer on `lot`: the review's approve line, how approve ended, and whether it recorded. */
function answersOf(lot: LandedLot) {
	function host() {
		return recordingHost({
			existing: lot.changeRequest,
			checks: greenOn(lot.head),
			queueKind: { kind: 'queue', noun: 'merge queue' },
		}).host
	}
	const review = runLotReview({
		cwd: lot.workspace.repository,
		argv: [LOT_NAME, '--no-open'],
		host: host(),
	})
	const approve = runLotApprove({
		cwd: lot.workspace.repository,
		argv: [LOT_NAME, '--by', REVIEWER],
		host: host(),
		now: new Date('2026-11-23T10:00:00Z'),
	})
	return {
		review: review.output.split('\n').find((line) => line.startsWith('approve: ')),
		approve: approve.exitCode === 0 ? 'approved' : approve.output,
		exitCode: approve.exitCode,
		recorded: existsSync(join(lot.lotFolder, STORE_FILES.approvals)),
	}
}

/** The answers of a lot approve would refuse for `reason`: nothing recorded. */
function refusedFor(reason: string) {
	return {
		review: `approve: would refuse: ${reason}`,
		approve: `lot approve: ${LOT_NAME} not approved: ${reason}; nothing recorded, nothing queued`,
		exitCode: 1,
		recorded: false,
	}
}

const READY = { review: READY_LINE, approve: 'approved', exitCode: 0, recorded: true }

const ROWS: {
	label: string
	build: () => LandedLot
	answers: (lot: LandedLot) => ReturnType<typeof answersOf>
}[] = [
	{
		label:
			'A-1 a lot changing a test file, a fast part of the landed tree with no counts → both name it empty, route --full, nothing recorded',
		build: function build() {
			const lot = landedLotOf({ withTestFile: true })
			return withGatePart({
				lot,
				gate: part({ mode: 'fast', stateHash: lot.treeHash, head: lot.head }),
			})
		},
		answers: (lot) =>
			refusedFor(
				routedOf({
					lot,
					reason: fillMessage({
						template: GATE_EVIDENCE_TEXTS.gateEmpty,
						values: { mode: 'fast', count: '1' },
					}),
					route: 'full',
				}),
			),
	},
	{
		label:
			'A-2 a lot changing no test file, a part of another tree → both name it stale, route --fast, nothing recorded',
		build: function build() {
			const lot = landedLotOf({ withTestFile: false })
			return withGatePart({
				lot,
				gate: part({ mode: 'fast', stateHash: OTHER_TREE, head: lot.head, counts: COUNTS }),
			})
		},
		answers: (lot) =>
			refusedFor(
				routedOf({
					lot,
					reason: fillMessage({
						template: GATE_EVIDENCE_TEXTS.gateStale,
						values: { mode: 'fast', at: AT },
					}),
					route: 'fast',
				}),
			),
	},
	{
		label:
			'A-4 a lot changing a test file, no tests.json → both name the gate missing, route --fast, nothing recorded',
		build: function build() {
			const lot = landedLotOf({ withTestFile: true })
			rmSync(join(lot.lotFolder, STORE_FILES.tests))
			return lot
		},
		answers: (lot) =>
			refusedFor(
				routedOf({
					lot,
					reason: fillMessage({
						template: GATE_EVIDENCE_TEXTS.gateMissing,
						values: { count: '1' },
					}),
					route: 'fast',
				}),
			),
	},
	{
		label:
			'A-3 a lot changing a test file, a part of the landed tree naming the parent tip, with counts → ready',
		build: function build() {
			const lot = landedLotOf({ withTestFile: true })
			return withGatePart({
				lot,
				gate: part({
					mode: 'fast',
					stateHash: lot.treeHash,
					head: 'f'.repeat(40),
					counts: { ...COUNTS, ...FILE_COUNTS },
				}),
			})
		},
		answers: () => READY,
	},
	{
		label: 'A-5 a lot changing no test file, no gate part → ready',
		build: () => landedLotOf({ withTestFile: false }),
		answers: () => READY,
	},
]

describe('lot approve reads the gate part by its tree', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$label', ({ build, answers }) => {
		const lot = build()

		expect(answersOf(lot)).toEqual(answers(lot))
	})
})
