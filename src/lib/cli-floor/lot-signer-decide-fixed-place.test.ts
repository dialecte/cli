/**
 * R24, the place cell (SGN-1 step 7, D3b): `lot decide fixed` with no `--by` from the lot's workplace is routed to the
 * main checkout with `--by <person>` on the line, through the place guard.
 */
import { realpathSync } from 'node:fs'

import { landingLotOf } from '../../../test/landing-lot.ts'
import { fromThrowaway, fromWorktree, mainLine } from '../../../test/signer-place-lines.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { placeRefusalOf } from './verb-places.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const ROWS = [
	{ title: 'from the worktree', cwdOf: fromWorktree },
	{ title: 'from a review throwaway', cwdOf: fromThrowaway },
]

describe('placeRefusalOf - lot decide fixed with no --by', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$title -> the main-checkout line asks for a person', ({ cwdOf }) => {
		const lot = landingLotOf()
		const where = {
			name: lot.name,
			main: realpathSync(lot.repository.root),
			worktree: lot.worktree,
		}

		const result = placeRefusalOf({
			cwd: cwdOf(lot),
			argv: ['decide', lot.name, 'R1-1', 'fixed', '1'],
		})

		const expected = mainLine({
			verb: 'decide fixed',
			words: (name) => `decide ${name} R1-1 fixed 1 --by <person>`,
		})
		expect(result).toEqual(expected(where))
	})
})
