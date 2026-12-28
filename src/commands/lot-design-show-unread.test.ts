/** `lot design` (show) on a base whose package.json git cannot read: the views' standing, the unread line as the note, never a crash. */
import { blobGoneDesignLot } from '../../test/blob-gone-lot.ts'
import { design } from '../../test/design-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const SHOW_CASES = {
	'G8 text: a recorded design with a READY review, the base lists package.json but its blob is gone -> exit 0, the standing of the views, the unread line after it':
		{
			words: [],
			standing:
				'design not approved · shared src/lib/store/**\nverdict READY in critic-1.md\nnext: from the main checkout: dialecte lot design 0171-repo-subscribe --approve --by <who> [--reason <text>]',
			noted: true,
		},
	'G8 --json: a recorded design with a READY review, the base lists package.json but its blob is gone -> exit 0, the standing of the views as JSON, the note not in it':
		{
			words: ['--json'],
			standing:
				'{"schema":1,"design":{"required":true,"reasons":[{"kind":"shared","glob":"src/lib/store/**","path":"src"}],"state":"unapproved","by":null,"uncovered":[]},"verdict":{"state":"ready","files":["critic-1.md"]}}',
			noted: false,
		},
}

describe('lot design, a base that cannot be read', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(Object.entries(SHOW_CASES))('%s', (_title, row) => {
		const lot = blobGoneDesignLot()

		expect(design({ lot, words: row.words })).toEqual({
			exitCode: 0,
			output: row.noted
				? `${row.standing}\nthe shared areas of the base cannot be read: git show ${lot.base}:./package.json in ${lot.cwd}`
				: row.standing,
		})
	})
})
