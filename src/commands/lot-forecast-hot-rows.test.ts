/** `lot forecast` text: the hot row after the pair line that holds hot entries, nothing after one without (P4). */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	FORECAST_NOW,
	LOCK_A,
	LOCK_B,
	SHARED_LINE10_B,
	SHARED_LINE1_A,
	SHARED_LINE2_A,
	SHARED_LINE2_B,
} from '../../test/forecast-workspace.constants.ts'
import {
	createForecastWorkspace,
	startForecastLot,
	workInLot,
} from '../../test/forecast-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { lotForecast } from './lot-forecast.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ForecastTestLot } from '../../test/forecast-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const REBASE_SUFFIX = ': the second lot to land rebases'
const ORDER_SUFFIX =
	': the owner decides the land order; the other lot waits, or goes ahead with --overlap-ok naming that order'

/** A policy file holding the owner table, written whole. */
function policyOf(table: Record<string, unknown>): string {
	return `{\n  "schema": 1,\n  "settings": {\n    "hotFileOwners": ${JSON.stringify(table)}\n  }\n}\n`
}

type RowCase = {
	name: string
	work: (params: { first: ForecastTestLot; second: ForecastTestLot }) => void
	policy: string
	exitCode: number
	/** The lines after the pair line, from the other lot's name. */
	after: (other: string) => string[]
}

const CASES: readonly RowCase[] = [
	{
		name: 'a clean pair whose own work shares a listed file -> exit 0, the rebase row right after its line, then the verdict',
		work({ first, second }) {
			workInLot({ lot: first, files: { 'src/shared.ts': SHARED_LINE1_A } })
			workInLot({ lot: second, files: { 'src/shared.ts': SHARED_LINE10_B }, commit: true })
		},
		policy: policyOf({ 'src/shared.ts': { owner: 'E' } }),
		exitCode: 0,
		after: (other) => [
			`! ${other}: hot src/shared.ts (owner E)${REBASE_SUFFIX}`,
			'forecast: clean',
		],
	},
	{
		name: 'a conflict pair on a listed file -> exit 1, the land-order row naming the side and the overlap-ok route right after its line',
		work({ first, second }) {
			workInLot({ lot: first, files: { 'src/shared.ts': SHARED_LINE2_A } })
			workInLot({ lot: second, files: { 'src/shared.ts': SHARED_LINE2_B } })
		},
		policy: policyOf({ 'src/shared.ts': { owner: 'O', side: 'read' } }),
		exitCode: 1,
		after: (other) => [
			`! ${other}: hot src/shared.ts (owner O, read side)${ORDER_SUFFIX}`,
			'forecast: conflict',
		],
	},
	{
		name: 'an exclusive pair on a listed lock file -> exit 1, the land-order row right after its line',
		work({ first, second }) {
			workInLot({ lot: first, files: { 'package-lock.json': LOCK_A } })
			workInLot({ lot: second, files: { 'package-lock.json': LOCK_B } })
		},
		policy: policyOf({ 'package-lock.json': { owner: 'E' } }),
		exitCode: 1,
		after: (other) => [
			`! ${other}: hot package-lock.json (owner E)${ORDER_SUFFIX}`,
			'forecast: exclusive',
		],
	},
	{
		name: 'a clean pair sharing a file no key matches -> exit 0, no hot row: the verdict follows its line',
		work({ first, second }) {
			workInLot({ lot: first, files: { 'src/shared.ts': SHARED_LINE1_A } })
			workInLot({ lot: second, files: { 'src/shared.ts': SHARED_LINE10_B }, commit: true })
		},
		policy: policyOf({ 'doc/**': { owner: 'D' } }),
		exitCode: 0,
		after: () => ['forecast: clean'],
	},
]

describe('lot forecast, the hot rows', { timeout: STORE_CASE_TIMEOUT }, () => {
	for (const each of CASES) {
		it(each.name, () => {
			const workspace = createForecastWorkspace()
			const first = startForecastLot({ workspace, feature: 'lot-a' })
			const second = startForecastLot({ workspace, feature: 'lot-b' })
			each.work({ first, second })
			// after the lots started and worked: a refused policy file would refuse the start's settings reads
			writeFileSync(join(workspace.repository, '.git', 'dialecte-policy.json'), each.policy)

			const result = lotForecast({ cwd: first.worktree, argv: [], now: FORECAST_NOW })
			const lines = result.output.trim().split('\n')
			const pairAt = lines.findIndex((line) => line.startsWith(`${second.name}: `))

			expect({ exitCode: result.exitCode, after: lines.slice(pairAt + 1) }).toEqual({
				exitCode: each.exitCode,
				after: each.after(second.name),
			})
		})
	}
})
