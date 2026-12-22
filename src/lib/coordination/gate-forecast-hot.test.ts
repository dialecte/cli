/** The gate's forecast text: each pair's held line as today, then its hot row (P4). */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	SHARED_LINE10_B,
	SHARED_LINE1_A,
	SHARED_LINE2_A,
	SHARED_LINE2_B,
} from '../../../test/forecast-workspace.constants.ts'
import {
	createForecastWorkspace,
	startForecastLot,
	workInLot,
} from '../../../test/forecast-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { runGateForecast } from './gate-forecast.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ForecastTestLot } from '../../../test/forecast-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const REBASE_SUFFIX = ': the second lot to land rebases'
const ORDER_SUFFIX =
	': the owner decides the land order; the other lot waits, or goes ahead with --overlap-ok naming that order'
const HELD_MARK = 'held line'

/** A policy file holding the owner table, written whole. */
function policyOf(table: Record<string, unknown>): string {
	return `{\n  "schema": 1,\n  "settings": {\n    "hotFileOwners": ${JSON.stringify(table)}\n  }\n}\n`
}

type GateCase = {
	name: string
	work: (params: { first: ForecastTestLot; second: ForecastTestLot }) => void
	policy: string
	/** The verdict line, then the lines naming the other lot (a held line reads as its mark), from its name. */
	expected: (other: string) => string[]
}

const CASES: readonly GateCase[] = [
	{
		name: 'a clean pair whose own work shares a listed file -> the verdict, then the rebase row',
		work({ first, second }) {
			workInLot({ lot: first, files: { 'src/shared.ts': SHARED_LINE1_A } })
			workInLot({ lot: second, files: { 'src/shared.ts': SHARED_LINE10_B }, commit: true })
		},
		policy: policyOf({ 'src/shared.ts': { owner: 'E' } }),
		expected: (other) => [
			'forecast: clean',
			`! ${other}: hot src/shared.ts (owner E)${REBASE_SUFFIX}`,
		],
	},
	{
		name: 'a conflict pair on a listed file -> the verdict, the held line, then the land-order row',
		work({ first, second }) {
			workInLot({ lot: first, files: { 'src/shared.ts': SHARED_LINE2_A } })
			workInLot({ lot: second, files: { 'src/shared.ts': SHARED_LINE2_B } })
		},
		policy: policyOf({ 'src/shared.ts': { owner: 'O', side: 'write' } }),
		expected: (other) => [
			'forecast: conflict',
			HELD_MARK,
			`! ${other}: hot src/shared.ts (owner O, write side)${ORDER_SUFFIX}`,
		],
	},
	{
		name: 'a clean pair sharing a file no key matches -> the verdict only: no hot row',
		work({ first, second }) {
			workInLot({ lot: first, files: { 'src/shared.ts': SHARED_LINE1_A } })
			workInLot({ lot: second, files: { 'src/shared.ts': SHARED_LINE10_B }, commit: true })
		},
		policy: policyOf({ 'doc/**': { owner: 'D' } }),
		expected: () => ['forecast: clean'],
	},
]

/** A gate run's text, a held line read as its mark: its first lines, and any later line naming the other lot. */
function gateTextOf(params: { text: readonly string[]; other: string; head: number }): {
	head: string[]
	later: string[]
} {
	const marked = params.text.map((line) =>
		line.startsWith(`! ${params.other}: forecast `) ? HELD_MARK : line,
	)
	return {
		head: marked.slice(0, params.head),
		later: marked.slice(params.head).filter((line) => line.startsWith(`! ${params.other}: `)),
	}
}

describe("the gate's forecast, the hot rows", { timeout: STORE_CASE_TIMEOUT }, () => {
	for (const each of CASES) {
		it(each.name, () => {
			const workspace = createForecastWorkspace()
			const first = startForecastLot({ workspace, feature: 'lot-a' })
			const second = startForecastLot({ workspace, feature: 'lot-b' })
			each.work({ first, second })
			// after the lots started and worked: a refused policy file would refuse the start's settings reads
			writeFileSync(join(workspace.repository, '.git', 'dialecte-policy.json'), each.policy)

			const gate = runGateForecast({ cwd: first.worktree })

			const expected = each.expected(second.name)
			expect(
				gateTextOf({ text: gate?.text ?? [], other: second.name, head: expected.length }),
			).toEqual({
				head: expected,
				later: [],
			})
		})
	}
})
