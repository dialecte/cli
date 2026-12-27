/**
 * A landing that stopped before its change request was recorded (`landing.json` with a branch and a head, no number):
 * `lot approve`, `lot review` and `lot review --comments` say so and name `lot land` again; `lot status` of a ready
 * CI-first lot names `lot land`; a hand-over repository keeps its `handover show` / `handover run` lines.
 */
import { existsSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { inboxIn } from '../../test/inbox-workspace.ts'
import { recordingHost } from '../../test/land-lot.ts'
import { readyLot, statusNextOf } from '../../test/landed-status-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { changeRequestLot } from '../../test/lot-describe.ts'
import { git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readLotReport } from '../lib/events/read-lot-report.ts'
import { LANDING_FILE } from '../lib/handover/land-lot.constants.ts'
import { CLI_PACKAGE } from '../lib/skills/cli-invocations.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runLotApprove } from './lot-approve.ts'
import { runLotReview } from './lot-review.ts'
import { lotStatusOf } from './lot-status.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ReadyLot } from '../../test/landed-status-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NO_HEAD = { schema: 1, branch: 'feat/x' }
/** The session line of a ready lot no driving session started: its own slot after the header. */
const SESSION_LINE = `session (none started: dialecte lot session ${LOT_NAME} start): 0 steps, 0 review rounds (renew at 2 / 2) · tokens n/a`
const LOCAL_TESTS_LINE =
	"local tests: dialecte tdd red, then a whole dialecte tdd green; tdd green runs no hook step here, so run dialecte rules on the touched files; a commit's gate --hook may run the full gate's steps. The whole suite is CI's: run no gate --fast, no gate --full, no contrib and no whole suite here, unless a next line or a refusal names one, and a mutation run only when the lot's mutation switch or its brief asks for one"
const LAND_AGAIN = `dialecte lot land ${LOT_NAME} again finishes it (it reuses an open one)`
const GITHUB_ORIGIN = 'https://github.com/o/r.git'

/** The private half `lot review` prints below the change request line, as the ready lot's records give it. */
const REVIEW_REST = [
	'',
	'goal: One sentence: what the lot delivers.',
	'step 1: x answers',
	'  spec: ## Step 1',
	'  - x asked -> one',
	'',
	'tests: tdd 1 case(s) (1 green) · gate not recorded',
	'',
	'decisions:',
	'  none',
	'',
	'findings:',
	'  none',
	'',
	'standard: warning - not consulted: none configured (DIALECTE_STANDARD)',
]

/** A ready CI-first lot whose `landing.json` is `record` (the head just pushed when left out): a landing that stopped. */
function stoppedLot(
	params: { record?: (head: string) => Record<string, unknown>; origin?: string } = {},
): ReadyLot {
	const lot = readyLot()
	const record = params.record?.(lot.head) ?? { schema: 1, branch: 'feat/x', head: lot.head }
	writeFileSync(join(lot.lotFolder, LANDING_FILE), `${JSON.stringify(record, null, 2)}\n`)
	if (params.origin !== undefined)
		git({
			root: lot.workspace.repository,
			args: ['remote', 'set-url', 'origin', params.origin],
		})
	return lot
}

/** A ready lot of a repository landing through hand-overs (no CI workflow), its landing stopped after a push. */
function handOverLot(): ReadyLot {
	const lot = changeRequestLot({
		mainFiles: { 'package.json': `${JSON.stringify({ name: CLI_PACKAGE })}\n` },
		registry: 'pending',
	})
	const head = git({ root: lot.worktree, args: ['rev-parse', 'HEAD'] }).trim()
	writeFileSync(
		join(lot.lotFolder, LANDING_FILE),
		`${JSON.stringify({ schema: 1, branch: 'feat/x', head }, null, 2)}\n`,
	)
	return { ...lot, head }
}

/** `lot review` of the lot: its exit code, whole lines and the host calls. */
function reviewOf(params: { lot: ReadyLot; argv: string[] }) {
	const { host, calls } = recordingHost()
	const result = runLotReview({ cwd: params.lot.workspace.repository, argv: params.argv, host })
	return { exitCode: result.exitCode, lines: result.output.split('\n'), calls }
}

describe(
	'lot approve: a landing that stopped before its change request was recorded',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each<{ name: string; lot: () => ReadyLot; output: (head: string) => string }>([
			{
				name: 'a landing with a head and no number -> lot approve names the unrecorded change request and lot land again, exit 1',
				lot: () => stoppedLot(),
				output: (head) =>
					`lot approve: the landing of ${LOT_NAME} stopped before its change request was recorded (head ${head}): ${LAND_AGAIN}, then approve`,
			},
			{
				name: 'a landing with a head and no number, a GitHub origin -> the same line with the pull request noun',
				lot: () => stoppedLot({ origin: GITHUB_ORIGIN }),
				output: (head) =>
					`lot approve: the landing of ${LOT_NAME} stopped before its pull request was recorded (head ${head}): ${LAND_AGAIN}, then approve`,
			},
			{
				name: 'a landing with a branch and no head -> the existing line: no change request yet',
				lot: () => stoppedLot({ record: () => NO_HEAD }),
				output: () =>
					`lot approve: ${LOT_NAME} has no change request yet: dialecte lot land ${LOT_NAME} opens it`,
			},
		])('$name', ({ lot: build, output }) => {
			const lot = build()
			const { host, calls } = recordingHost()

			const result = runLotApprove({
				cwd: lot.workspace.repository,
				argv: [LOT_NAME, '--by', 'person-a'],
				host,
			})

			expect({
				exitCode: result.exitCode,
				output: result.output,
				calls,
				approved: existsSync(join(lot.lotFolder, STORE_FILES.approvals)),
			}).toEqual({ exitCode: 1, output: output(lot.head.slice(0, 12)), calls: [], approved: false })
		})
	},
)

