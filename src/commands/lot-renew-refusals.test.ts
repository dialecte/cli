/**
 * `dialecte lot renew <id>` (CB1 section 5.2, step 3), the refusals: every one at once in one exit 2 with nothing
 * written, `--force` over the ones it may override, the usage forms, a closed or damaged lot, and an events file that
 * cannot be written (exit 1). Called through its command function with `env` and `now` injected.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { damagedLotIn } from '../../test/damaged-lot-workspace.ts'
import { partialLot, playedLot } from '../../test/lot-prime-workspace.ts'
import { DUE_FILE, REASON_LIMIT, SESSION_LATE } from '../../test/lot-session-run.constants.ts'
import {
	blockEventsFile,
	currentHashOf,
	dueLot,
	eventsTextOf,
	observed,
	handedByLastEndOf,
	lastRunOf,
	recordedOf,
	renewEventOf,
	folderEventsTextOf,
	renewOf,
	shownOf,
} from '../../test/lot-session-run.ts'
import { createStartWorkspace } from '../../test/lot-start-workspace.ts'
import { createStationLot } from '../../test/lot-station-workspace.ts'
import { timeAtSecond } from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { lotRenew } from './lot-renew.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

function escapedForRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const BELOW =
	'session at 0 step(s), 0 review round(s), below the budget (2 / 2): renew early with --reason <why>'
const REASON_LINE = '--reason takes one line of at most 200 characters'
function dueLinesOf(name: string) {
	return [
		`${name} renew due (budget) · 2 step(s), 0 review round(s)`,
		`next: dialecte lot prime ${name}`,
	]
}

describe('lot renew, below the budget', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('no --reason -> exit 2, the below-budget line, nothing written', () => {
		const lot = playedLot({ moves: [] })

		expect(
			observed(function answer() {
				const result = renewOf({ lot })
				return { ...shownOf(result), file: eventsTextOf(lot) }
			}),
		).toEqual({ exitCode: 2, lines: [BELOW], file: '' })
	})

	it('partial and below budget together -> both lines in one exit 2, nothing written', () => {
		const { lot, handed, now } = partialLot()
		const before = eventsTextOf(lot)

		expect(
			observed(function answer() {
				const result = renewOf({ lot })
				return { ...shownOf(result), unchanged: eventsTextOf(lot) === before }
			}),
		).toEqual({
			exitCode: 2,
			lines: [
				BELOW,
				`worktree changed since test-writer handed it over at ${timeAtSecond(2)} (handed over ${handed.slice(0, 12)}, now ${now.slice(0, 12)}): end the step first, or --force`,
			],
			unchanged: true,
		})
	})
})

describe('lot renew, the worktree', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('due, a file changed after the last end -> exit 2, the changed-since line, nothing written', () => {
		const lot = dueLot({ shape: 'changed' })
		const handed = handedByLastEndOf(lot)
		const before = eventsTextOf(lot)

		expect(
			observed(function answer() {
				const result = renewOf({ lot })
				return { ...shownOf(result), unchanged: eventsTextOf(lot) === before }
			}),
		).toEqual({
			exitCode: 2,
			lines: [
				`worktree changed since implementer handed it over at ${handed.at} (handed over ${handed.hash.slice(0, 12)}, now ${currentHashOf(lot).slice(0, 12)}): end the step first, or --force`,
			],
			unchanged: true,
		})
	})

	it('--reason on an uncommitted file no station handed over -> exit 2, the uncommitted-paths line', () => {
		const lot = playedLot({ moves: [] })
		writeFileSync(join(lot.worktree, DUE_FILE), 'a\n')

		expect(
			observed(function answer() {
				const result = renewOf({ lot, words: ['--reason', 'why'] })
				return { ...shownOf(result), file: eventsTextOf(lot) }
			}),
		).toEqual({
			exitCode: 2,
			lines: [
				'worktree has 1 uncommitted path(s) and no station handed it over: end the step first, or --force',
			],
			file: '',
		})
	})

	it('a working lot whose worktree is missing -> exit 2, its state is not known; --force -> written, forced and partial', () => {
		const lot = dueLot({ shape: 'gone' })

		expect(
			observed(function answer() {
				const refused = shownOf(renewOf({ lot }))
				const forced = renewOf({ lot, words: ['--force'] })
				return { refused, forced: forced.exitCode, recorded: recordedOf(lot) }
			}),
		).toEqual({
			refused: {
				exitCode: 2,
				lines: [
					expect.stringMatching(
						new RegExp(
							`^worktree ${escapedForRegExp(lot.worktree)}: .+: its state is not known, or --force$`,
						),
					),
				],
			},
			forced: 0,
			recorded: [renewEventOf({ name: lot.name, fields: { forced: true, partial: true } })],
		})
	})
})

describe('lot renew, a station of the lot is open', { timeout: STORE_CASE_TIMEOUT }, () => {
	const OPEN: Array<{
		name: string
		open: 'implementer' | 'reviewer'
		end: (params: { run: string; name: string }) => string
	}> = [
		{
			name: 'an implementer start open under an open question',
			open: 'implementer',
			end: ({ run, name }) => `dialecte lot station ${name} end implementer --run ${run}`,
		},
		{
			name: 'a reviewer start open',
			open: 'reviewer',
			end: ({ run, name }) =>
				`dialecte lot station ${name} end reviewer --run ${run} --verdict <approve|fix-then-repass>`,
		},
	]
	for (const row of OPEN)
		it(`${row.name} -> exit 2, the open-station line with its end command; --force -> running recorded`, () => {
			const lot = dueLot({ open: row.open, asked: row.open === 'implementer' })
			const { run, at } = lastRunOf(lot)
			const before = eventsTextOf(lot)

			expect(
				observed(function answer() {
					const refused = { ...shownOf(renewOf({ lot })), unchanged: eventsTextOf(lot) === before }
					const forced = shownOf(renewOf({ lot, words: ['--force'] }))
					return { refused, forced, recorded: recordedOf(lot) }
				}),
			).toEqual({
				refused: {
					exitCode: 2,
					lines: [
						`the ${row.open} station of ${lot.name} is open (run ${run}, started ${at}): end it first: ${row.end({ run, name: lot.name })}, or --force`,
					],
					unchanged: true,
				},
				forced: { exitCode: 0, lines: dueLinesOf(lot.name) },
				recorded: [renewEventOf({ name: lot.name, fields: { forced: true, running: run } })],
			})
		})
})

describe('lot renew, closed and damaged lots, usage', { timeout: STORE_CASE_TIMEOUT }, () => {
	for (const state of ['committed', 'canceled', 'failed'] as const)
		it(`a ${state} lot -> exit 2, nothing to renew, nothing written`, () => {
			const lot = createStationLot({ state })

			expect(
				observed(function answer() {
					const result = renewOf({ lot, words: ['--reason', 'why'] })
					return { ...shownOf(result), file: eventsTextOf(lot) }
				}),
			).toEqual({
				exitCode: 2,
				lines: [`lot ${lot.name} is ${state}: nothing to renew`],
				file: '',
			})
		})

	it('a damaged lot -> exit 2 naming the damage', () => {
		const start = createStartWorkspace()
		const damaged = damagedLotIn({ start, kind: 'identityMissing' })
		const before = folderEventsTextOf(damaged.lotFolder)

		expect(
			observed(function answer() {
				const result = shownOf(
					lotRenew({
						cwd: start.repository,
						argv: [damaged.name, '--reason', 'why'],
						env: {},
						now: SESSION_LATE,
					}),
				)
				return { ...result, unchanged: folderEventsTextOf(damaged.lotFolder) === before }
			}),
		).toEqual({
			exitCode: 2,
			lines: [expect.stringContaining(damaged.reason)],
			unchanged: true,
		})
	})

	const USAGES: Array<{ name: string; argv: (lot: string) => string[] }> = [
		{ name: 'no id', argv: () => [] },
		{ name: 'extra words', argv: (lot) => [lot, 'extra'] },
		{ name: '--reason with no value', argv: (lot) => [lot, '--reason'] },
	]
	for (const usage of USAGES)
		it(`${usage.name} -> exit 2, the usage, nothing written`, () => {
			const lot = playedLot({ moves: [] })

			expect(
				observed(function answer() {
					const result = lotRenew({ cwd: lot.cwd, argv: usage.argv(lot.name), env: {} })
					return { result, file: eventsTextOf(lot) }
				}),
			).toEqual({ result: { exitCode: 2, output: renderLotUsage() }, file: '' })
		})
})

describe('lot renew, the reason and the write', { timeout: STORE_CASE_TIMEOUT }, () => {
	const REASONS = [
		{ name: 'a 201-character reason', reason: 'a'.repeat(REASON_LIMIT + 1) },
		{ name: 'a two-line reason', reason: 'first line\nsecond line' },
	]
	for (const row of REASONS)
		it(`${row.name} -> exit 2, the one-line line, nothing written`, () => {
			const lot = playedLot({ moves: [] })

			expect(
				observed(function answer() {
					const result = renewOf({ lot, words: ['--reason', row.reason] })
					return { ...shownOf(result), file: eventsTextOf(lot) }
				}),
			).toEqual({ exitCode: 2, lines: [REASON_LINE], file: '' })
		})

	it('a 200-character reason -> written', () => {
		const lot = playedLot({ moves: [] })

		expect(
			observed(function answer() {
				const result = renewOf({ lot, words: ['--reason', 'a'.repeat(REASON_LIMIT)] })
				return { exitCode: result.exitCode, recorded: recordedOf(lot) }
			}),
		).toEqual({
			exitCode: 0,
			recorded: [expect.objectContaining({ reason: 'a'.repeat(REASON_LIMIT) })],
		})
	})

	it('an events file that cannot be written -> exit 1 naming the file', () => {
		const lot = playedLot({ moves: [] })
		blockEventsFile(lot)

		expect(
			observed(function answer() {
				return renewOf({ lot, words: ['--reason', 'why'] })
			}),
		).toEqual({ exitCode: 1, output: expect.stringContaining(lot.eventsFile) })
	})
})
