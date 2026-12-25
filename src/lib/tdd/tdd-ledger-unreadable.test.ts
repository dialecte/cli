/** `appendEntries` met an unreadable ledger: it reads it as empty today and would overwrite every receipt. */
import { readFileSync, writeFileSync } from 'node:fs'

import { createScratchRepository } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { appendEntries, ledgerPath, readLedger } from './tdd-files.ts'
import {
	OTHER_VERSION_LEDGER,
	RECEIPT,
	UNREADABLE_LEDGER,
} from './tdd-ledger-unreadable.constants.ts'

import { describe, expect, it } from 'vitest'

describe('appendEntries, an unreadable ledger', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each([
		{ name: 'a ledger that is no JSON', text: UNREADABLE_LEDGER },
		{ name: 'a ledger of another version', text: OTHER_VERSION_LEDGER },
	])('$name (appendEntries) -> is refused under the lock and nothing is written', ({ text }) => {
		const root = createScratchRepository()
		writeFileSync(ledgerPath(root), text)

		const reason = readLedger(root)

		const outcome = appendEntries({ root, entries: [RECEIPT] })

		expect({ outcome, text: readFileSync(ledgerPath(root), 'utf8') }).toEqual({
			outcome: { refused: 'failure' in reason ? reason.failure : '' },
			text,
		})
	})
})
