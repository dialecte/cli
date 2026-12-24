/**
 * `dialecte lot session <id> start [--host <agent>] [--json]` (CB1 section 5.1, step 3), called through its command
 * function with `env` and `now` injected: the one event it writes, the host it records, the refusals (all at once,
 * nothing written), the repeated start, a start while a station runs, and the `--json` shape.
 */
import { damagedLotIn } from '../../test/damaged-lot-workspace.ts'
import { playedLot } from '../../test/lot-prime-workspace.ts'
import { SESSION_EARLY, SESSION_LATE } from '../../test/lot-session-run.constants.ts'
import {
	blockEventsFile,
	eventsTextOf,
	observed,
	folderEventsTextOf,
	jsonOrText,
	lastRunOf,
	recordedOf,
	sessionStartOf,
	shownOf,
	statusNextOf,
} from '../../test/lot-session-run.ts'
import { schemaCheckOf } from '../../test/lot-session-schema.ts'
import { createStartWorkspace } from '../../test/lot-start-workspace.ts'
import { createStationLot } from '../../test/lot-station-workspace.ts'
import { playMoves } from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { VENDOR_HOSTS } from '../lib/models/model-tiers.constants.ts'
import { lotSession } from './lot-session.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Move } from '../../test/station-records-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const MARKED = VENDOR_HOSTS.find((host) => host.processMarkers.length > 0)
const AGENT = MARKED?.agent ?? 'no-marked-agent'
const MARKER = MARKED?.processMarkers[0] ?? 'NO_MARKER'
const BUDGET = 'budget 2 steps / 2 review rounds'
const LATE = SESSION_LATE.toISOString()

/** An event the start writes, whole but for the envelope no row compares. */
function startEventOf(params: { name: string; hosts: string[]; at?: string }) {
	return {
		kind: 'lot.session-started',
		lot: params.name,
		by: 'cli',
		at: params.at ?? LATE,
		hosts: params.hosts,
	}
}

describe('lot session start, written', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('--host <agent> -> one event by cli naming that host, the two lines exact', () => {
		const lot = playedLot({ moves: [] })
		const next = statusNextOf(lot)

		expect(
			observed(function answer() {
				const result = sessionStartOf({ lot, words: ['--host', AGENT] })
				return { ...shownOf(result), recorded: recordedOf(lot) }
			}),
		).toEqual({
			exitCode: 0,
			lines: [`${lot.name} session started ${LATE} (host ${AGENT}) · ${BUDGET}`, `next: ${next}`],
			recorded: [startEventOf({ name: lot.name, hosts: [AGENT] })],
		})
	})

	it('no --host, an env with no marker -> hosts none, host unknown', () => {
		const lot = playedLot({ moves: [] })

		expect(
			observed(function answer() {
				const result = sessionStartOf({ lot, env: {} })
				return { ...shownOf(result), recorded: recordedOf(lot) }
			}),
		).toEqual({
			exitCode: 0,
			lines: [
				`${lot.name} session started ${LATE} (host unknown) · ${BUDGET}`,
				`next: ${statusNextOf(lot)}`,
			],
			recorded: [startEventOf({ name: lot.name, hosts: [] })],
		})
	})

	it("no --host, an env holding the first marked host's marker -> that host", () => {
		const lot = playedLot({ moves: [] })

		expect(
			observed(function answer() {
				const result = sessionStartOf({ lot, env: { [MARKER]: '1' } })
				return { ...shownOf(result), recorded: recordedOf(lot) }
			}),
		).toEqual({
			exitCode: 0,
			lines: [
				`${lot.name} session started ${LATE} (host ${AGENT}) · ${BUDGET}`,
				`next: ${statusNextOf(lot)}`,
			],
			recorded: [startEventOf({ name: lot.name, hosts: [AGENT] })],
		})
	})

	it('--json -> { lot, session: { at, hosts }, written, next }, valid against lot-session.schema.json', () => {
		const lot = playedLot({ moves: [] })
		const next = statusNextOf(lot)

		expect(
			observed(function answer() {
				const result = sessionStartOf({ lot, words: ['--host', AGENT, '--json'] })
				return {
					exitCode: result.exitCode,
					...schemaCheckOf({ output: result.output, name: 'lot-session.schema.json' }),
				}
			}),
		).toEqual({
			exitCode: 0,
			faults: [],
			held: { lot: lot.name, session: { at: LATE, hosts: [AGENT] }, written: true, next },
		})
	})
})

