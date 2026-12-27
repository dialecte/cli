/** `gate --hook` judges a closed case from the case hashes the gate step read, not from the test file's bytes. */
import {
	LOT_DOUBLE_CALL,
	LOT_DOUBLE_CASE,
	LOT_EDITED_DOUBLE_CALL,
	LOT_FILE_TEST,
	LOT_PRODUCTION,
	LOT_SUM_CALL,
} from '../../test/accept-standing-lot.constants.ts'
import { addTestOf } from '../../test/accept-standing-lot.ts'
import { hookAfterChange } from '../../test/case-hash-view-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { TDD_NEXT_STEPS } from '../lib/tdd/tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => vi.unstubAllEnvs())

const COMMENTED = addTestOf([LOT_SUM_CALL, '\t// doubling stays', LOT_DOUBLE_CALL])
const SUM_CASE = `${LOT_FILE_TEST}::add > one plus two → three`
const REORDERED_PRODUCTION =
	'export function add(left: number, right: number): number {\n\treturn right + left\n}\n'

describe(
	'gate --hook: an accepted case is judged at its case hash',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each<{ row: string; files: Record<string, string>; expected: object }>([
			{
				row: 'H-4: a comment added outside every test call, no tdd run since → ok tdd, status accepted',
				files: { [LOT_FILE_TEST]: COMMENTED },
				expected: {
					exitCode: 0,
					lines: [
						'ok    tdd  2 case(s) of the change: 1 unchanged, 1 accepted',
						`        accepted  ${LOT_DOUBLE_CASE}  existing behaviour (passes on the lot base): doubling was already right`,
					],
					status: 'accepted',
				},
			},
			{
				row: 'H-5: the same comment and a production edit → FAIL tdd: both cases stale, green again',
				files: { [LOT_FILE_TEST]: COMMENTED, [LOT_PRODUCTION]: REORDERED_PRODUCTION },
				expected: {
					exitCode: 1,
					lines: [
						'FAIL  tdd  2 case(s) of the lot not proven at the production committed',
						'gate --hook: failed at tdd',
						'--- last lines of tdd ---',
						`stale  ${SUM_CASE}`,
						`stale  ${LOT_DOUBLE_CASE}`,
						'run `dialecte tdd green` again',
					],
					status: 'accepted',
				},
			},
			{
				row: 'H-6 (guard): the accepted case’s check changed, no tdd run since → FAIL tdd',
				files: { [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL, LOT_EDITED_DOUBLE_CALL]) },
				expected: {
					exitCode: 1,
					lines: [
						`FAIL  tdd  test code changed outside tdd red: ${LOT_FILE_TEST}`,
						'gate --hook: failed at tdd',
						'--- last lines of tdd ---',
						`test edited after red  ${SUM_CASE}`,
						expect.stringContaining(
							`missing receipt  ${LOT_DOUBLE_CASE}  accept of another version of the case`,
						),
						TDD_NEXT_STEPS,
					],
					status: 'missing receipt',
				},
			},
		])('$row', async ({ files, expected }) => {
			const answer = await hookAfterChange(files)

			expect(answer).toEqual(expected)
		})
	},
)
