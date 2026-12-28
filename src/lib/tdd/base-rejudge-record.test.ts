/** The record of a re-judge: its planned entries and production appended to the ledger in one write. */
import { readFileSync, writeFileSync } from 'node:fs'

import { NOW_HASH } from '../../../test/accept-standing-fixtures.constants.ts'
import { ledgerOf, receiptOf } from '../../../test/accept-standing-fixtures.ts'
import { createScratchRepository } from '../../../test/scratch-repository.ts'
import { recordRejudge } from './base-rejudge.ts'
import { ledgerPath } from './tdd-files.ts'

import { describe, expect, it } from 'vitest'

import type { TddReceipt } from './tdd.types.ts'

const BASE = 'f'.repeat(40)
const PRODUCTION = { hash: 'e'.repeat(64), base: BASE, files: { 'src/add.ts': '1'.repeat(64) } }

const EXISTING = receiptOf({ kind: 'refused', caseHash: NOW_HASH, at: '2026-11-21T10:00:00.000Z' })
const FIRST = receiptOf({ kind: 'refused', caseHash: NOW_HASH, at: '2026-11-22T10:00:00.000Z' })
const SECOND = receiptOf({ kind: 'red', caseHash: NOW_HASH, at: '2026-11-23T10:00:00.000Z' })
const UNTOUCHED = `${JSON.stringify(ledgerOf([EXISTING]))}\n`

type Row = { row: string; entries: TddReceipt[]; expected: object | string }

/** The ledger as the row compares it: its bytes against a text, else its content. */
function ledgerAsCompared(params: { root: string; expected: object | string }): unknown {
	const text = readFileSync(ledgerPath(params.root), 'utf8')
	return typeof params.expected === 'string' ? text : JSON.parse(text)
}

describe('recordRejudge', function () {
	it.each<Row>([
		{
			row: 'R1 a plan of two entries: both after the existing one, the production state under its base',
			entries: [FIRST, SECOND],
			expected: {
				version: 3,
				entries: [
					EXISTING,
					{ ...FIRST, package: '', judge: expect.any(Object) },
					{ ...SECOND, package: '', judge: expect.any(Object) },
				],
				production: { [BASE]: { [PRODUCTION.hash]: PRODUCTION.files } },
			},
		},
		{ row: "R2 an empty plan: the ledger's bytes unchanged", entries: [], expected: UNTOUCHED },
	])('$row', function (row) {
		const root = createScratchRepository()
		writeFileSync(ledgerPath(root), UNTOUCHED)

		expect({
			refused: recordRejudge({
				root,
				planned: { entries: row.entries, production: PRODUCTION },
			}),
			ledger: ledgerAsCompared({ root, expected: row.expected }),
		}).toEqual({ refused: undefined, ledger: row.expected })
	})
})
