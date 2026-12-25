import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { caseEventsOf, station } from '../../test/lot-station-workspace.ts'
import { reviewLot, reviewStartWords } from '../../test/runner-attestation.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { NOT_HOST_GIVEN_FIELDS } from './lot-station.constants.ts'

import { describe, expect, it } from 'vitest'

describe(
	'the command line and the registers never fill the attestation',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('A10: a runLot start with a --runner option -> a usage error, nothing written', () => {
			const lot = reviewLot()
			const before = caseEventsOf(lot).length

			const refused = station(lot, [
				...reviewStartWords({ session: 'session-r-1' }),
				'--runner',
				'session-r-1',
			])

			expect({ exitCode: refused.exitCode, written: caseEventsOf(lot).length - before }).toEqual({
				exitCode: 2,
				written: 0,
			})
		})

		it('A3: a --from file holding runner -> refused with the runner line, not the unknown-key line, exit 2, nothing written', () => {
			const lot = reviewLot()
			const file = join(lot.workspace.workspace, 'runner-start.json')
			writeFileSync(
				file,
				JSON.stringify({
					phase: 'start',
					station: 'test-reviewer',
					step: 1,
					session: 'session-r-1',
					runner: { session: 'session-r-1' },
				}),
			)
			const before = caseEventsOf(lot).length

			const refused = station(lot, ['--from', file])

			expect({
				exitCode: refused.exitCode,
				output: refused.output,
				written: caseEventsOf(lot).length - before,
			}).toEqual({
				exitCode: 2,
				output: 'lot station: refused\nrunner is written by the runner, not by a request',
				written: 0,
			})
		})

		it('the retry comparison skips runner -> NOT_HOST_GIVEN_FIELDS holds it', () => {
			expect(NOT_HOST_GIVEN_FIELDS).toContain('runner')
		})

		it('the engine-exit covered modules -> name the runner attestation module', () => {
			const covered = JSON.parse(
				readFileSync(
					join(import.meta.dirname, '..', 'lib', 'engine-exits', 'covered-modules.json'),
					'utf8',
				),
			) as string[]

			expect(covered).toContain('src/lib/events/runner-attestation.ts')
		})
	},
)
