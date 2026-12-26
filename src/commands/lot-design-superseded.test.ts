/**
 * `dialecte lot design <id>` on a NOT READY review and the later READY review naming it by its sha256 (G1-DV): the
 * design is approved on the READY one alone, and its standing reads READY before that.
 */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { APPROVER, NOT_READY_VERDICT_LINE } from '../../test/design-workspace.constants.ts'
import { design, designLinesOf, designLot, saveVerdict } from '../../test/design-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { DesignLot } from '../../test/design-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const OLDER_NAME = 'critic-1.md'
const LATER_NAME = 'critic-2.md'

/** The sha256 of a file's bytes. */
function hashOfFile(file: string): string {
	return createHash('sha256').update(readFileSync(file)).digest('hex')
}

/**
 * A lot whose design is recorded, with a NOT READY review beside it and the READY review naming that file, saved in the
 * folder `laterFolderOf` gives; beside the design when it gives none.
 */
function supersededLot(params: { laterFolderOf: (lot: DesignLot) => string | undefined }): {
	lot: DesignLot
	later: string
} {
	const lot = designLot()
	expect(design({ lot, words: ['--from', lot.designFile] }).exitCode).toBe(0)
	const older = saveVerdict({
		designFile: lot.designFile,
		name: OLDER_NAME,
		verdict: NOT_READY_VERDICT_LINE,
	})
	const later = saveVerdict({
		designFile: lot.designFile,
		name: LATER_NAME,
		folder: params.laterFolderOf(lot),
		verdict: `Verdict: READY\nSupersedes: ${hashOfFile(older).slice(0, 12)}`,
	})
	return { lot, later }
}

function besideTheDesign(): undefined {
	return undefined
}

function reviewFolderOf(lot: DesignLot): string {
	return lot.reviewFolder
}

function noVerdictWords(): string[] {
	return []
}

function verdictWordsOf(file: string): string[] {
	return ['--verdict', file]
}

const approvalCases = [
	{
		name: 'V-1: both beside the design -> approved, the READY alone',
		laterFolderOf: besideTheDesign,
		namedWordsOf: noVerdictWords,
	},
	{
		name: 'V-2: the READY given by --verdict from another folder -> approved',
		laterFolderOf: reviewFolderOf,
		namedWordsOf: verdictWordsOf,
	},
]

describe('lot design - a superseded review', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(approvalCases)('$name', ({ laterFolderOf, namedWordsOf }) => {
		const { lot, later } = supersededLot({ laterFolderOf })
		const words = ['--approve', '--by', APPROVER, ...namedWordsOf(later)]

		expect(design({ lot, words }).exitCode).toBe(0)
		expect(designLinesOf(lot).at(-1)).toEqual(
			expect.objectContaining({
				kind: 'approved',
				reviews: [{ name: LATER_NAME, hash: hashOfFile(later) }],
			}),
		)
		expect(readdirSync(join(lot.lotFolder, STORE_FILES.designReviews))).toEqual([
			`${hashOfFile(later)}.md`,
		])
	})

	it('V-3: the standing before the approval -> verdict READY in the later review', () => {
		const { lot } = supersededLot({ laterFolderOf: besideTheDesign })

		expect(design({ lot, words: [] }).output.split('\n')).toContain(
			`verdict READY in ${LATER_NAME}`,
		)
	})
})
