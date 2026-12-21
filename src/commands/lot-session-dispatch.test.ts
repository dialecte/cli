/**
 * The dispatch of the session verbs of `dialecte lot` (CB1 section 5, D17): each verb a lot session or its starter runs
 * is reached through `runLot`, answers from its own command and is listed in the usage. These steps: `prime`, `session`, `renew`.
 */
import { playedLot } from '../../test/lot-prime-workspace.ts'
import { eventsTextOf } from '../../test/lot-session-run.ts'
import { createStationLot, workplaceOf } from '../../test/lot-station-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { VENDOR_HOSTS } from '../lib/models/model-tiers.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The text read as JSON; the text itself when it is not JSON (so a refusal fails on the assertion). */
function jsonOrText(text: string): unknown {
	try {
		return JSON.parse(text)
	} catch {
		return text
	}
}

describe('runLot, the prime verb', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('prime <id> -> the prime of the lot (exit 0, its state line first, its then line last)', () => {
		const lot = playedLot({ moves: [] })

		function answer() {
			const result = runLot({ cwd: lot.cwd, argv: ['prime', lot.name] })
			const lines = result.output.split('\n')
			return { exitCode: result.exitCode, first: lines[0], last: lines.at(-1) }
		}

		expect(answer()).toEqual({
			exitCode: 0,
			first: expect.stringMatching(new RegExp(`^${lot.name}: working since `)),
			last: `then: dialecte lot session ${lot.name} start`,
		})
	})

	it('prime <id> --json -> the prime as JSON', () => {
		const lot = playedLot({ moves: [] })

		function answer() {
			const result = runLot({
				cwd: lot.cwd,
				argv: ['prime', lot.name, '--json'],
			})
			return { exitCode: result.exitCode, json: jsonOrText(result.output) }
		}

		expect(answer()).toMatchObject({
			exitCode: 0,
			json: { lot: lot.name, state: 'working' },
		})
	})

	it('prime with no id -> exit 2 and the usage, which lists the prime line', () => {
		const lot = playedLot({ moves: [] })

		function answer() {
			return runLot({ cwd: lot.cwd, argv: ['prime'] })
		}

		expect(answer()).toEqual({ exitCode: 2, output: renderLotUsage() })
		expect(renderLotUsage()).toContain('prime <id> [--json]')
	})

	it('prime of an unknown id -> exit 2, the refusal naming the id', () => {
		const lot = playedLot({ moves: [] })

		function answer() {
			return runLot({ cwd: lot.cwd, argv: ['prime', '9999-no-such-lot'] })
		}

		expect({
			exitCode: answer().exitCode,
			names: answer().output.includes('9999-no-such-lot'),
		}).toEqual({
			exitCode: 2,
			names: true,
		})
	})
})

describe('runLot, the session verb', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('session <id> start --host <agent> -> the start is recorded (exit 0, the started line first)', () => {
		const lot = playedLot({ moves: [] })
		const agent = VENDOR_HOSTS[0]?.agent ?? 'no-agent'

		function answer() {
			const result = runLot({
				cwd: lot.cwd,
				argv: ['session', lot.name, 'start', '--host', agent],
			})
			return { exitCode: result.exitCode, first: result.output.split('\n')[0] }
		}

		expect(answer()).toEqual({
			exitCode: 0,
			first: expect.stringMatching(
				new RegExp(
					`^${lot.name} session started \\S+ \\(host ${agent}\\) · budget 2 steps / 2 review rounds$`,
				),
			),
		})
	})

	it('session <id> start --json -> the start as JSON', () => {
		const lot = playedLot({ moves: [] })

		function answer() {
			const result = runLot({
				cwd: lot.cwd,
				argv: ['session', lot.name, 'start', '--json'],
			})
			return { exitCode: result.exitCode, json: jsonOrText(result.output) }
		}

		expect(answer()).toMatchObject({
			exitCode: 0,
			json: { lot: lot.name, written: true },
		})
	})

	it('session with no id -> exit 2 and the usage, which lists the session line', () => {
		const lot = playedLot({ moves: [] })

		function answer() {
			return runLot({ cwd: lot.cwd, argv: ['session'] })
		}

		expect(answer()).toEqual({ exitCode: 2, output: renderLotUsage() })
		expect(renderLotUsage()).toContain('session <id> start [--host <agent>] [--json]')
	})
})

describe('runLot, the renew verb', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('renew <id> --reason <why> -> the renewal is recorded (exit 0, the renew line first)', () => {
		const lot = createStationLot({ simulated: true })

		function answer() {
			const result = runLot({
				cwd: lot.cwd,
				argv: ['renew', lot.name, '--reason', 'why'],
			})
			return { exitCode: result.exitCode, first: result.output.split('\n')[0] }
		}

		expect(answer()).toEqual({
			exitCode: 0,
			first: `${lot.name} renew due (why) · 0 step(s), 0 review round(s)`,
		})
	})

	it('renew with no id -> exit 2 and the usage, which lists the renew line', () => {
		const lot = playedLot({ moves: [] })

		function answer() {
			return runLot({ cwd: lot.cwd, argv: ['renew'] })
		}

		expect(answer()).toEqual({ exitCode: 2, output: renderLotUsage() })
		expect(renderLotUsage()).toContain('renew <id> [--reason <text>] [--force] [--json]')
	})

	it("renew <id> from the main checkout -> the place refusal naming the lot's worktree, exit 2, the events file unchanged", () => {
		const lot = createStationLot()
		workplaceOf({ lot })
		const before = eventsTextOf(lot)

		function answer() {
			return runLot({
				cwd: lot.cwd,
				argv: ['renew', lot.name, '--reason', 'why'],
			})
		}

		expect({ result: answer(), file: eventsTextOf(lot) }).toEqual({
			result: {
				exitCode: 2,
				output: `lot renew writes into lot ${lot.name}: run it in its worktree: cd ${lot.worktree} && npx --no-install dialecte lot renew ${lot.name} --reason why`,
			},
			file: before,
		})
	})
})
