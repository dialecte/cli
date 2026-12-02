/**
 * `lotState` over a lot folder read by `readCheckedLotState`: a recorded lot's landed fact that names a commit it never
 * made is no fact, so the lot reads by its transitions (LA design 3.6, row P1).
 */
import { staleLandedLotOf } from '../../../test/landing-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readCheckedLotState, registryOfLotFolder } from './lot-records.ts'
import { lotState } from './lot-state.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('lotState: a stale landed fact', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('P1: a recorded working lot whose landed fact names a commit of main it never made → working, never committed', () => {
		const { lot } = staleLandedLotOf()
		const checked = readCheckedLotState({
			lotFolder: lot.lotFolder,
			registry: registryOfLotFolder(lot.lotFolder),
		})

		expect(
			checked !== undefined && 'input' in checked ? lotState(checked.input).state : checked,
		).toBe('working')
	})
})
