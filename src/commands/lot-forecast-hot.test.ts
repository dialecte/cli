/** `lot forecast --json`: each pair line carries its hot entries (P4). */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	FORECAST_NOW,
	SHARED_LINE10_B,
	SHARED_LINE1_A,
} from '../../test/forecast-workspace.constants.ts'
import {
	createForecastWorkspace,
	startForecastLot,
	workInLot,
} from '../../test/forecast-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { lotForecast } from './lot-forecast.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const SHARED_POLICY =
	'{\n  "schema": 1,\n  "settings": {\n    "hotFileOwners": { "src/shared.ts": { "owner": "E" } }\n  }\n}\n'

describe('lot forecast --json', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('two open lots whose own work shares a listed file -> exit 0, the pair line carries its hot entries', () => {
		const workspace = createForecastWorkspace()
		const first = startForecastLot({ workspace, feature: 'lot-a' })
		const second = startForecastLot({ workspace, feature: 'lot-b' })
		workInLot({ lot: first, files: { 'src/shared.ts': SHARED_LINE1_A } })
		workInLot({ lot: second, files: { 'src/shared.ts': SHARED_LINE10_B }, commit: true })
		writeFileSync(join(workspace.repository, '.git', 'dialecte-policy.json'), SHARED_POLICY)

		const result = lotForecast({ cwd: first.worktree, argv: ['--json'], now: FORECAST_NOW })
		const printed = JSON.parse(result.output) as { lines: { against: string; hot?: unknown }[] }

		expect({ exitCode: result.exitCode, pair: printed.lines[1] }).toMatchObject({
			exitCode: 0,
			pair: {
				against: second.name,
				hot: [{ path: 'src/shared.ts', glob: 'src/shared.ts', owner: 'E' }],
			},
		})
	})
})
