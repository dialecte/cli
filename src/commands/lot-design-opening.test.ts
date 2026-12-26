/**
 * `dialecte lot design <id>` on a READY review written under a title (VDF-1): its key lines are not in its opening lines,
 * so it is not read, and the approval refuses it by name until a new review supersedes it.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { APPROVER } from '../../test/design-workspace.constants.ts'
import { design, designLinesOf, designLot, saveVerdict } from '../../test/design-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { DesignLot } from '../../test/design-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const TITLED_NAME = 'critic-1.md'
const NEW_NAME = 'critic-2.md'

/** The sha256 of a file's bytes. */
function hashOfFile(file: string): string {
	return createHash('sha256').update(readFileSync(file)).digest('hex')
}

/** The first 12 characters of the recorded design's sha256. */
function designShortOf(lot: DesignLot): string {
	return hashOfFile(lot.designFile).slice(0, 12)
}

/** A lot whose design is recorded, with a READY review written under a title in `folder`, else beside the design. */
function titledLot(params: { folderOf?: (lot: DesignLot) => string } = {}): {
	lot: DesignLot
	review: string
} {
	const lot = designLot()
	expect(design({ lot, words: ['--from', lot.designFile] }).exitCode).toBe(0)
	const folder = params.folderOf?.(lot) ?? dirname(lot.designFile)
	const file = join(folder, TITLED_NAME)
	writeFileSync(file, `# Review\nDesign: ${designShortOf(lot)}\nVerdict: READY\n\nThe review.\n`)
	return { lot, review: realpathSync(file) }
}

/** The refusal of the titled review, its `Design:` line the first below its opening lines. */
function misplacedRefusal(params: { lot: DesignLot; review: string }): string {
	const short = designShortOf(params.lot)
	const review = hashOfFile(params.review).slice(0, 12)
	return `lot design: ${TITLED_NAME} holds a Design: line at line 2, outside its opening lines, so its verdict is not read for design ${short} of ${params.lot.name}: if the design passes, a reviewer saves a new review whose first lines are "Design: ${short}", "Verdict: READY" and "Supersedes: ${review}", or waive; nothing written`
}

const APPROVE_WORDS = ['--approve', '--by', APPROVER]

const refusedCases = [
	{
		name: 'V-1: a READY under a title -> exit 2, the review and the line named',
		arrange: () => ({ ...titledLot(), words: APPROVE_WORDS }),
	},
	{
		name: 'V-2: beside a good READY that does not name it -> exit 2, the first named',
		arrange: () => {
			const titled = titledLot()
			saveVerdict({ designFile: titled.lot.designFile, name: NEW_NAME })
			return { ...titled, words: APPROVE_WORDS }
		},
	},
	{
		name: 'V-4: given by --verdict from another folder -> exit 2, the same line',
		arrange: () => {
			const titled = titledLot({ folderOf: (lot) => lot.reviewFolder })
			return { ...titled, words: [...APPROVE_WORDS, '--verdict', titled.review] }
		},
	},
]

describe('lot design - a review read in its opening lines', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(refusedCases)('$name', ({ arrange }) => {
		const { lot, review, words } = arrange()

		expect(design({ lot, words })).toEqual({
			exitCode: 2,
			output: misplacedRefusal({ lot, review }),
		})
		expect(designLinesOf(lot)).toHaveLength(1)
		expect(existsSync(join(lot.lotFolder, STORE_FILES.designReviews))).toBe(false)
	})

	it('V-3: then a READY with the three lines the refusal printed -> approved on it alone', () => {
		const { lot, review } = titledLot()
		const refused = design({ lot, words: APPROVE_WORDS })
		const printed = [...refused.output.matchAll(/"([^"]*)"/g)].map((match) => match[1])
		expect(printed).toEqual([
			`Design: ${designShortOf(lot)}`,
			'Verdict: READY',
			`Supersedes: ${hashOfFile(review).slice(0, 12)}`,
		])
		const later = join(dirname(lot.designFile), NEW_NAME)
		writeFileSync(later, `${printed.join('\n')}\n\nThe review.\n`)

		expect(design({ lot, words: APPROVE_WORDS }).exitCode).toBe(0)
		expect(designLinesOf(lot).at(-1)).toEqual(
			expect.objectContaining({
				kind: 'approved',
				reviews: [{ name: NEW_NAME, hash: hashOfFile(later) }],
			}),
		)
	})

	it('V-5: the standing and --json -> verdict not read with the line, blocked', () => {
		const { lot } = titledLot()

		expect(design({ lot, words: [] }).output.split('\n')).toContain(
			`verdict not read (line 2 is outside the opening lines) in ${TITLED_NAME}`,
		)
		expect(JSON.parse(design({ lot, words: ['--json'] }).output)).toEqual(
			expect.objectContaining({ verdict: { state: 'blocked', files: [TITLED_NAME] } }),
		)
	})
})
