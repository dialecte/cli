import { playedLot } from '../../test/lot-prime-workspace.ts'
/**
 * `dialecte lot renew <id> [--reason <text>] [--force] [--json]` (CB1 section 5.2, step 3), the renewals it writes:
 * due by steps, early with a reason, forced over a changed worktree, recorded already, a simulated lot, and the
 * `--json` shape. Called through its command function with `env` and `now` injected; the refusals are in
 * `lot-renew-refusals.test.ts`.
 */
import { SESSION_LATE } from '../../test/lot-session-run.constants.ts'
import {
	dueLot,
	eventsTextOf,
	observed,
	recordedOf,
	renewEventOf,
	renewOf,
	sessionStartOf,
	shownOf,
} from '../../test/lot-session-run.ts'
import { schemaCheckOf } from '../../test/lot-session-schema.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const LATE = SESSION_LATE.toISOString()

describe('lot renew, written', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('due by steps, the worktree at the last end hash with uncommitted files -> the budget event, the lines exact', () => {
		const lot = dueLot({ shape: 'at-hash' })

		expect(
			observed(function answer() {
				const result = renewOf({ lot })
				return { ...shownOf(result), recorded: recordedOf(lot) }
			}),
		).toEqual({
			exitCode: 0,
			lines: [
				`${lot.name} renew due (budget) · 2 step(s), 0 review round(s)`,
				`next: dialecte lot prime ${lot.name}`,
			],
			recorded: [renewEventOf({ name: lot.name, fields: {} })],
		})
	})

	it('below the budget with --reason "context 150k" -> written, due null', () => {
		const lot = playedLot({ moves: [] })

		expect(
			observed(function answer() {
				const result = renewOf({ lot, words: ['--reason', 'context 150k'] })
				return { ...shownOf(result), recorded: recordedOf(lot) }
			}),
		).toEqual({
			exitCode: 0,
			lines: [
				`${lot.name} renew due (context 150k) · 0 step(s), 0 review round(s)`,
				`next: dialecte lot prime ${lot.name}`,
			],
			recorded: [
				renewEventOf({
					name: lot.name,
					fields: { reason: 'context 150k', due: null, steps: 0, rounds: 0 },
				}),
			],
		})
	})

	it('a file changed after the last end, --force -> written, forced and partial true', () => {
		const lot = dueLot({ shape: 'changed' })

		expect(
			observed(function answer() {
				const result = renewOf({ lot, words: ['--force'] })
				return { ...shownOf(result), recorded: recordedOf(lot) }
			}),
		).toEqual({
			exitCode: 0,
			lines: [
				`${lot.name} renew due (budget) · 2 step(s), 0 review round(s)`,
				`next: dialecte lot prime ${lot.name}`,
			],
			recorded: [renewEventOf({ name: lot.name, fields: { forced: true, partial: true } })],
		})
	})

	it('a simulated lot that is due -> written with partial false, no worktree behind it', () => {
		const lot = dueLot({ simulated: true })

		expect(
			observed(function answer() {
				const result = renewOf({ lot })
				return { exitCode: result.exitCode, recorded: recordedOf(lot) }
			}),
		).toEqual({
			exitCode: 0,
			recorded: [renewEventOf({ name: lot.name, fields: {} })],
		})
	})

	it('--json -> { lot, renew, written, next }, valid against lot-renew.schema.json', () => {
		const lot = dueLot({ shape: 'at-hash' })

		expect(
			observed(function answer() {
				const result = renewOf({ lot, words: ['--json'] })
				return {
					exitCode: result.exitCode,
					...schemaCheckOf({ output: result.output, name: 'lot-renew.schema.json' }),
				}
			}),
		).toEqual({
			exitCode: 0,
			faults: [],
			held: {
				lot: lot.name,
				renew: {
					at: LATE,
					reason: 'budget',
					due: 'steps',
					forced: false,
					partial: false,
					steps: 2,
					rounds: 0,
					running: null,
				},
				written: true,
				next: `dialecte lot prime ${lot.name}`,
			},
		})
	})
})

describe('lot renew, again', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('already recorded -> exit 0, nothing written; after a new session start -> writes again', () => {
		const lot = playedLot({ moves: [] })
		const words = ['--reason', 'context 150k']

		expect(
			observed(function answer() {
				renewOf({ lot, words })
				const before = eventsTextOf(lot)
				const again = shownOf(renewOf({ lot, words }))
				const afterAgain = {
					...again,
					unchanged: eventsTextOf(lot) === before,
					count: recordedOf(lot).length,
				}
				sessionStartOf({ lot })
				const third = renewOf({ lot, words })
				return { afterAgain, third: third.exitCode, count: recordedOf(lot).length }
			}),
		).toEqual({
			afterAgain: {
				exitCode: 0,
				lines: [`renew already recorded ${LATE} (context 150k): nothing written`],
				unchanged: true,
				count: 1,
			},
			third: 0,
			count: 3,
		})
	})
})
