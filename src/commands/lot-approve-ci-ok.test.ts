/**
 * `lot approve` and `lot review`'s approve line take the suite's evidence from the host: the `ci-ok` result green on the
 * exact landed head, read through the host seam, and no longer from a gate part of the lot's tests record (W-11..W-14,
 * W-19). A gate part of another tree or an empty one is no refusal; a failing or unreadable tests record still is.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { recordingHost } from '../../test/land-lot.ts'
import { LOT_FRAGMENT, LOT_NAME } from '../../test/lot-describe.constants.ts'
import { changeRequestLot } from '../../test/lot-describe.ts'
import {
	OTHER_HEAD,
	REVIEW_CHANGE_REQUEST_NUMBER,
	REVIEW_CHANGE_REQUEST_URL,
	REVIEWER,
} from '../../test/lot-review.constants.ts'
import { landedLot } from '../../test/lot-review.ts'
import { git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { gatePartOf } from '../../test/tests-record-file.ts'
import { LANDING_FILE } from '../lib/handover/land-lot.constants.ts'
import { CLI_PACKAGE } from '../lib/skills/cli-invocations.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runLotApprove } from './lot-approve.ts'
import { runLotReview } from './lot-review.ts'

import { describe, expect, it } from 'vitest'

import type { LandedLot } from '../../test/lot-review.types.ts'
import type { CheckRead, ChangeRequestChecks } from '../lib/host/host.types.ts'
import type { TestsRecordGate } from '../lib/tdd/tests-record.types.ts'

const READY_LINE = `approve: ready: dialecte lot approve ${LOT_NAME} --by <who>`
const AT = '2026-11-17T00:00:00Z'
const OTHER_TREE = '9'.repeat(64)
const TEST_FILE = 'src/x.test.ts'
const COUNTS = { tests: { passed: 3, failed: 0, skipped: 0, total: 3 } }
const FILE_COUNTS = { testFiles: { passed: 1, failed: 0, total: 1 } }

/**
 * A landed lot whose commit holds `TEST_FILE` when `withTestFile`, else only `src/x.ts` and its changelog fragment; its
 * tests record holds a tdd part and no gate part.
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

/** The lot's tests record (its tdd part kept) holding the gate part `gate`. */
function withGatePart(params: { lot: LandedLot; gate: TestsRecordGate }): LandedLot {
	const file = join(params.lot.lotFolder, STORE_FILES.tests)
	const record = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
	writeFileSync(file, JSON.stringify({ ...record, gate: params.gate }))
	return params.lot
}

/** A gate part of the fast mode, on `stateHash`, naming `head`, holding `counts`. */
function partOf(params: {
	stateHash: string
	head: string
	counts?: Pick<TestsRecordGate, 'tests' | 'testFiles'>
}): TestsRecordGate {
	return gatePartOf({
		mode: 'fast',
		at: AT,
		head: params.head,
		stateHash: params.stateHash,
		...params.counts,
	})
}

/** The checks on `head`: `checks` as they ended, the state and the names derived from them. */
function checksOf(params: { head: string; checks: CheckRead[] }): ChangeRequestChecks {
	const { checks } = params
	const failing = checks.filter((check) => check.outcome === 'failing').map((check) => check.name)
	const pending = checks.filter((check) => check.outcome === 'pending').map((check) => check.name)
	return {
		head: params.head,
		state:
			failing.length > 0
				? 'failing'
				: pending.length > 0
					? 'pending'
					: checks.length === 0
						? 'none'
						: 'green',
		failing,
		pending,
		checks,
	}
}

const CI_OK_GREEN: CheckRead = { name: 'ci-ok', outcome: 'passed' }
const LINT_GREEN: CheckRead = { name: 'lint', outcome: 'passed' }

type Answers = {
	review: string | undefined
	approve: string
	exitCode: number
	recorded: boolean
}

