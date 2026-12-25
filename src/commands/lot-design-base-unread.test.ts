/** `lot design --waive` and `--approve` on a base whose package.json git cannot read: refused naming the read, nothing recorded. */
import { blobGoneDesignLot } from '../../test/blob-gone-lot.ts'
import { APPROVER, WAIVER_REASON } from '../../test/design-workspace.constants.ts'
import { design, designLinesOf } from '../../test/design-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const WRITE_CASES = {
	'G5 waive: the base lists package.json but its blob is gone -> exit 2, the unread line, no line appended (never "needs no design")':
		{ words: ['--waive', '--by', APPROVER, '--reason', WAIVER_REASON] },
	'G5 approve: a recorded design with a READY review, the base lists package.json but its blob is gone -> exit 2, the unread line, no line appended':
		{ words: ['--approve', '--by', APPROVER] },
}

describe(
	'lot design --waive and --approve, a base that cannot be read',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(Object.entries(WRITE_CASES))('%s', (_title, row) => {
			const lot = blobGoneDesignLot()
			const linesBefore = designLinesOf(lot).length

			expect({
				...design({ lot, words: row.words }),
				linesAppended: designLinesOf(lot).length - linesBefore,
			}).toEqual({
				exitCode: 2,
				output: `lot design: the shared areas of the base cannot be read: git show ${lot.base}:./package.json in ${lot.cwd}; nothing written`,
				linesAppended: 0,
			})
		})
	},
)
