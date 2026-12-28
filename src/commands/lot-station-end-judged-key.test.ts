/**
 * `lot station end` records `judgedKey`, the same key a whole green of the same worktree records; an end whose lot base
 * cannot be read is written without it.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { eventsOfStep } from '../../test/step-events-lot.ts'
import { ADD_CODE, ADD_FILE, TDD_NOW } from '../../test/step-events-tdd.constants.ts'
import { createTddLot } from '../../test/step-events-tdd.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readEvents } from '../lib/events/read-events.ts'
import { STACK_FILE } from '../lib/store/stack.constants.ts'
import { runLot } from './lot.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A lot's red then green, then a test-writer station started and, after `change`, ended. */
async function endAfterGreen(change: (lotFolder: string) => void) {
	const lot = createTddLot()
	await runTdd({ cwd: lot.worktree, argv: ['red'], now: () => TDD_NOW })
	writeFileSync(join(lot.worktree, ADD_FILE), ADD_CODE)
	await runTdd({ cwd: lot.worktree, argv: ['green'], now: () => TDD_NOW })
	function station(words: string[]) {
		return runLot({ cwd: lot.worktree, argv: ['station', lot.name, ...words] })
	}
	const started = station(['start', 'test-writer', '--step', '1'])
	const run = /--run (\S+)/.exec(started.output)?.[1] ?? 'no-run'
	change(lot.lotFolder)
	const ended = station(['end', 'test-writer', '--run', run])
	const end = readEvents({ file: lot.eventsFile }).events.find(
		(event) => event.kind === 'station.end',
	)
	const green = eventsOfStep({ lot, step: 'tdd-green' }).find((event) => event.kind === 'step.end')

	return {
		exit: ended.exitCode,
		written: end !== undefined,
		judgedKey: end?.judgedKey,
		greenKey: (green?.judged as { key?: string } | undefined)?.key,
	}
}

describe('lot station end: the judged key', { timeout: HELPER_SCENARIO_TIMEOUT }, () => {
	it("W5: an end after a green → judgedKey equals the green's judged.key", async () => {
		const observed = await endAfterGreen(() => undefined)

		expect(observed).toStrictEqual({
			exit: 0,
			written: true,
			judgedKey: expect.stringMatching(/^[0-9a-f]{64}$/),
			greenKey: observed.judgedKey,
		})
	})

	it('W6: the lot base cannot be read → the end is written without judgedKey', async () => {
		const observed = await endAfterGreen((lotFolder) =>
			writeFileSync(join(lotFolder, STACK_FILE), '{ torn'),
		)

		expect(observed).toMatchObject({
			exit: 0,
			written: true,
			judgedKey: undefined,
		})
	})
})
