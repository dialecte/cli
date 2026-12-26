/**
 * `tdd red` on a revised case reading a name a declined constants file lacks on the base, through a namespace import:
 * the refusal names the read and the route, as a named import does, and no red is kept.
 */
import { tddIn } from '../../test/carry-tdd-workspace.ts'
import { declinedRedReasonOf } from '../../test/declined-red.ts'
import {
	ADD_CASE,
	BASE_RED_SCENARIO_TIMEOUT,
} from '../../test/tdd-runners-base-red-workspace.constants.ts'
import { createBaseRedPackage } from '../../test/tdd-runners-base-red-workspace.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { RED_ON_BASE_FLAG } from '../lib/tdd/tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { TddReceipt } from '../lib/tdd/tdd.types.ts'

// the workspaces stub XDG_STATE_HOME into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const LIMITS_FILE = 'src/limits.constants.ts'
const BASE_CONSTANTS = 'export const BASE_LIMIT = 9\n'
const CHANGED_CONSTANTS =
	'export const BASE_LIMIT = 8\nexport const LIMITS = { negative: 1, sum: 3 }\n'
const IMPLEMENTED =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'

/** A test file of one revised case `add > one`, importing the declined file as a namespace `L`, asserting `assertion`. */
const NAMESPACE_TEST = [
	"import * as L from './limits.constants.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one', () => { expect(L.LIMITS).toEqual({ negative: 1, sum: 3 }) })",
	'})',
	'',
].join('\n')

/** The receipts the ledger holds for `label`. */
function receiptsOf(worktree: string, label: string): TddReceipt[] {
	const ledger = readLedger(worktree)
	if ('failure' in ledger) return []
	return ledger.entries.filter(
		(entry): entry is TddReceipt =>
			entry.kind !== 'freeze' && `${entry.file}::${entry.name}` === label,
	)
}

describe('tdd red: a revised case reading a declined file through a namespace import', () => {
	it(
		'a revised case reading L.LIMITS of a file modified beyond additions → refused naming the read, not a red',
		{ timeout: BASE_RED_SCENARIO_TIMEOUT },
		async () => {
			const worktree = await createBaseRedPackage({
				runner: 'vitest',
				committed: { 'src/add.ts': IMPLEMENTED, [LIMITS_FILE]: BASE_CONSTANTS },
				written: { [LIMITS_FILE]: CHANGED_CONSTANTS, 'src/add.test.ts': NAMESPACE_TEST },
				revised: [ADD_CASE],
			})

			await tddIn({ cwd: worktree, argv: ['red'] })
			const receipts = receiptsOf(worktree, ADD_CASE)
			const [judged] = receipts

			expect({
				kinds: receipts.map((receipt) => receipt.kind),
				redOnBase: judged?.flags?.includes(RED_ON_BASE_FLAG) ?? false,
				reason: judged?.reason,
				overlaid: judged?.overlaid,
			}).toEqual({
				kinds: ['refused'],
				redOnBase: false,
				reason: expect.stringContaining(declinedRedReasonOf(`LIMITS of ${LIMITS_FILE}`)),
				overlaid: undefined,
			})
		},
	)
})
