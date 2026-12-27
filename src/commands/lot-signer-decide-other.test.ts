/**
 * R25: the other decide kinds stay unsigned (SGN-1 step 7, D3b): a `--by` on `open`, `fix-to-verify`, `accepted` or
 * `logged` is refused as unknown, the ledger unchanged.
 */
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runRecord } from './record.ts'

import { describe, expect, it } from 'vitest'

const LEDGER = [
	'# Findings ledger - lot',
	'',
	'| id | round | severity | file:line | finding | state |',
	'|---|---|---|---|---|---|',
	'| R1-1 | 1 | nit | src/a.ts:1 | first | open |',
	'',
].join('\n')

const ROWS = [
	{ state: ['open'] },
	{ state: ['fix-to-verify'] },
	{ state: ['accepted', 'out of scope'] },
	{ state: ['logged', 'CORE_BACKLOG'] },
]

describe('lot decide: only fixed takes --by', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$state.0 with --by -> refused as unknown, nothing written', ({ state }) => {
		const folder = join(realpathSync(temporaryFolder('dialecte-decide-')), 'lot')
		mkdirSync(folder)
		const file = join(folder, 'findings-ledger.md')
		writeFileSync(file, LEDGER)

		const result = runRecord({
			cwd: folder,
			argv: ['decision', folder, 'R1-1', ...state, '--by', 'person-a'],
		})

		expect({ ...result, ledger: readFileSync(file, 'utf8') }).toEqual({
			exitCode: 2,
			output: expect.stringMatching(/^lot decide[^\n]*unknown option --by/),
			ledger: LEDGER,
		})
	})
})
