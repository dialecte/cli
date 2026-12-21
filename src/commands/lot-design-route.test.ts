/**
 * A design that does not stand names its route: `lot approve` and `lot review` give `design <state>: <route>`, and a
 * landed lot's `lot status`, lot report and inbox name that route before the approve line they would refuse.
 */
import { appendFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	EDITED_DESIGN_TEXT,
	STORE_GLOB,
	STORE_NEED,
} from '../../test/design-workspace.constants.ts'
import { approvedDesign, gatedLot } from '../../test/design-workspace.ts'
import { inboxIn, inboxLine } from '../../test/inbox-workspace.ts'
import { recordingHost } from '../../test/land-lot.ts'
import { CI_FIRST_WORKFLOW, LANDED_CHANGE_REQUEST } from '../../test/landed-status-lot.constants.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { changeRequestLot } from '../../test/lot-describe.ts'
import { git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readLotReport } from '../lib/events/read-lot-report.ts'
import { LANDING_FILE } from '../lib/handover/land-lot.constants.ts'
import { CI_RECORD_FILE } from '../lib/landing/ci-record.constants.ts'
import { CLI_PACKAGE } from '../lib/skills/cli-invocations.constants.ts'
import { approvalRefusals } from './lot-approve-readiness.ts'
import { lotStatusOf } from './lot-status.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { GatedLot } from '../../test/design-workspace.types.ts'
import type { ReopenRead } from './lot-approve.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A landed lot whose design was approved: its design file, and the lot's own folder and worktree. */
type LandedDesignLot = {
	repository: string
	lotFolder: string
	designFile: string
	head: string
}

/** A store lot in a vitest package whose design was approved, then its source file edited: the design is stale. */
function approvedThenEditedLot(): GatedLot {
	const lot = gatedLot({ declared: [STORE_GLOB] })
	approvedDesign({ lot, need: STORE_NEED })
	writeFileSync(lot.designFile, EDITED_DESIGN_TEXT)
	return lot
}

/**
 * A ready CI-first lot landed at its worktree head (change request 7, its checks green, not approved) in a repository
 * whose `package.json` declares `STORE_GLOB` a shared area: its design is approved, then its source edited when `edited`.
 */
function landedDesignLot(params: { edited: boolean }): LandedDesignLot {
	const lot = changeRequestLot({
		mainFiles: {
			'package.json': `${JSON.stringify({ name: CLI_PACKAGE, dialecte: { risk: { high: [STORE_GLOB] } } })}\n`,
			'.github/workflows/ci.yml': CI_FIRST_WORKFLOW,
		},
		registry: 'pending',
	})
	const head = git({ root: lot.worktree, args: ['rev-parse', 'HEAD'] }).trim()
	writeFileSync(
		join(lot.lotFolder, LANDING_FILE),
		JSON.stringify({
			schema: 1,
			...LANDED_CHANGE_REQUEST,
			branch: 'feat/x',
			head,
			replaced: [],
			at: '2026-11-27T09:00:00Z',
		}),
	)
	appendFileSync(
		join(lot.lotFolder, CI_RECORD_FILE),
		`${JSON.stringify({
			schema: 1,
			at: '2026-11-27T10:00:00.000Z',
			by: 'review',
			number: 7,
			head,
			state: 'green',
			checks: [{ name: 'ci-ok', outcome: 'passed', run: '111' }],
		})}\n`,
	)
	const designFile = join(lot.workspace.workspace, 'DESIGN.md')
	writeFileSync(designFile, '# Design\n\nThe records move into one reader.\n')
	approvedDesign({ lot: { lotFolder: lot.lotFolder, designFile }, need: STORE_NEED })
	if (params.edited) writeFileSync(designFile, EDITED_DESIGN_TEXT)
	return { repository: lot.workspace.repository, lotFolder: lot.lotFolder, designFile, head }
}

/** The reopen check answering that no reopen stands in the way. */
const NO_REOPEN: ReopenRead = { reason: undefined }

