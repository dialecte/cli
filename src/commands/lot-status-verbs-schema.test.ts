/**
 * The three verbs that print a lot's status (`lot status`, `lot wait`, `lot stop`) print the one schema's documents:
 * version 1, the forecast only where the verb computes it. `lot stop --json` prints the shape of each way a stop ends:
 * a damaged lot moved aside, a lot gone or damaged after the stop (same exit as the text form).
 */
import { rmSync } from 'node:fs'
import { join } from 'node:path'

import { damagedLotIn } from '../../test/damaged-lot-workspace.ts'
import { damageLot } from '../../test/keep-decision-workspace.ts'
import { startRealLot } from '../../test/lot-handover-workspace.ts'
import { createStartWorkspace } from '../../test/lot-start-workspace.ts'
import { statusJsonOf } from '../../test/lot-status-schema.ts'
import { stopLot, stopOf } from '../../test/lot-stop-workspace.ts'
import { createWaitTime } from '../../test/simulated-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { NEXT_COMMANDS, RECORD_DAMAGE_REASONS } from '../lib/store/store.constants.ts'
import { waitLot } from './lot-wait.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LotHandoverWorkspace } from '../../test/lot-handover-workspace.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type VerbRow = {
	verb: string
	/** Whether the verb computes the forecast, so its status shows it. */
	forecast: boolean
	run: (lot: LotHandoverWorkspace) => Promise<CommandResult> | CommandResult
}

const VERB_ROWS: VerbRow[] = [
	{
		verb: 'lot status',
		forecast: true,
		run: (lot) => runLot({ cwd: lot.start.cwd, argv: ['status', lot.lotName, '--json'] }),
	},
	{
		verb: 'lot wait --timeout 0',
		forecast: false,
		run(lot) {
			const time = createWaitTime()
			return waitLot({
				cwd: lot.start.cwd,
				argv: [lot.lotName, '--timeout', '0', '--json'],
				clock: time.clock,
				sleep: time.sleep,
			})
		},
	},
	{
		verb: 'lot stop',
		forecast: false,
		run: (lot) => stopLot({ lot, json: true }),
	},
]

describe('the verbs that print a lot status', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(VERB_ROWS)(
		'$verb --json of a working lot -> version 1, no fault, the forecast only where computed',
		async (row) => {
			const lot = startRealLot()
			const result = await row.run(lot)
			const { faults, json } = statusJsonOf(result)

			expect({
				faults,
				version: (json as { schema?: unknown }).schema,
				forecast: 'forecast' in (json as object),
			}).toEqual({ faults: [], version: 1, forecast: row.forecast })
		},
	)
})

/** What a stop answered, and the name of the lot it stopped. */
type StopRun = { result: CommandResult; lotName: string }

type StopRow = {
	title: string
	/** The stop under test, run with or without `--json`. */
	run: (params: { json: boolean }) => StopRun
	exitCode: number
	/** The document the `--json` form prints for the stopped lot. */
	document: (lotName: string) => Record<string, unknown>
}

/** A real lot stopped while `afterCanceled` runs: the seam between the `canceled` transition and the second read. */
function stoppedWhile(params: {
	json: boolean
	between: (lot: LotHandoverWorkspace) => void
}): StopRun {
	const lot = startRealLot()
	const result = stopLot({
		lot,
		json: params.json,
		seams: { afterCanceled: () => params.between(lot) },
	})
	return { result, lotName: lot.lotName }
}

function goneAfterStop(params: { json: boolean }): StopRun {
	return stoppedWhile({
		...params,
		between: (lot) => rmSync(lot.lotFolder, { recursive: true, force: true }),
	})
}

function identityLostAfterStop(params: { json: boolean }): StopRun {
	return stoppedWhile({
		...params,
		between: (lot) => rmSync(join(lot.lotFolder, 'identity.json'), { force: true }),
	})
}

function transitionDamagedAfterStop(params: { json: boolean }): StopRun {
	return stoppedWhile({
		...params,
		between: (lot) => damageLot({ lotFolder: lot.lotFolder }),
	})
}

function refusedDocument(): Record<string, unknown> {
	return { schema: 1, error: expect.any(String), next: null }
}

function damagedDocument(params: { lotName: string; reason: unknown }): Record<string, unknown> {
	return {
		schema: 1,
		lot: params.lotName,
		state: 'damaged',
		reason: params.reason,
		next: NEXT_COMMANDS.stop.replace('{name}', () => params.lotName),
	}
}

const STOP_ROWS: StopRow[] = [
	{
		title: 'the whole lot folder removed after the stop',
		run: goneAfterStop,
		exitCode: 2,
		document: refusedDocument,
	},
	{
		title: 'identity.json removed after the stop',
		run: identityLostAfterStop,
		exitCode: 6,
		document: (lotName) =>
			damagedDocument({ lotName, reason: RECORD_DAMAGE_REASONS.identityUnreadable }),
	},
	{
		title: 'a transition record damaged after the stop',
		run: transitionDamagedAfterStop,
		exitCode: 6,
		document: (lotName) => damagedDocument({ lotName, reason: RECORD_DAMAGE_REASONS.at }),
	},
]

describe('lot stop --json, how a stop ends', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a damaged lot -> exit 0, the moved-aside document with version 1, no fault', () => {
		const start = createStartWorkspace()
		const lot = damagedLotIn({ start, kind: 'identityMissing' })
		const { exitCode, faults, json } = statusJsonOf(
			stopOf({ cwd: start.repository, id: lot.name, json: true }),
		)

		expect({ exitCode, faults, json }).toEqual({
			exitCode: 0,
			faults: [],
			json: {
				schema: 1,
				lot: lot.name,
				state: 'moved-aside',
				damage: lot.reason,
				folder: expect.any(String),
			},
		})
	})

	it.each(STOP_ROWS)(
		'$title -> exit $exitCode, the document of that exit with version 1, no fault',
		(row) => {
			const { result, lotName } = row.run({ json: true })
			const { exitCode, faults, json } = statusJsonOf(result)

			expect({ exitCode, faults, json }).toEqual({
				exitCode: row.exitCode,
				faults: [],
				json: row.document(lotName),
			})
		},
	)

	it.each(STOP_ROWS)('$title, without --json -> the same exit $exitCode', (row) => {
		expect(row.run({ json: false }).result.exitCode).toBe(row.exitCode)
	})
})
