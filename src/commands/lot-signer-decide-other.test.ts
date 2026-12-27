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

describe('lot decide: the signer lines, whole', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each([
		{
			title: '--by on an unsigned state -> refused',
			words: ['open', '--by', 'person-a'],
			output: 'lot decide: unknown option --by: only fixed is signed',
		},
		{
			title: 'fixed without --by -> the usage line',
			words: ['fixed', '2'],
			output:
				'lot decide: expected <id|folder> <finding> <state...>; states: open, fix-to-verify, fixed <round> [note] --by <who>, accepted <reason>, logged <where>',
		},
	])('$title', ({ words, output }) => {
		const folder = join(realpathSync(temporaryFolder('dialecte-decide-')), 'lot')
		mkdirSync(folder)
		writeFileSync(join(folder, 'findings-ledger.md'), LEDGER)

		const result = runRecord({ cwd: folder, argv: ['decision', folder, 'R1-1', ...words] })

		expect(result).toEqual({ exitCode: 2, output })
	})
})

describe('lot choice: a not-a-lot go-ahead', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a decision reading as one -> refused, no decisions.md', () => {
		const folder = join(realpathSync(temporaryFolder('dialecte-choice-')), 'lot')
		mkdirSync(folder)

		const result = runRecord({
			cwd: folder,
			argv: ['choice', folder, '--by', 'person-a', 'not a store lot: late fixes'],
		})

		expect(result).toEqual({
			exitCode: 2,
			output:
				'lot choice: a decision that reads as a not-a-lot go-ahead is written by handover run --not-a-lot alone: nothing written',
		})
		expect(() => readFileSync(join(folder, 'decisions.md'))).toThrow('ENOENT')
	})
})
