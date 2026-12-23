/**
 * The change request's tests and docs boxes read the host's `ci-ok` result at the head (W-20): the body composed at
 * `lot land`, before CI ran, leaves them unticked; the body `lot approve` sends again ticks them once `ci-ok` is green on
 * the head; no line of either says `gate: not recorded` for a lot with no gate record.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { REVIEWER } from '../../test/lot-review.constants.ts'
import { landedLot } from '../../test/lot-review.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { prepareChangeRequest } from '../lib/change-request/change-request-sources.ts'
import { composeChangeRequest } from '../lib/change-request/compose-change-request.ts'
import { runLotApprove } from './lot-approve.ts'

import { describe, expect, it } from 'vitest'

import type { LandedLot } from '../../test/lot-review.types.ts'

const NOT_RECORDED_LINE = 'gate: not recorded'

/** The body `lot land` composes for `lot` before any CI read of its head exists (its `ci.jsonl` holds none). */
function draftBodyOf(lot: LandedLot): string {
	const prepared = prepareChangeRequest({
		lotFolder: lot.lotFolder,
		worktree: lot.worktree,
		baseRef: 'main',
		templateRefs: ['HEAD'],
	})
	if ('refusal' in prepared) throw new Error(prepared.refusal)
	const text = composeChangeRequest({
		template: prepared.template,
		sources: prepared.sources,
		nouns: prepared.nouns,
		kept: undefined,
	})
	if ('refusal' in text) throw new Error(text.refusal)
	return text.body
}

/** The body `lot approve` sends again on `lot` once `ci-ok` is green on the head. */
function approvedBodyOf(lot: LandedLot): string {
	const { host, bodies } = recordingHost({
		existing: lot.changeRequest,
		checks: {
			head: lot.head,
			state: 'green',
			failing: [],
			pending: [],
			checks: [{ name: 'ci-ok', outcome: 'passed' }],
		},
		queueKind: { kind: 'queue', noun: 'merge queue' },
	})
	const result = runLotApprove({
		cwd: lot.workspace.repository,
		argv: [LOT_NAME, '--by', REVIEWER],
		host,
		now: new Date('2026-11-23T10:00:00Z'),
	})
	expect(result.exitCode).toBe(0)
	return bodies.at(-1) ?? ''
}

describe('the change request boxes read ci-ok at the head', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('W-20 the draft composed at land: the tests and docs boxes unticked, no gate: not recorded line', () => {
		const lot = landedLot()

		const body = draftBodyOf(lot)

		expect(body).toContain('- [ ] Tests:')
		expect(body).toContain('- [ ] Documentation:')
		expect(body).not.toContain(NOT_RECORDED_LINE)
	})

	it('W-20 the body sent again at approve, ci-ok green on the head: the tests and docs boxes ticked, no gate: not recorded line', () => {
		const lot = landedLot()

		const body = approvedBodyOf(lot)

		expect(body).toContain('- [x] Tests:')
		expect(body).toContain('- [x] Documentation:')
		expect(body).not.toContain(NOT_RECORDED_LINE)
	})

	it('W-20 the read of ci-ok is kept in ci.jsonl before the body is sent (the boxes read it from there)', () => {
		const lot = landedLot()

		approvedBodyOf(lot)

		expect(readFileSync(join(lot.lotFolder, 'ci.jsonl'), 'utf8')).toContain('"ci-ok"')
	})
})