describe(
	'lot review: a landing that stopped before its change request was recorded',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each<{ name: string; lot: () => ReadyLot; second: (head: string) => string }>([
			{
				name: 'the same lot -> lot review names it and lot land again',
				lot: () => stoppedLot(),
				second: (head) =>
					`the landing stopped before its change request was recorded (head ${head}): ${LAND_AGAIN}`,
			},
			{
				name: 'the same lot, a GitHub origin -> lot review names it with the pull request noun',
				lot: () => stoppedLot({ origin: GITHUB_ORIGIN }),
				second: (head) =>
					`the landing stopped before its pull request was recorded (head ${head}): ${LAND_AGAIN}`,
			},
			{
				name: 'a landing with a branch and no head -> lot review keeps the existing line: no change request yet',
				lot: () => stoppedLot({ record: () => NO_HEAD }),
				second: () => `no change request yet: dialecte lot land ${LOT_NAME} opens it`,
			},
		])('$name', ({ lot: build, second }) => {
			const lot = build()

			const result = reviewOf({ lot, argv: [LOT_NAME] })

			expect(result).toEqual({
				exitCode: 0,
				lines: [
					`lot review ${LOT_NAME} · ready · feat/x`,
					second(lot.head.slice(0, 12)),
					...REVIEW_REST,
				],
				calls: [],
			})
		})
	},
)

describe(
	'lot review --comments: a landing that stopped before its change request was recorded',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each<{ name: string; lot: () => ReadyLot; line: (head: string) => string }>([
			{
				name: 'the same lot -> lot review --comments names it',
				lot: () => stoppedLot(),
				line: (head) =>
					`lot review: the landing stopped before its change request was recorded (head ${head}): ${LAND_AGAIN}`,
			},
			{
				name: 'the same lot, a GitHub origin -> lot review --comments names it with the pull request noun',
				lot: () => stoppedLot({ origin: GITHUB_ORIGIN }),
				line: (head) =>
					`lot review: the landing stopped before its pull request was recorded (head ${head}): ${LAND_AGAIN}`,
			},
			{
				name: 'a landing with a branch and no head -> lot review --comments keeps the existing line: no change request yet',
				lot: () => stoppedLot({ record: () => NO_HEAD }),
				line: () => `lot review: no change request yet: dialecte lot land ${LOT_NAME} opens it`,
			},
		])('$name', ({ lot: build, line }) => {
			const lot = build()

			const result = reviewOf({ lot, argv: [LOT_NAME, '--comments', '--round', '1'] })

			expect(result).toEqual({
				exitCode: 1,
				lines: [line(lot.head.slice(0, 12))],
				calls: [],
			})
		})
	},
)

describe(
	'lot status: the next line of a ready lot whose change request is not recorded',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each<{ name: string; lot: () => ReadyLot; output: string[] }>([
			{
				name: 'the same lot -> lot status shows the none-started session line, next is dialecte lot land <lot>, no also line',
				lot: () => stoppedLot(),
				output: [
					`${LOT_NAME} ready since 2026-11-08T10:00:00.000Z`,
					SESSION_LINE,
					'step 1 of 3',
					'checks: link missing',
					`next: dialecte lot land ${LOT_NAME}`,
					LOCAL_TESTS_LINE,
				],
			},
			{
				name: 'a ready CI-first lot with no landing record at all -> lot status shows the none-started session line, next is dialecte lot land <lot>, no also line',
				lot: () => {
					const lot = readyLot()
					rmSync(join(lot.lotFolder, LANDING_FILE))
					return lot
				},
				output: [
					`${LOT_NAME} ready since 2026-11-08T10:00:00.000Z`,
					SESSION_LINE,
					'step 1 of 3',
					'checks: link missing',
					`next: dialecte lot land ${LOT_NAME}`,
					LOCAL_TESTS_LINE,
				],
			},
			{
				name: 'a repository landing through hand-overs, a landing with a head and no number -> lot status shows the none-started session line, handover show and run stay',
				lot: () => handOverLot(),
				output: [
					`${LOT_NAME} ready since 2026-11-08T10:00:00.000Z`,
					SESSION_LINE,
					'step 1 of 3',
					'checks: link missing',
					`next: dialecte handover show ${LOT_NAME}`,
					`also: dialecte handover run ${LOT_NAME}`,
				],
			},
		])('$name', ({ lot: build, output }) => {
			const lot = build()
			const { host } = recordingHost()

			const result = runLot({ cwd: lot.workspace.repository, argv: ['status', LOT_NAME], host })

			expect({ exitCode: result.exitCode, lines: result.output.split('\n') }).toEqual({
				exitCode: 0,
				lines: output,
			})
		})
	},
)

describe(
	'the other readers of a ready lot whose change request is not recorded agree with lot status',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('the same lot -> lot status, the files-only status, the lot report and the inbox name dialecte lot land <lot>', () => {
			const lot = stoppedLot()
			const report = readLotReport({ lotFolder: lot.lotFolder, now: new Date() })

			expect({
				status: statusNextOf(lot),
				files: lotStatusOf({ lotFolder: lot.lotFolder })?.next,
				report: report?.next,
				inbox: inboxIn({ cwd: lot.workspace.repository }).output.includes(
					`dialecte lot land ${LOT_NAME}`,
				),
			}).toEqual({
				status: `dialecte lot land ${LOT_NAME}`,
				files: `dialecte lot land ${LOT_NAME}`,
				report: `dialecte lot land ${LOT_NAME}`,
				inbox: true,
			})
		})
	},
)
