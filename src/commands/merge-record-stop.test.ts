/** `lot stop` over a merges.json that is not JSON names it by its path and abandons nothing. */
import { existsSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { readyLot, stopLot } from '../../test/lot-stop-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { HANDOVER_FILES } from '../lib/handover/handover.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('lot stop over a merge record that is not JSON', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('W3: exit 2, the file named and none of its text, nothing abandoned', () => {
		const { lot } = readyLot()
		const merges = join(lot.lotFolder, HANDOVER_FILES.merges)
		// the published record is read-only
		rmSync(merges, { force: true })
		writeFileSync(merges, 'FAKE-VALUE')

		const answered = stopLot({ lot })
		const output = JSON.stringify(answered.output)

		expect({
			exitCode: answered.exitCode,
			named: output.includes('/merges.json cannot be read: it is not JSON'),
			valueShown: output.includes('FAKE-VALUE'),
			abandoned: existsSync(join(lot.lotFolder, HANDOVER_FILES.abandoned)),
		}).toEqual({ exitCode: 2, named: true, valueShown: false, abandoned: false })
	})
})