describe('lot session start, again', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('twice with nothing between -> the second exit 0, nothing written, one event', () => {
		const lot = playedLot({ moves: [] })

		expect(
			observed(function answer() {
				sessionStartOf({ lot, words: ['--host', AGENT] })
				const before = eventsTextOf(lot)
				const second = shownOf(sessionStartOf({ lot, words: ['--host', AGENT] }))
				return { ...second, unchanged: eventsTextOf(lot) === before, recorded: recordedOf(lot) }
			}),
		).toEqual({
			exitCode: 0,
			lines: [`session already started ${LATE}, nothing since: nothing written`],
			unchanged: true,
			recorded: [startEventOf({ name: lot.name, hosts: [AGENT] })],
		})
	})

	it('twice with nothing between, the second with other hosts -> two events, the second with the new hosts', () => {
		const lot = playedLot({ moves: [] })

		expect(
			observed(function answer() {
				sessionStartOf({ lot, env: {} })
				const second = sessionStartOf({ lot, words: ['--host', AGENT] })
				return { exitCode: second.exitCode, recorded: recordedOf(lot) }
			}),
		).toEqual({
			exitCode: 0,
			recorded: [
				startEventOf({ name: lot.name, hosts: [] }),
				startEventOf({ name: lot.name, hosts: [AGENT] }),
			],
		})
	})

	it('twice with a station end between -> two events', () => {
		const lot = playedLot({ moves: [] })

		expect(
			observed(function answer() {
				sessionStartOf({ lot, now: SESSION_EARLY })
				playMoves({ lot, moves: [{ station: 'implementer', step: 1, exit: 0 }] })
				const second = sessionStartOf({ lot })
				return { exitCode: second.exitCode, recorded: recordedOf(lot) }
			}),
		).toEqual({
			exitCode: 0,
			recorded: [
				startEventOf({ name: lot.name, hosts: [], at: SESSION_EARLY.toISOString() }),
				startEventOf({ name: lot.name, hosts: [] }),
			],
		})
	})
})

describe('lot session start, the refusals', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('--host nope on a canceled lot -> both refusals in one exit 2, nothing written', () => {
		const lot = createStationLot({ state: 'canceled' })

		expect(
			observed(function answer() {
				const result = sessionStartOf({ lot, words: ['--host', 'nope'] })
				return { ...shownOf(result), file: eventsTextOf(lot) }
			}),
		).toEqual({
			exitCode: 2,
			lines: [
				`lot ${lot.name} is canceled: no session to start`,
				`unknown host nope: one of ${VENDOR_HOSTS.map((host) => host.agent).join(', ')}`,
			],
			file: '',
		})
	})

	const USAGES: Array<{ name: string; argv: (lot: string) => string[] }> = [
		{ name: 'lot session', argv: () => [] },
		{ name: 'lot session <id>', argv: (lot) => [lot] },
		{ name: 'lot session <id> stop', argv: (lot) => [lot, 'stop'] },
	]
	for (const usage of USAGES)
		it(`${usage.name} -> exit 2, the usage, nothing written`, () => {
			const lot = playedLot({ moves: [] })

			expect(
				observed(function answer() {
					const result = lotSession({ cwd: lot.cwd, argv: usage.argv(lot.name), env: {} })
					return { result, file: eventsTextOf(lot) }
				}),
			).toEqual({ result: { exitCode: 2, output: renderLotUsage() }, file: '' })
		})

	it('a damaged lot -> exit 2 naming the damage', () => {
		const start = createStartWorkspace()
		const damaged = damagedLotIn({ start, kind: 'identityMissing' })
		const before = folderEventsTextOf(damaged.lotFolder)

		expect(
			observed(function answer() {
				const result = shownOf(
					lotSession({
						cwd: start.repository,
						argv: [damaged.name, 'start'],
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

	it('--json with no sub-verb -> exit 2, the error names the usage, next null', () => {
		const lot = playedLot({ moves: [] })

		expect(
			observed(function answer() {
				const result = lotSession({ cwd: lot.cwd, argv: [lot.name, '--json'], env: {} })
				return { exitCode: result.exitCode, json: jsonOrText(result) }
			}),
		).toEqual({
			exitCode: 2,
			json: {
				schema: 1,
				error: 'lot session takes <id> start',
				usage: expect.any(String),
				next: null,
			},
		})
	})

	it('an events file that cannot be written (a folder at its path) -> exit 1 naming the file', () => {
		const lot = playedLot({ moves: [] })
		blockEventsFile(lot)

		expect(
			observed(function answer() {
				return sessionStartOf({ lot })
			}),
		).toEqual({ exitCode: 1, output: expect.stringContaining(lot.eventsFile) })
	})
})

describe('lot session start, a station of the lot is open', { timeout: STORE_CASE_TIMEOUT }, () => {
	const OPEN: Array<{
		name: string
		station: 'implementer' | 'reviewer'
		move: Move
		end: (params: { run: string; name: string }) => string
	}> = [
		{
			name: 'an implementer start',
			station: 'implementer',
			move: { open: 'implementer', step: 1 },
			end: ({ run, name }) => `dialecte lot station ${name} end implementer --run ${run}`,
		},
		{
			name: 'a reviewer start',
			station: 'reviewer',
			move: { open: 'reviewer', round: 1 },
			end: ({ run, name }) =>
				`dialecte lot station ${name} end reviewer --run ${run} --verdict <approve|fix-then-repass>`,
		},
	]
	for (const row of OPEN)
		it(`${row.name} open -> exit 2, the open-station line with its end command, nothing written`, () => {
			const lot = playedLot({ moves: [row.move] })
			const { run, at } = lastRunOf(lot)
			const before = eventsTextOf(lot)

			expect(
				observed(function answer() {
					const result = sessionStartOf({ lot })
					return { ...shownOf(result), unchanged: eventsTextOf(lot) === before }
				}),
			).toEqual({
				exitCode: 2,
				lines: [
					`the ${row.station} station of ${lot.name} is open (run ${run}, started ${at}): a session starts between stations: end it first, from the lot's worktree ${lot.worktree}: ${row.end({ run, name: lot.name })}`,
				],
				unchanged: true,
			})
		})
})
