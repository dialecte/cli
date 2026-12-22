/**
 * What an approve line of the person queue would do if run now (P5, `lineReadinessOf`): judged by the verb's own
 * readers, without running it. A refusal reads as `lot approve` prints it for the same words, the host is not asked
 * for anything the verb would not ask first, and nothing is written.
 */
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	DESIGN_TEXT,
	EDITED_DESIGN_TEXT,
	STORE_GLOB,
	STORE_NEED,
} from '../../test/design-workspace.constants.ts'
import { approvedDesign } from '../../test/design-workspace.ts'
import { recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { changeRequestLot } from '../../test/lot-describe.ts'
import {
	OTHER_PACKAGE,
	REVIEWER,
	REVIEW_CHANGE_REQUEST_NUMBER,
	REVIEW_CHANGE_REQUEST_URL,
} from '../../test/lot-review.constants.ts'
import { landedLot } from '../../test/lot-review.ts'
import { temporaryFolder, writeFiles, git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { placeRefusalOf } from '../lib/cli-floor/verb-places.ts'
import { approvalDesignOf } from '../lib/design/design-gate.ts'
import { LANDING_FILE } from '../lib/handover/land-lot.constants.ts'
import { CLI_PACKAGE } from '../lib/skills/cli-invocations.constants.ts'
import { LOT_APPROVE_LINES } from './lot-approve.constants.ts'
import { runLotApprove } from './lot-approve.ts'
import { lineReadinessOf } from './orchestrate-line-readiness.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { OrchestratePersonLinesReadiness } from '../factory/json-schema/generated/orchestrate-person-lines.schema.generated.ts'
import type { ChangeRequestChecks, HostAdapter } from '../lib/host/host.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const APPROVE_WORDS = ['lot', 'approve', LOT_NAME, '--by', REVIEWER]
const CD_REASON = 'the line does not start with cd <absolute path> &&'

/** The text of a person line: `cd <folder> && dialecte <words>`. */
function lineText(params: { folder: string; words?: string[] }): string {
	return `cd ${params.folder} && dialecte ${(params.words ?? APPROVE_WORDS).join(' ')}`
}

/** The readiness of the approve line of `lot` (its repository, or `folder`; `words` after `dialecte`). */
function readinessOf(params: {
	lot: { workspace: { repository: string } }
	host: HostAdapter
	folder?: string
	words?: string[]
}): OrchestratePersonLinesReadiness {
	const folder = params.folder ?? params.lot.workspace.repository
	return lineReadinessOf({ text: lineText({ folder, words: params.words }), host: params.host })
}

/** What `lot approve` prints for the lot's words (default: the person approving it). */
function printedOf(params: {
	lot: { workspace: { repository: string } }
	host: HostAdapter
	argv?: string[]
	cwd?: string
}): string {
	const { lot, host } = params
	return runLotApprove({
		cwd: params.cwd ?? lot.workspace.repository,
		argv: params.argv ?? [LOT_NAME, '--by', REVIEWER],
		host,
	}).output
}

/** A refusal of the approve verb whose reasons are the lines of `output`. */
function refusedAs(output: string): OrchestratePersonLinesReadiness {
	return { state: 'refused', verb: 'approve', reasons: output.split('\n') }
}

/** Green checks on `head`: one check passed. */
function greenChecks(head: string): ChangeRequestChecks {
	return {
		head,
		state: 'green',
		failing: [],
		pending: [],
		checks: [{ name: 'ci-ok', outcome: 'passed' }],
	}
}

/** Every file of a folder with its bytes, by relative path. */
function snapshotOf(folder: string): Record<string, string> {
	return Object.fromEntries(
		readdirSync(folder, { recursive: true, withFileTypes: true })
			.filter((entry) => entry.isFile())
			.map((entry) => {
				const file = join(entry.parentPath, entry.name)
				return [file.slice(folder.length), readFileSync(file, 'utf8')]
			}),
	)
}

/** A landed lot (as `landedLot`) of the cli whose main declares `STORE_GLOB` shared, its design approved for it. */
function designedLot() {
	const lot = changeRequestLot({
		mainFiles: {
			'package.json': `${JSON.stringify({ name: CLI_PACKAGE, dialecte: { risk: { high: [STORE_GLOB] } } })}\n`,
		},
	})
	const head = git({ root: lot.worktree, args: ['rev-parse', 'HEAD'] }).trim()
	const number = REVIEW_CHANGE_REQUEST_NUMBER
	const url = REVIEW_CHANGE_REQUEST_URL
	writeFileSync(
		join(lot.lotFolder, LANDING_FILE),
		JSON.stringify({
			schema: 1,
			number,
			url,
			branch: 'feat/x',
			head,
			replaced: [],
			at: '2026-11-17T00:00:00Z',
		}),
	)
	const designFile = join(temporaryFolder('line-readiness-design-'), 'DESIGN.md')
	writeFileSync(designFile, DESIGN_TEXT)
	approvedDesign({ lot: { lotFolder: lot.lotFolder, designFile }, need: STORE_NEED })
	const changeRequest = {
		number,
		url,
		title: 'feat(x): x answers one',
		body: '',
		state: 'open' as const,
		draft: true,
		queued: false,
		head,
	}
	return {
		lot,
		head,
		designFile,
		host: recordingHost({ existing: changeRequest, checks: greenChecks(head) }),
	}
}

describe('lineReadinessOf - an approve line', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('R-1 a landed lot, checks green, its design approved -> ready, verb approve', () => {
		const { lot, host } = designedLot()

		expect(readinessOf({ lot, host: host.host })).toEqual({
			state: 'ready',
			verb: 'approve',
			reasons: [],
		})
	})

	it('R-2 checks pending -> refused with the reasons approvalReadinessOf gives', () => {
		const lot = landedLot()
		const checks = { ...greenChecks(lot.head), state: 'pending' as const, pending: ['ci-ok'] }
		const { host } = recordingHost({ existing: lot.changeRequest, checks })

		expect(readinessOf({ lot, host })).toEqual({
			state: 'refused',
			verb: 'approve',
			reasons: [LOT_APPROVE_LINES.checksPending.replace('{names}', 'ci-ok')],
		})
	})

	it('R-3 its design edited after approval -> refused with the design reason (stale, the route to lot design --from)', () => {
		const { lot, host, designFile } = designedLot()
		writeFileSync(designFile, EDITED_DESIGN_TEXT)
		const design = approvalDesignOf({ lotFolder: lot.lotFolder, worktree: lot.worktree })

		expect(design?.reason).toContain('stale')
		expect(design?.reason).toContain(`lot design ${LOT_NAME} --from`)
		expect(readinessOf({ lot, host: host.host })).toEqual({
			state: 'refused',
			verb: 'approve',
			reasons: [design?.reason],
		})
	})

	it("R-4 a lot never landed -> refused with the verb's no-landing line", () => {
		const lot = landedLot()
		rmSync(join(lot.lotFolder, LANDING_FILE))
		const { host } = recordingHost({ existing: lot.changeRequest })
		const printed = printedOf({ lot, host })

		expect(printed).toBe(
			LOT_APPROVE_LINES.noLanding
				.replaceAll('{lot}', LOT_NAME)
				.replace('{changeRequestNoun}', 'change request'),
		)
		expect(readinessOf({ lot, host })).toEqual(refusedAs(printed))
	})

	it('R-5 the host refuses the change request read -> refused with lot approve: and its refusal', () => {
		const lot = landedLot()
		const { host } = recordingHost({
			existing: lot.changeRequest,
			refusals: { readChangeRequest: 'gh pr view: HTTP 502' },
		})

		expect(readinessOf({ lot, host })).toEqual({
			state: 'refused',
			verb: 'approve',
			reasons: [`${LOT_APPROVE_LINES.prefix}gh pr view: HTTP 502`],
		})
	})

	it.each([
		{
			title: 'no cd',
			line: `dialecte lot approve ${LOT_NAME} --by ${REVIEWER}`,
			reason: CD_REASON,
		},
		{
			title: 'a relative cd',
			line: `cd work && dialecte lot approve ${LOT_NAME} --by ${REVIEWER}`,
			reason: CD_REASON,
		},
		{
			title: 'cd then a semicolon',
			line: `cd /x ; dialecte lot approve ${LOT_NAME} --by ${REVIEWER}`,
			reason: CD_REASON,
		},
		{
			title: 'three commands',
			line: 'cd {repo} && lot start x; lot design y',
			reason: 'more than one command',
		},
		{ title: 'an unspaced &&', line: 'cd {repo} && a&&b', reason: 'more than one command' },
		{
			title: 'a trailing &',
			line: `cd {repo} && dialecte ${APPROVE_WORDS.join(' ')} &`,
			reason: 'more than one command',
		},
		{
			title: 'a placeholder',
			line: `cd {repo} && dialecte lot approve ${LOT_NAME} --by <who>`,
			reason: 'a placeholder <who>',
		},
		{
			title: 'a parenthesised note',
			line: `cd {repo} && dialecte ${APPROVE_WORDS.join(' ')} (night mode)`,
			reason: 'a note in the command',
		},
		{
			title: 'a # note',
			line: `cd {repo} && dialecte ${APPROVE_WORDS.join(' ')} # note`,
			reason: 'a note in the command',
		},
		{
			title: 'a relative cd and a placeholder: the cd reason first',
			line: `cd work && dialecte lot approve ${LOT_NAME} --by <who>`,
			reason: CD_REASON,
		},
		{
			title: 'a folder that does not exist',
			line: `cd {repo}-gone && dialecte ${APPROVE_WORDS.join(' ')}`,
			reason: 'the folder {repo}-gone does not exist',
		},
		{
			title: 'more than one command before a note',
			line: 'cd {repo} && lot start x; lot design y # note',
			reason: 'more than one command',
		},
		{
			title: 'a note before a placeholder',
			line: `cd {repo} && dialecte lot approve ${LOT_NAME} --by <who> (night mode)`,
			reason: 'a note in the command',
		},
		{
			title: 'a placeholder before a missing folder',
			line: `cd {repo}-gone && dialecte lot approve ${LOT_NAME} --by <who>`,
			reason: 'a placeholder <who>',
		},
	])('R-6 $title -> refused by its form, the host never asked', ({ line, reason }) => {
		const lot = landedLot()
		const repo = lot.workspace.repository
		const { host, calls } = recordingHost({ existing: lot.changeRequest })

		expect(lineReadinessOf({ text: line.replaceAll('{repo}', repo), host })).toEqual({
			state: 'refused',
			verb: null,
			reasons: [reason.replaceAll('{repo}', repo)],
		})
		expect(calls).toEqual([])
	})

	it('R-7 another lot verb -> unchecked, not an approve line, the host never asked', () => {
		const lot = landedLot()
		const { host, calls } = recordingHost({ existing: lot.changeRequest })
		const words = ['lot', 'accept', '4', '--lot', LOT_NAME, '--by', REVIEWER]

		expect(readinessOf({ lot, host, words })).toEqual({
			state: 'unchecked',
			verb: null,
			reasons: ['not an approve line'],
		})
		expect(calls).toEqual([])
	})

	it("R-8 an unknown lot id under a real cd -> refused with resolveLotPlace's line", () => {
		const lot = landedLot()
		const { host } = recordingHost({ existing: lot.changeRequest })
		const printed = printedOf({ lot, host, argv: ['no-such-lot', '--by', REVIEWER] })

		expect(printed).toBe('no lot no-such-lot')
		expect(
			readinessOf({ lot, host, words: ['lot', 'approve', 'no-such-lot', '--by', REVIEWER] }),
		).toEqual(refusedAs(printed))
	})

	it('R-9 --by orchestrator on a lot of another package -> refused with the signer refusal', () => {
		const lot = landedLot({ packageName: OTHER_PACKAGE })
		const { host } = recordingHost({ existing: lot.changeRequest, checks: greenChecks(lot.head) })
		const printed = printedOf({ lot, host, argv: [LOT_NAME, '--by', 'orchestrator'] })

		expect(printed).toBe(
			`${LOT_APPROVE_LINES.prefix}${OTHER_PACKAGE} lots are approved by a person: --by orchestrator is for the cli's own lots`,
		)
		expect(
			readinessOf({ lot, host, words: ['lot', 'approve', LOT_NAME, '--by', 'orchestrator'] }),
		).toEqual(refusedAs(printed))
	})

	it('R-10 any approve readiness -> the lot folder bytes unchanged, no ci.jsonl, nothing queued, edited or opened', () => {
		const lot = landedLot()
		const { host, calls } = recordingHost({
			existing: lot.changeRequest,
			checks: greenChecks(lot.head),
		})
		const before = snapshotOf(lot.lotFolder)
		const readiness = readinessOf({ lot, host })

		expect(readiness).toEqual({ state: 'ready', verb: 'approve', reasons: [] })
		expect(snapshotOf(lot.lotFolder)).toEqual(before)
		expect(existsSync(join(lot.lotFolder, 'ci.jsonl'))).toBe(false)
		expect(calls.filter((call) => !/^(read|checks|queue-kind) /.test(call))).toEqual([])
	})

	it('R-11 a landing with a branch and a head, no number -> refused with the landing-unfinished line, not the no-landing line', () => {
		const lot = landedLot()
		writeFileSync(
			join(lot.lotFolder, LANDING_FILE),
			JSON.stringify({ schema: 1, branch: 'feat/x', head: lot.head, at: '2026-11-17T00:00:00Z' }),
		)
		const { host } = recordingHost({ existing: lot.changeRequest })
		const printed = printedOf({ lot, host })

		expect(printed).toContain('stopped before')
		expect(readinessOf({ lot, host })).toEqual(refusedAs(printed))
	})

	it('R-12 a stopped lot -> refused with the not-approvable line, the host never asked', () => {
		const lot = landedLot({ state: 'canceled' })
		const { host, calls } = recordingHost({ existing: lot.changeRequest })
		const printed = printedOf({ lot, host })

		expect(printed).toBe(
			LOT_APPROVE_LINES.notApprovable.replace('{lot}', LOT_NAME).replace('{state}', 'canceled'),
		)
		expect(readinessOf({ lot, host })).toEqual(refusedAs(printed))
		expect(calls).toEqual([])
	})

	it('R-13 an uncommitted change in the lot worktree -> refused with the commit-first line, the host never asked', () => {
		const lot = landedLot()
		writeFiles({ root: lot.worktree, files: { 'src/new.ts': 'export {}\n' } })
		const { host, calls } = recordingHost({ existing: lot.changeRequest })
		const printed = printedOf({ lot, host })

		expect(printed).toContain('holds uncommitted changes: src/new.ts')
		expect(readinessOf({ lot, host })).toEqual(refusedAs(printed))
		expect(calls).toEqual([])
	})

	it("R-14 cd to the lot's worktree -> refused with the place guard's main-checkout line, the host never asked", () => {
		const lot = landedLot()
		const { host, calls } = recordingHost({
			existing: lot.changeRequest,
			checks: greenChecks(lot.head),
		})
		const guard = placeRefusalOf({
			cwd: lot.worktree,
			argv: ['approve', LOT_NAME, '--by', REVIEWER],
		})

		expect(guard).toBeDefined()
		expect(readinessOf({ lot, host, folder: lot.worktree })).toEqual(refusedAs(guard?.output ?? ''))
		expect(calls).toEqual([])
	})
})
