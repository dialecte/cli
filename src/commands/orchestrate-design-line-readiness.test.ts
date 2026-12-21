/**
 * What a design approve line of the person queue would do if run now (P5, `lineReadinessOf`): judged by the verb's own
 * readers; a refusal reads as `lot design --approve` prints it for the same words, and nothing is written.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	APPROVER,
	EDITED_DESIGN_TEXT,
	NOT_READY_VERDICT_LINE,
} from '../../test/design-workspace.constants.ts'
import {
	design,
	designCopiesOf,
	designLinesOf,
	designLot,
	saveReadyVerdict,
	saveVerdict,
} from '../../test/design-workspace.ts'
import { landingLotOf } from '../../test/landing-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { placeRefusalOf } from '../lib/cli-floor/verb-places.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { lineReadinessOf } from './orchestrate-line-readiness.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { DesignLot } from '../../test/design-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const APPROVE_WORDS = ['--approve', '--by', APPROVER]

/** A lot whose design is recorded from its file, a READY review beside it unless `reviewed` is false. */
function recordedLot(params: { reviewed?: boolean } = {}): DesignLot {
	const lot = designLot()
	expect(design({ lot, words: ['--from', lot.designFile] }).exitCode).toBe(0)
	if (params.reviewed !== false) saveReadyVerdict({ designFile: lot.designFile })
	return lot
}

/** The text of the person line approving the lot's design from `folder`. */
function designLineText(params: { folder: string; name: string }): string {
	return `cd ${params.folder} && dialecte lot design ${params.name} ${APPROVE_WORDS.join(' ')}`
}

/** What the lot's folder holds that an approval would change: its design lines, copies and review copies. */
function recordsOf(lot: DesignLot) {
	const reviews = join(lot.lotFolder, STORE_FILES.designReviews)
	return {
		lines: designLinesOf(lot),
		copies: designCopiesOf(lot),
		reviews: existsSync(reviews) ? readdirSync(reviews).sort() : [],
		file: readFileSync(join(lot.lotFolder, STORE_FILES.design), 'utf8'),
	}
}

describe('lineReadinessOf - a design approve line', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('D-1 a READY review of the recorded design -> ready, verb design-approve, the design records and review copies unchanged', () => {
		const lot = recordedLot()
		const before = recordsOf(lot)

		expect(
			lineReadinessOf({
				text: designLineText({ folder: lot.cwd, name: lot.name }),
				sharedTemporaryRoots: [],
			}),
		).toEqual({ state: 'ready', verb: 'design-approve', reasons: [] })
		expect(recordsOf(lot)).toEqual(before)
	})

	it.each([
		{
			title: 'a review that is not READY',
			spoil: (lot: DesignLot) =>
				void saveVerdict({
					designFile: lot.designFile,
					name: 'critic-2.md',
					verdict: NOT_READY_VERDICT_LINE,
				}),
		},
		{
			title: 'the source edited since recorded',
			spoil: (lot: DesignLot) => writeFileSync(lot.designFile, EDITED_DESIGN_TEXT),
		},
	])(
		'D-2 $title -> refused with the lines lot design --approve prints for the same words',
		({ spoil }) => {
			const lot = recordedLot()
			spoil(lot)
			const before = recordsOf(lot)
			const printed = design({ lot, words: APPROVE_WORDS })

			expect(printed.exitCode).toBe(2)
			expect(
				lineReadinessOf({
					text: designLineText({ folder: lot.cwd, name: lot.name }),
					sharedTemporaryRoots: [],
				}),
			).toEqual({ state: 'refused', verb: 'design-approve', reasons: printed.output.split('\n') })
			expect(recordsOf(lot)).toEqual(before)
		},
	)

	it("D-3 cd to the lot's worktree -> refused with the place guard's outside line, the host never asked", () => {
		const lot = landingLotOf()
		const guard = placeRefusalOf({
			cwd: lot.worktree,
			argv: ['design', lot.name, ...APPROVE_WORDS],
		})

		expect(guard).toBeDefined()
		expect(
			lineReadinessOf({
				text: designLineText({ folder: lot.worktree, name: lot.name }),
				sharedTemporaryRoots: [],
			}),
		).toEqual({
			state: 'refused',
			verb: 'design-approve',
			reasons: (guard?.output ?? '').split('\n'),
		})
	})
})
