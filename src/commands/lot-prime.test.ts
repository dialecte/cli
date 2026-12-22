/**
 * `dialecte lot prime <id> [--json]` (CB1 section 5.3, step 2): a real lot whose worktree changed after its last station
 * handed it over -> the text exact and nothing written (the lot folder and the git index byte-equal after), `--json`
 * valid against `prime.schema.json`, an unknown id exits 2, and a damaged one exits 6.
 */
import { readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

import { damagedLines, damagedLotIn } from '../../test/damaged-lot-workspace.ts'
import { indexHashOf, partialLot } from '../../test/lot-prime-workspace.ts'
import { hashTree } from '../../test/lot-report-workspace.ts'
import { createStartWorkspace } from '../../test/lot-start-workspace.ts'
import { timeAtSecond } from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { faultLinesOf, schemaFaultsOf } from '../factory/json-schema/schema-faults.ts'
import { lotPrime } from './lot-prime.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { JsonSchema } from '../factory/json-schema/json-schema.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const SCHEMA = JSON.parse(
	readFileSync(new URL('../lib/session/prime.schema.json', import.meta.url), 'utf8'),
) as JsonSchema

/** The lot folder's files and git's index, as they are now. */
function leftBy(lot: StationLot) {
	return { tree: hashTree(lot.lotFolder), index: indexHashOf({ worktree: lot.worktree }) }
}

/** The exit of an answer and its output read as JSON (the text itself when it is not JSON). */
function jsonOrText(result: CommandResult) {
	try {
		return { exitCode: result.exitCode, json: JSON.parse(result.output) as unknown }
	} catch {
		return { exitCode: result.exitCode, json: result.output }
	}
}

/** The exit and the lines of an answer. */
function linesOf(result: CommandResult) {
	return { exitCode: result.exitCode, lines: result.output.split('\n') }
}

/** The exit and the lines of an answer, beside what the lot holds after it. */
function shownAndLeft(params: { lot: StationLot; result: CommandResult }) {
	return { ...linesOf(params.result), ...leftBy(params.lot) }
}

/** The faults of a `--json` prime against the schema, beside the prime itself. */
function schemaCheckOf(output: string) {
	const json: unknown = JSON.parse(output)
	return {
		faults: faultLinesOf({
			faults: schemaFaultsOf({
				value: json,
				schema: SCHEMA,
				schemas: { 'prime.schema.json': SCHEMA },
			}),
		}),
		held: json,
	}
}

describe('lot prime, a real lot with a partial worktree', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('the text is exact, the exit 0, and the lot folder and the git index are byte-equal after the run', () => {
		const { lot, handed, now } = partialLot()
		const folder = realpathSync(lot.lotFolder)
		const before = leftBy(lot)

		expect(shownAndLeft({ lot, result: lotPrime({ cwd: lot.cwd, argv: [lot.name] }) })).toEqual({
			exitCode: 0,
			lines: [
				`${lot.name}: working since 2026-11-08T10:00:00.000Z · effort medium · design none`,
				`worktree ${lot.worktree} · branch feat/subscribe · base main aaaaaaaaaaaa`,
				'station tdd red (test-writer step 1 ended, red not proved)',
				'next: dialecte tdd red',
				`also: run the stations, then dialecte handover write <lots.json> --out ${lot.name}`,
				'scope: 1 entries',
				'  src',
				"since the lot's start:",
				`  ${timeAtSecond(2)} test-writer step 1 exit 0`,
				`session (none started: dialecte lot session ${lot.name} start): 0 steps, 0 review rounds (renew at 2 / 2) · tokens n/a`,
				`! previous attempt left a partial worktree: changed since test-writer handed it over at ${timeAtSecond(2)} (handed over ${handed.slice(0, 12)}, now ${now.slice(0, 12)}; 1 uncommitted path(s))`,
				`read: brief ${join(folder, 'brief.json')} · plan ${join(folder, 'plan.md')}`,
				`then: dialecte lot session ${lot.name} start`,
			],
			...before,
		})
	})

	it('--json parses to the prime of the lot and is valid against prime.schema.json', () => {
		const { lot, handed, now } = partialLot()

		expect(
			schemaCheckOf(lotPrime({ cwd: lot.cwd, argv: [lot.name, '--json'] }).output),
		).toMatchObject({
			faults: [],
			held: {
				lot: lot.name,
				state: 'working',
				attempt: null,
				handedOver: { partial: true, recorded: handed, current: now, uncommitted: 1 },
				thenLine: `dialecte lot session ${lot.name} start`,
			},
		})
	})
})

describe('lot prime, the refusals', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('an unknown id -> exit 2 and no prime printed', () => {
		const { lot } = partialLot()

		expect(
			shownAndLeft({ lot, result: lotPrime({ cwd: lot.cwd, argv: ['9999-no-such-lot'] }) }),
		).toMatchObject({
			exitCode: 2,
			lines: expect.not.arrayContaining([expect.stringMatching(/^then:/)]),
		})
	})

	it('--json with no id -> exit 2, the error, the usage and a null next', () => {
		const { lot } = partialLot()

		expect(jsonOrText(lotPrime({ cwd: lot.cwd, argv: ['--json'] }))).toMatchObject({
			exitCode: 2,
			json: { error: expect.any(String), usage: expect.any(String), next: null },
		})
	})

	it('extra words after the id -> exit 2', () => {
		const { lot } = partialLot()

		expect(lotPrime({ cwd: lot.cwd, argv: [lot.name, 'extra'] }).exitCode).toBe(2)
	})

	it('no id -> exit 2, the usage', () => {
		const { lot } = partialLot()

		expect(lotPrime({ cwd: lot.cwd, argv: [] }).exitCode).toBe(2)
	})

	it('a damaged lot -> exit 6, the damaged lines the other readers print', () => {
		const start = createStartWorkspace()
		const damaged = damagedLotIn({ start, kind: 'identityMissing' })

		expect(linesOf(lotPrime({ cwd: start.repository, argv: [damaged.name] }))).toEqual({
			exitCode: 6,
			lines: damagedLines(damaged),
		})
	})
})