/** What both verbs answer on `lot` with `host`'s checks: the review's approve line, approve's output, whether it recorded. */
function answersOf(params: {
	lot: LandedLot
	checks?: ChangeRequestChecks
	readChecksRefusal?: string
}): Answers {
	const { lot } = params
	function host() {
		return recordingHost({
			existing: lot.changeRequest,
			checks: params.checks,
			queueKind: { kind: 'queue', noun: 'merge queue' },
			...(params.readChecksRefusal !== undefined && {
				refusals: { readChecks: params.readChecksRefusal },
			}),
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
		approve: approve.output,
		exitCode: approve.exitCode,
		recorded: existsSync(join(lot.lotFolder, STORE_FILES.approvals)),
	}
}

const READY = { review: READY_LINE, exitCode: 0, recorded: true }

describe(
	'lot approve: the suite is the ci-ok result at the head',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each<{
			label: string
			build: () => LandedLot
		}>([
			{
				label: 'W-11 a lot changing a test file, no gate part, ci-ok green on the head',
				build: () => landedLotOf({ withTestFile: true }),
			},
			{
				label: 'W-12 a gate part of another tree, with counts (not a refusal)',
				build: () => {
					const lot = landedLotOf({ withTestFile: true })
					return withGatePart({
						lot,
						gate: partOf({
							stateHash: OTHER_TREE,
							head: lot.head,
							counts: { ...COUNTS, ...FILE_COUNTS },
						}),
					})
				},
			},
			{
				label:
					'W-12 a gate part of the landed tree that judged no test file (empty, not a refusal)',
				build: () => {
					const lot = landedLotOf({ withTestFile: true })
					return withGatePart({ lot, gate: partOf({ stateHash: lot.treeHash, head: lot.head }) })
				},
			},
		])('$label → approved', ({ build }) => {
			const lot = build()

			const answers = answersOf({
				lot,
				checks: checksOf({ head: lot.head, checks: [CI_OK_GREEN] }),
			})

			expect(answers).toMatchObject(READY)
			expect(answers.approve).not.toContain('not approved')
		})

		it.each<{ label: string; checks: (head: string) => ChangeRequestChecks; reason: string }>([
			{
				label: 'W-13 no check on the head',
				checks: (head) => checksOf({ head, checks: [] }),
				reason: 'no check on the head yet',
			},
			{
				label: 'W-13 a failing check',
				checks: (head) =>
					checksOf({ head, checks: [CI_OK_GREEN, { name: 'shard 2', outcome: 'failing' }] }),
				reason: 'checks failing on the head: shard 2',
			},
			{
				label: 'W-13 a pending check',
				checks: (head) => checksOf({ head, checks: [{ name: 'ci-ok', outcome: 'pending' }] }),
				reason: 'checks pending on the head: ci-ok',
			},
			{
				label: 'W-13 checks that ran on another head',
				checks: () => checksOf({ head: OTHER_HEAD, checks: [CI_OK_GREEN] }),
				reason: `checks ran on ${OTHER_HEAD.slice(0, 12)}, not the landed`,
			},
		])('$label → refused (pin), nothing recorded', ({ checks, reason }) => {
			const lot = landedLot()

			const answers = answersOf({ lot, checks: checks(lot.head) })

			expect(answers.exitCode).toBe(1)
			expect(answers.approve).toContain(reason)
			expect(answers.review).toContain(`approve: would refuse: `)
			expect(answers.recorded).toBe(false)
		})

		it.each<{ label: string; write: (lot: LandedLot) => void }>([
			{
				label: 'W-14 a tests record that does not read',
				write: (lot) => writeFileSync(join(lot.lotFolder, STORE_FILES.tests), 'not json'),
			},
			{
				label: 'W-14 a failing test on the record (a gate part holding a nameless failure)',
				write: (lot) =>
					writeFileSync(
						join(lot.lotFolder, STORE_FILES.tests),
						JSON.stringify({
							schema: 1,
							gate: {
								mode: 'fast',
								at: 'T10',
								head: lot.head,
								stateHash: OTHER_TREE,
								failures: [
									{ key: null, unknown: 'a gate run failed 1 test(s) and named none', at: 'T10' },
								],
							},
						}),
					),
			},
		])('$label → refused (pin) with ci-ok green on the head, nothing recorded', ({ write }) => {
			const lot = landedLot()
			write(lot)

			const answers = answersOf({
				lot,
				checks: checksOf({ head: lot.head, checks: [CI_OK_GREEN] }),
			})

			expect(answers.exitCode).toBe(1)
			expect(answers.approve).toContain('tests.json')
			expect(answers.recorded).toBe(false)
		})

		it.each<{
			label: string
			checks: (head: string) => ChangeRequestChecks
			expected: 'refused'
		}>([
			{
				label: 'W-19 ci-ok absent, another check green on the head',
				checks: (head) => checksOf({ head, checks: [LINT_GREEN] }),
				expected: 'refused',
			},
			{
				label: 'W-19 ci-ok failing, another check green (pin)',
				checks: (head) =>
					checksOf({ head, checks: [LINT_GREEN, { name: 'ci-ok', outcome: 'failing' }] }),
				expected: 'refused',
			},
			{
				label: 'W-19 ci-ok pending, another check green (pin)',
				checks: (head) =>
					checksOf({ head, checks: [LINT_GREEN, { name: 'ci-ok', outcome: 'pending' }] }),
				expected: 'refused',
			},
			{
				label: 'W-19 ci-ok green on another head (pin)',
				checks: () => checksOf({ head: OTHER_HEAD, checks: [LINT_GREEN, CI_OK_GREEN] }),
				expected: 'refused',
			},
		])('$label → $expected', ({ checks }) => {
			const lot = landedLot()

			const answers = answersOf({ lot, checks: checks(lot.head) })

			expect(answers.exitCode).toBe(1)
			expect(answers.recorded).toBe(false)
			expect(answers.review).toContain('approve: would refuse: ')
		})

		it('W-19 ci-ok green on the head, every other check absent (pin) → ready', () => {
			const lot = landedLot()

			const answers = answersOf({
				lot,
				checks: checksOf({ head: lot.head, checks: [CI_OK_GREEN] }),
			})

			expect(answers).toMatchObject(READY)
		})

		it('W-19 ci-ok absent while another check is green → the refusal names ci-ok', () => {
			const lot = landedLot()

			const answers = answersOf({ lot, checks: checksOf({ head: lot.head, checks: [LINT_GREEN] }) })

			expect(answers.approve).toContain('ci-ok')
			expect(answers.review).toContain('ci-ok')
		})

		it('W-19 a host that reads no checks (no CI capability) → refused with the host’s reason, nothing recorded (pin)', () => {
			const lot = landedLot()

			const answers = answersOf({ lot, readChecksRefusal: 'this host has no CI capability' })

			expect(answers.exitCode).toBe(1)
			expect(answers.approve).toContain('this host has no CI capability')
			expect(answers.recorded).toBe(false)
		})
	},
)
