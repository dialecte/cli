/**
 * `gate --fast` in a lot whose gate part holds two open keys, with a configured step that skips files (`--shard`) and
 * a stand-in runner that prints one module only: the step clears the key of the file it ran, the other key stays, and
 * a second run answered from the stored record keeps the fact.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { createStepLot } from '../../test/step-events-lot.ts'
import { failureRunOf, gatePartOf, testsFileText } from '../../test/tests-record-file.ts'
import { readGateRecords } from '../lib/gate-records/gate-records.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runGate } from './gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StepLot } from '../../test/step-events-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const RAN_FILE = 'src/a.test.ts'
const OTHER_FILE = 'src/b.test.ts'
const SEEDED_AT = '2026-01-01T00:00:00.000Z'
const STEP_NAME = 'unit'

/** A stand-in for vitest: it logs its arguments and prints a passing module line for `RAN_FILE` only. */
function standIn(params: { state: string }): string {
	return `
printf '%s\\n' "$*" >> '${params.state}/calls.txt'
printf ' \\342\\234\\223 ${RAN_FILE} (2 tests)\\n'
printf ' Test Files  1 passed (1)\\n      Tests  2 passed (2)\\n'
`
}

function lotWith(params: { run: string }) {
	const state = temporaryFolder('dialecte-skips-state-')
	const lot = createStepLot({
		fast: [{ name: STEP_NAME, run: params.run, counts: 'tests' as const }],
		files: { vitest: standIn({ state }) },
	})
	return { lot, state }
}

function callsOf(state: string): string[] {
	const file = join(state, 'calls.txt')
	return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n') : []
}

/** The lot's `tests.json` replaced by a gate part holding one open key per file. */
function seedOpenKeys(params: { lot: StepLot; keys: string[] }): void {
	const run = {
		mode: 'fast' as const,
		head: 'a'.repeat(40),
		stateHash: '9'.repeat(64),
		at: SEEDED_AT,
	}
	writeFileSync(
		join(params.lot.lotFolder, STORE_FILES.tests),
		testsFileText({
			gate: gatePartOf({
				...run,
				failures: params.keys.map((key) =>
					failureRunOf({ ...run, key, cases: [`${key} > g > c`] }),
				),
			}),
		}),
	)
}

/** The keys of the failures the lot's gate part holds; undefined without a file or a part. */
function openKeysOf(lot: StepLot): (string | null)[] | undefined {
	const file = join(lot.lotFolder, STORE_FILES.tests)
	if (!existsSync(file)) return undefined
	return (
		JSON.parse(readFileSync(file, 'utf8')) as {
			gate?: { failures?: { key: string | null }[] }
		}
	).gate?.failures?.map((failure) => failure.key)
}

describe('gate --fast: a step that skips files', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('two open keys, a --shard step that ran one file → the ran key clears, the other stays open', async () => {
		const { lot } = lotWith({ run: 'sh ./vitest run --shard 1/2' })
		seedOpenKeys({ lot, keys: [RAN_FILE, OTHER_FILE] })

		await runGate({ cwd: lot.worktree, argv: [] })

		expect(openKeysOf(lot)).toEqual([OTHER_FILE])
	})

	it('a first run → the record it writes holds skipsFiles on the step', async () => {
		const { lot } = lotWith({ run: 'sh ./vitest run --shard 1/2' })

		await runGate({ cwd: lot.worktree, argv: [] })

		const steps = readGateRecords(lot.worktree).flatMap((record) => record.steps)
		expect(steps.find((step) => step.name === STEP_NAME)).toMatchObject({ skipsFiles: true })
	})

	it('the same run twice → the second is answered by the stored record, which holds skipsFiles, and the runner ran once', async () => {
		const { lot, state } = lotWith({ run: 'sh ./vitest run --shard 1/2' })
		seedOpenKeys({ lot, keys: [RAN_FILE, OTHER_FILE] })

		await runGate({ cwd: lot.worktree, argv: [] })
		await runGate({ cwd: lot.worktree, argv: [] })

		const records = readGateRecords(lot.worktree)
		const reused = records.find((record) => record.reused !== undefined)
		expect(callsOf(state)).toHaveLength(1)
		expect(reused?.steps.find((step) => step.name === STEP_NAME)).toMatchObject({
			skipsFiles: true,
		})
	})
})
