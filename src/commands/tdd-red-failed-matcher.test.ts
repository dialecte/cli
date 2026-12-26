/**
 * `tdd red` over the real vitest (rows R-1, R-2): a matcher that answers "no" is a red by assertion; a matcher that
 * breaks, a miss rethrown as a cause and a look-alike error are refused.
 */
import {
	FAILED_MATCHERS_FILES,
	MATCHER_TEST_FILE,
	REFUSED_MATCHERS_FILES,
} from '../../test/failed-matcher.constants.ts'
import { receiptsOfCase, statusLineOf } from '../../test/red-b-lot-lines.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { VITEST_START_BOUND_MS } from '../../test/test-timing.constants.ts'
import { runTdd } from './tdd.ts'

import { describe, expect, it } from 'vitest'

type Row = {
	files: Record<string, string>
	exitCode: number
	/** Each case's line, its label and detail, and the receipts it has. */
	cases: { title: string; label: 'red' | 'refused'; detail: string; receipts: string[] }[]
}

/** A case red by assertion, its matcher's first message line as the detail. */
function redCase(title: string, message: string): Row['cases'][number] {
	return { title, label: 'red', detail: `assertion: ${message}`, receipts: ['red'] }
}

/** A case refused as an error: its refusal receipt, never a red one. */
function refusedCase(title: string, message: string): Row['cases'][number] {
	return { title, label: 'refused', detail: `error (not a red): ${message}`, receipts: ['refused'] }
}

const CASES: Record<string, Row> = {
	'tdd red on failing toBeOneOf, sync, async, soft and poll matchers → each case red by assertion':
		{
			files: FAILED_MATCHERS_FILES,
			exitCode: 0,
			cases: [
				redCase('one of', 'expect(received).toBeOneOf()'),
				redCase('sync', 'sync: -1 is not 3'),
				redCase('async', 'async: -1 is not 3'),
				redCase('soft', 'sync: -1 is not 3'),
				redCase('poll', 'expect(received).toBeOneOf()'),
			],
		},
	'tdd red on a matcher that throws, one whose message throws, a rethrown miss and a hand-made look-alike → each refused as error, no red':
		{
			files: REFUSED_MATCHERS_FILES,
			exitCode: 1,
			cases: [
				refusedCase('matcher throws', 'matcher broke'),
				refusedCase('message throws', 'message broke'),
				refusedCase('rethrown', 'wrapped'),
				refusedCase('look-alike', 'look-alike'),
			],
		},
}

describe('tdd red: failed matchers', { timeout: VITEST_START_BOUND_MS }, () => {
	for (const [name, row] of Object.entries(CASES))
		it(name, async () => {
			const root = createVitestPackage({})
			writeFiles({ root, files: row.files })

			const red = await runTdd({ cwd: root, argv: ['red'], now: () => new Date() })

			const ids = row.cases.map((testCase) => `${MATCHER_TEST_FILE}::${testCase.title}`)
			const lines = red.output.split('\n')
			expect({
				exitCode: red.exitCode,
				lines: ids.map((id) => lines.find((line) => line.includes(`  ${id}  `))),
				receipts: ids.map((id) => receiptsOfCase({ root, id }).map((receipt) => receipt.kind)),
			}).toEqual({
				exitCode: row.exitCode,
				lines: row.cases.map((testCase, index) =>
					statusLineOf({ label: testCase.label, id: ids[index], detail: testCase.detail }),
				),
				receipts: row.cases.map((testCase) => testCase.receipts),
			})
		})
})
