/**
 * The step end of a `tdd red` in a lot's worktree carries the fingerprint of the lot's test code, so a test review can
 * be held to the tests it read. When that cannot be read, the end is written without it, one line says why on
 * standard error, and the red's exit does not change. A `tdd green` carries none.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { COLLECTION_EDIT_PROLOGUE } from '../../test/collection-edit.constants.ts'
import { armCollectionEdit } from '../../test/collection-edit.ts'
import { git } from '../../test/scratch-repository.ts'
import {
	capturedStandardErrorLines,
	resetCapturedStandardError,
} from '../../test/standard-error-capture.ts'
import { eventsOfStep } from '../../test/step-events-lot.ts'
import {
	ADD_CODE,
	ADD_FILE,
	ADD_TEST,
	ADD_TEST_FILE,
	TDD_NOW,
} from '../../test/step-events-tdd.constants.ts'
import { createTddLot } from '../../test/step-events-tdd.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { ownChangeOf } from '../lib/review-rounds/own-change.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StepLot } from '../../test/step-events-lot.types.ts'

vi.mock('node:fs', async (importOriginal) => {
	const { withCapturedStandardError } = await import('../../test/standard-error-capture.ts')
	const actual = await importOriginal<typeof import('node:fs')>()
	return withCapturedStandardError(actual)
})

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NO_BASE_LINE =
	'events: tests fingerprint not recorded: no base branch is found to measure the change from: name it in "dialecte.baseBranch" of package.json'

function tdd(params: { lot: StepLot; verb: 'red' | 'green' }) {
	return runTdd({ cwd: params.lot.worktree, argv: [params.verb], now: () => TDD_NOW })
}

function endOf(params: { lot: StepLot; verb: 'red' | 'green' }) {
	return eventsOfStep({ lot: params.lot, step: `tdd-${params.verb}` })
		.filter((event) => event.kind === 'step.end')
		.at(-1)
}

function testsLines(): string[] {
	return capturedStandardErrorLines().filter((line) => line.includes('tests fingerprint'))
}

describe('the tests fingerprint a tdd step records', { timeout: HELPER_SCENARIO_TIMEOUT }, () => {
	it('a red → its end carries the fingerprint of the lot test code, with no line', async () => {
		const lot = createTddLot()
		resetCapturedStandardError()

		const result = await tdd({ lot, verb: 'red' })

		expect({
			exitCode: result.exitCode,
			tests: endOf({ lot, verb: 'red' })?.tests,
			lines: testsLines(),
		}).toEqual({
			exitCode: 0,
			tests: ownChangeOf({ root: lot.worktree }).tests,
			lines: [],
		})
	})

	it('a red with no base branch → the end keeps its state hash, no tests, one line, the same exit', async () => {
		const lot = createTddLot()
		git({ root: lot.workspace.repository, args: ['branch', '-m', 'main', 'trunk'] })
		resetCapturedStandardError()

		const result = await tdd({ lot, verb: 'red' })
		const end = endOf({ lot, verb: 'red' })

		expect({
			exitCode: result.exitCode,
			stateHash: typeof end?.stateHash,
			tests: end?.tests,
			lines: testsLines(),
		}).toEqual({ exitCode: 0, stateHash: 'string', tests: undefined, lines: [NO_BASE_LINE] })
	})

	it('a red whose tree moved during the run → its end still carries the fingerprint', async () => {
		const lot = createTddLot()
		writeFileSync(join(lot.worktree, ADD_TEST_FILE), `${COLLECTION_EDIT_PROLOGUE}${ADD_TEST}`)
		// a file that is no test code: the tests fingerprint is the same before and after the move
		armCollectionEdit({ target: join(lot.worktree, '.gitignore') })

		const result = await tdd({ lot, verb: 'red' })
		const end = endOf({ lot, verb: 'red' })

		expect({ exitCode: result.exitCode, outcome: end?.outcome, tests: end?.tests }).toEqual({
			exitCode: 1,
			outcome: 'tree moved',
			tests: ownChangeOf({ root: lot.worktree }).tests,
		})
	})

	it('a green → its end carries none', async () => {
		const lot = createTddLot()
		await tdd({ lot, verb: 'red' })
		writeFileSync(join(lot.worktree, ADD_FILE), ADD_CODE)

		const result = await tdd({ lot, verb: 'green' })

		expect({ exitCode: result.exitCode, tests: endOf({ lot, verb: 'green' })?.tests }).toEqual({
			exitCode: 0,
			tests: undefined,
		})
	})
})