/** What `lot approve` refuses the lot for, its change request open and green at the head it landed. */
function refusalsOf(lot: GatedLot): string[] {
	const head = git({ root: lot.root, args: ['rev-parse', 'HEAD'] }).trim()
	return approvalRefusals({
		place: {
			lot: lot.name,
			lotFolder: lot.lotFolder,
			worktree: lot.root,
			branch: 'main',
			baseRef: 'main',
			state: 'working',
		},
		changeRequest: {
			number: 7,
			url: 'https://host.test/pull/7',
			title: 'feat: x',
			body: '',
			state: 'open',
			draft: true,
			queued: false,
			head,
		},
		checks: {
			head,
			state: 'green',
			failing: [],
			pending: [],
			checks: [{ name: 'ci-ok', outcome: 'passed' }],
		},
		landed: head,
		queue: undefined,
		reopenRead: NO_REOPEN,
	})
}

/** The `next:` and `also:` lines `lot status` prints for the lot, run with a host so the worktree is read. */
function statusLinesOf(lot: LandedDesignLot): string[] {
	const { host } = recordingHost()
	return runLot({ cwd: lot.repository, argv: ['status', LOT_NAME], host })
		.output.split('\n')
		.filter((line) => line.startsWith('next: ') || line.startsWith('also: '))
}

const APPROVE = `dialecte lot approve ${LOT_NAME} --by <who>`
const CLOSE_ALSO = `also: dialecte lot close ${LOT_NAME}`

describe('lot approve: a design edited after its approval', { timeout: STORE_CASE_TIMEOUT }, () => {
	it("a design approved, then its source edited -> lot approve's reason names it stale and lot design --from, then approve again", () => {
		const lot = approvedThenEditedLot()

		expect(refusalsOf(lot)).toEqual([
			`design stale since its approval by orchestrator (shared ${STORE_GLOB}): the design changed since its approval: dialecte lot design ${lot.name} --from ${lot.designFile}, then approve it again`,
		])
	})
})

describe(
	'a landed lot whose design was edited after its approval',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('a landed lot, CI green, not approved, its design edited after approval -> lot status next is the design route, not approve', () => {
			const lot = landedDesignLot({ edited: true })

			expect(statusLinesOf(lot)).toEqual([
				`next: the design changed since its approval: dialecte lot design ${LOT_NAME} --from ${lot.designFile}, then approve it again`,
				CLOSE_ALSO,
			])
		})

		it("the same lot -> the lot report's next is the design's route", () => {
			const lot = landedDesignLot({ edited: true })
			const route = `the design changed since its approval: dialecte lot design ${LOT_NAME} --from ${lot.designFile}, then approve it again`

			expect({
				report: readLotReport({ lotFolder: lot.lotFolder, now: new Date() })?.next,
				filesOnly: lotStatusOf({ lotFolder: lot.lotFolder })?.next,
			}).toEqual({ report: route, filesOnly: route })
		})

		it("the same lot -> the inbox row's next is the design's route", () => {
			const lot = landedDesignLot({ edited: true })
			const route = `the design changed since its approval: dialecte lot design ${LOT_NAME} --from ${lot.designFile}, then approve it again`

			expect(
				inboxIn({ cwd: lot.repository })
					.output.split('\n')
					.some((line) => inboxLine(['0001', 'repo', 'feat/x', 'READY', route]).test(line)),
			).toBe(true)
		})

		it('the same lot, its design not edited -> lot status, the lot report, the files-only status and the inbox keep the approve line', () => {
			const lot = landedDesignLot({ edited: false })

			expect({
				status: statusLinesOf(lot),
				report: readLotReport({ lotFolder: lot.lotFolder, now: new Date() })?.next,
				filesOnly: lotStatusOf({ lotFolder: lot.lotFolder })?.next,
				inbox: inboxIn({ cwd: lot.repository })
					.output.split('\n')
					.some((line) => inboxLine(['0001', 'repo', 'feat/x', 'READY', APPROVE]).test(line)),
			}).toEqual({
				status: [`next: ${APPROVE}`, CLOSE_ALSO],
				report: APPROVE,
				filesOnly: APPROVE,
				inbox: true,
			})
		})
	},
)
