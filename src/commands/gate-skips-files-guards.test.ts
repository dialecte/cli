/**
 * guard: the same `gate --fast` run with no file-skipping word is a whole-suite pass and clears both open keys, so the
 * word is the only thing that keeps one open. The file imports only what the base holds.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import { createStepLot } from '../../test/step-events-lot.ts'
import { failureRunOf, gatePartOf, testsFileText } from '../../test/tests-record-file.ts'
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

/** A stand-in for vitest: it prints a passing module line for `RAN_FILE` only. */
const STAND_IN = `
printf ' \\342\\234\\223 ${RAN_FILE} (2 tests)\\n'
printf ' Test Files  1 passed (1)\\n      Tests  2 passed (2)\\n'
`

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

describe(
	'guard: gate --fast with no file-skipping word',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('guard: two open keys, a plain step that ran one file → both keys clear', async () => {
			const lot = createStepLot({
				fast: [{ name: 'unit', run: 'sh ./vitest run', counts: 'tests' as const }],
				files: { vitest: STAND_IN },
			})
			seedOpenKeys({ lot, keys: [RAN_FILE, OTHER_FILE] })

			await runGate({ cwd: lot.worktree, argv: [] })

			expect(openKeysOf(lot)).toEqual([])
		})
	},
)
