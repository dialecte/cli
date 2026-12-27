/** Status, the gate's tdd step and the hook read where a case stands alike. */
import { LOT_DOUBLE_CASE } from '../../test/accept-standing-lot.constants.ts'
import { acceptedLot } from '../../test/accept-standing-lot.ts'
import {
	checkOf,
	provenFourWays,
	rollbackThenGreen,
	unverifiedAcceptAfterRedLine,
} from '../../test/readers-agree-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => vi.unstubAllEnvs())

describe('the readers of a case agree', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('A-1 (guard): a rollback red, then a red and its green → green, the gate and the hook ok, the rollback skipped', async () => {
		const answers = await rollbackThenGreen()

		expect(answers).toEqual({
			status: ['green  src/add.test.ts::one plus two → three'],
			gate: 'passed',
			skipped: [
				'skipped  src/add.test.ts::one plus two → three  1 red receipt (production rolled back)',
			],
			hook: 0,
		})
	})

	it('A-2 (guard): green, accepted, revised and unchanged cases → the gate’s statuses, hook ok, no proofs printed', async () => {
		const answers = await provenFourWays()

		const statuses = {
			'src/add.test.ts::add > one plus two → three': 'unchanged',
			'src/add.test.ts::add > three plus one → four': 'revised',
			'src/add.test.ts::add > two plus two → four': 'accepted',
			'src/sub.test.ts::three minus one → two': 'green',
		}
		expect(answers).toEqual({
			status: statuses,
			judged: statuses,
			keys: expect.not.arrayContaining(['proofs']),
			hook: 0,
		})
	})

	it('A-3 (guard): a red, then a newer accept of an unverified entry → the status line and notes unchanged', async () => {
		const line = await unverifiedAcceptAfterRedLine()

		expect(line).toEqual({
			file: 'src/dataflow/add.test.ts',
			name: 'add > minus one plus two → one',
			project: '',
			status: 'red',
			flags: [],
			notes: ['accept without evidence: the lot store holds no accept line for it'],
			caseHash: expect.any(String),
			testFileHash: expect.any(String),
		})
	})

	it('A-4: the tdd check of a lot holds one proof per judged case, keyed by its label', async () => {
		const lot = await acceptedLot()

		const check = await checkOf(lot.worktree)

		expect([...(check.proofs ?? [])].map(([label, proof]) => [label, proof.status])).toEqual([
			['src/dataflow/add.test.ts::add > one plus two → three', 'unchanged'],
			[LOT_DOUBLE_CASE, 'accepted'],
		])
	})
})
