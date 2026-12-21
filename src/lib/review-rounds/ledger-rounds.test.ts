import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { readReviewLedger } from './ledger-rounds.ts'
import { LEDGER_FILE, LEDGER_TABLE_HEAD } from './review-rounds.constants.ts'

import { describe, expect, it } from 'vitest'

/** A folder holding a ledger with the given table rows (each a whole `| ... |` line). */
function folderWith(params: { rows: string[] }): string {
	const folder = temporaryFolder('ledger-rounds-')
	writeFileSync(
		join(folder, LEDGER_FILE),
		`# ledger\n\n${LEDGER_TABLE_HEAD}${params.rows.join('\n')}\n`,
	)
	return folder
}

type Row = {
	name: string
	rows: string[]
	expected: Record<string, unknown>[]
}

const ROWS: Row[] = [
	{
		name: 'an open row → id, round, severity, at, text, state and its open severity',
		rows: ['| R1-1 | 1 | blocking | src/a.ts:10 | the guard is missing | open |'],
		expected: [
			{
				id: 'R1-1',
				round: 1,
				severity: 'blocking',
				at: 'src/a.ts:10',
				text: 'the guard is missing',
				state: 'open',
				openSeverity: 'blocking',
				fixedRound: undefined,
			},
		],
	},
	{
		name: 'a fix-to-verify row → still open, severity as the ledger spells it',
		rows: ['| R2-1 | 2 | should fix | src/b.ts:3 | a name is wrong | fix to verify |'],
		expected: [
			{
				id: 'R2-1',
				round: 2,
				severity: 'should fix',
				at: 'src/b.ts:3',
				text: 'a name is wrong',
				state: 'fix to verify',
				openSeverity: 'should fix',
				fixedRound: undefined,
			},
		],
	},
	{
		name: 'a fixed row → closed: no open severity, the round that verified it, the whole state cell',
		rows: ['| R1-2 | 1 | nit | src/c.ts:7 | a comment is stale | fixed 2 |'],
		expected: [
			{
				id: 'R1-2',
				round: 1,
				severity: 'nit',
				at: 'src/c.ts:7',
				text: 'a comment is stale',
				state: 'fixed 2',
				openSeverity: undefined,
				fixedRound: 2,
			},
		],
	},
	{
		name: 'a severity written should-fix and an escaped pipe in the file:line cell → the ledger spelling, unescaped',
		rows: ['| R1-4 | 1 | should-fix | src/e\\|x.ts:2 | text | open |'],
		expected: [
			{
				id: 'R1-4',
				severity: 'should fix',
				at: 'src/e|x.ts:2',
				openSeverity: 'should fix',
			},
		],
	},
	{
		name: 'an escaped pipe in the text → unescaped in the row read',
		rows: ['| R1-3 | 1 | nit | src/d.ts:1 | uses a \\| b in the type | open |'],
		expected: [
			{
				id: 'R1-3',
				round: 1,
				severity: 'nit',
				at: 'src/d.ts:1',
				text: 'uses a | b in the type',
				state: 'open',
				openSeverity: 'nit',
				fixedRound: undefined,
			},
		],
	},
	{
		name: 'three rows in three states → in ledger order',
		rows: [
			'| R1-1 | 1 | blocking | src/a.ts:10 | first | open |',
			'| R1-2 | 1 | nit | src/c.ts:7 | second | fixed 2 |',
			'| R2-1 | 2 | should fix | src/b.ts:3 | third | fix to verify |',
		],
		expected: [
			{ id: 'R1-1', state: 'open', openSeverity: 'blocking' },
			{ id: 'R1-2', state: 'fixed 2', openSeverity: undefined, fixedRound: 2 },
			{ id: 'R2-1', state: 'fix to verify', openSeverity: 'should fix' },
		],
	},
]

describe('readReviewLedger', () => {
	for (const row of ROWS) {
		it(row.name, () => {
			const ledger = readReviewLedger({
				folder: folderWith({ rows: row.rows }),
			})

			expect({ exists: ledger.exists, rows: ledger.rows }).toMatchObject({
				exists: true,
				rows: row.expected,
			})
			expect(ledger.rows).toHaveLength(row.expected.length)
		})
	}
})
