/** A red or a green a person voided weighs on no later red: neither as a rollback nor as a guard. */
import { basename } from 'node:path'

import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import {
	A4_CALL,
	A4_LABEL,
	A4_RED_AT,
	RETIRE_BUGGY,
	RETIRE_FILE,
	RETIRE_FIXED,
	RETIRE_PRODUCTION,
	SUM_CALL,
} from '../../test/retire-lot.constants.ts'
import { retireTestOf } from '../../test/retire-lot.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { stepOf } from '../../test/tdd-ledger-package.ts'
import { personAcceptIn } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import {
	A4_REVISED_PASSING_CALL,
	SOURCE_GREEN_AT,
	VOIDED_ACCEPT_AT,
	VOIDED_ACCEPT_REASON,
	VOIDED_ACCEPTED_AT,
	VOIDED_GREEN_AT,
	VOIDED_RED_AGAIN_AT,
} from '../../test/voided-lot.constants.ts'
import { provenLotOf, voidA4 } from '../../test/voided-lot.ts'
import { ROLLBACK_REFUSAL_PREFIX } from '../lib/tdd/tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StrandedLot } from '../../test/retire-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** Wrong for a negative left operand alone, a content the lot never held: A4 fails on it, the base's case passes. */
const NEVER_HELD =
	'export function add(left: number, right: number): number {\n\treturn left < 0 ? left - right : left + right\n}\n'

/** A4 alone in its file, red then green: no other case holds a receipt at the later code. */
async function provenAloneLotOf(): Promise<StrandedLot> {
	const lot = await rebuiltLot({
		committed: { [RETIRE_PRODUCTION]: RETIRE_BUGGY },
		source: { canned: true },
		rebuilt: { [RETIRE_FILE]: retireTestOf([A4_CALL]) },
		from: false,
	})
	await tddIn({ cwd: lot.worktree, argv: ['red'], now: A4_RED_AT })
	const stranded = { lot, name: basename(lot.lotFolder) }
	put({ stranded, production: RETIRE_FIXED })
	await tddIn({ cwd: lot.worktree, argv: ['green'], now: SOURCE_GREEN_AT })
	return stranded
}

function put(params: { stranded: StrandedLot; production: string }): void {
	writeFiles({
		root: params.stranded.lot.worktree,
		files: { [RETIRE_PRODUCTION]: params.production },
	})
}

async function redIn(params: { stranded: StrandedLot; now: Date }) {
	const { exitCode, output } = await tddIn({
		cwd: params.stranded.lot.worktree,
		argv: ['red'],
		now: params.now,
	})
	const lines = output.split('\n')
	return {
		exitCode,
		refused: lines.some((line) => line.startsWith(ROLLBACK_REFUSAL_PREFIX)),
		cases: lines
			.filter((line) => /^(red|accepted) {2,}/.test(line))
			.map((line) => line.split(/ {2,}/).slice(0, 2).join(' ')),
	}
}

async function gateOf(stranded: StrandedLot): Promise<string> {
	const step = await stepOf(stranded.lot.worktree)
	return step.status
}

describe('a voided receipt and the rollback', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('a green at the later code, not voided -> the red is refused over the rollback', async () => {
		const stranded = await provenLotOf()
		put({ stranded, production: RETIRE_BUGGY })

		const red = await redIn({ stranded, now: VOIDED_RED_AGAIN_AT })

		expect(red).toEqual({ exitCode: 1, refused: true, cases: [] })
	})

	it('the case voided -> the red is taken, and the gate fails until its new red has a green', async () => {
		const stranded = await provenAloneLotOf()
		put({ stranded, production: RETIRE_BUGGY })
		const voided = await voidA4({ stranded })

		const red = await redIn({ stranded, now: VOIDED_RED_AGAIN_AT })
		const owed = await gateOf(stranded)
		put({ stranded, production: RETIRE_FIXED })
		await tddIn({ cwd: stranded.lot.worktree, argv: ['green'], now: VOIDED_GREEN_AT })
		const proven = await gateOf(stranded)

		expect({ voided: voided.exitCode, red, owed, proven }).toEqual({
			voided: 0,
			red: { exitCode: 0, refused: false, cases: [`red ${A4_LABEL}`] },
			owed: 'failed',
			proven: 'passed',
		})
	})

	it("the case voided and passing -> the gate fails until a person's accept and the red recording it", async () => {
		const stranded = await provenLotOf()
		put({ stranded, production: RETIRE_BUGGY })
		writeFiles({
			root: stranded.lot.worktree,
			files: { [RETIRE_FILE]: retireTestOf([SUM_CALL, A4_REVISED_PASSING_CALL]) },
		})
		const voided = await voidA4({ stranded })

		const refused = await redIn({ stranded, now: VOIDED_RED_AGAIN_AT })
		const owed = await gateOf(stranded)
		const accept = await personAcceptIn({
			lot: stranded.lot,
			testCase: A4_LABEL,
			reason: VOIDED_ACCEPT_REASON,
			now: VOIDED_ACCEPT_AT,
		})
		const recorded = await redIn({ stranded, now: VOIDED_ACCEPTED_AT })
		const proven = await gateOf(stranded)

		expect({ voided: voided.exitCode, refused, owed, accept, recorded, proven }).toEqual({
			voided: 0,
			refused: { exitCode: 1, refused: false, cases: [] },
			owed: 'failed',
			accept: 0,
			recorded: { exitCode: 0, refused: false, cases: [`accepted ${A4_LABEL}`] },
			proven: 'passed',
		})
	})

	it.each([
		{
			id: 'not voided -> it still guards, the red refused',
			given: async (_stranded: StrandedLot) => {},
			expected: { exitCode: 1, refused: true, cases: [] },
		},
		{
			id: 'voided -> no guard, the red is taken',
			given: async (stranded: StrandedLot) => {
				await voidA4({ stranded })
			},
			expected: { exitCode: 0, refused: false, cases: [`red ${A4_LABEL}`] },
		},
	])('a green on other code, $id', async ({ given, expected }) => {
		const stranded = await provenLotOf()
		put({ stranded, production: NEVER_HELD })
		await given(stranded)

		const red = await redIn({ stranded, now: VOIDED_RED_AGAIN_AT })

		expect(red).toEqual(expected)
	})
})
