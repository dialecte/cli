/**
 * The `runner` and `effort.level` of `lot status --json` are closed enums of `lot-status.schema.json`: a real status
 * whose runner is no runner of the schema, or whose effort level is no effort of `risk-line.schema.json`, faults at that
 * field. The document is read from a real scratch lot (it passes whole), then one field is replaced.
 */
import { createStationLot } from '../../test/lot-station-workspace.ts'
import { lotStatusJsonDefFaultsOf, statusJsonOf } from '../../test/lot-status-schema.ts'
import { setIdentityEffort } from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Document = Record<string, unknown>

type EnumRow = {
	title: string
	replace: (document: Document) => Document
	faults: string[]
}

function withRunner(document: Document): Document {
	return { ...document, runner: 'robot' }
}

function withEffortLevel(document: Document): Document {
	return { ...document, effort: { ...(document.effort as Document), level: 'extreme' } }
}

const ENUM_ROWS: EnumRow[] = [
	{
		title: 'E1: runner -> robot, a word that is not manual or simulated -> faults at $.runner',
		replace: withRunner,
		faults: ['$.runner: not in enum'],
	},
	{
		title:
			'E2: effort.level -> extreme, a word that is no effort of risk-line.schema.json -> faults at $.effort',
		replace: withEffortLevel,
		faults: ['$.effort: matches none of oneOf'],
	},
]

describe('lot status --json: the closed enums', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ENUM_ROWS)('$title', (row) => {
		const lot = createStationLot()
		setIdentityEffort({ lot, level: 'medium' })
		const real = statusJsonOf(runLot({ cwd: lot.cwd, argv: ['status', lot.name, '--json'] }))

		expect({
			realFaults: real.faults,
			faults: lotStatusJsonDefFaultsOf(row.replace(real.json as Document)),
		}).toEqual({ realFaults: [], faults: row.faults })
	})
})
