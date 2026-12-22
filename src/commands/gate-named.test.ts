/**
 * `gate --fast` in a lot with a changed-only step narrowed by test name: the owed pass prints the owed file, but no file ran whole,
 * so the key stays open; the gate record holds the step as named, and a reused record answers it the same.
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

const OWED_FILE = 'src/a.test.ts'
const CHANGED_FILE = 'src/changed.test.ts'
const SEEDED_AT = '2026-01-01T00:00:00.000Z'

/** A stand-in for vitest: it logs its arguments, runs `CHANGED_FILE` for a `--changed` run and each `*.test.ts` word otherwise; all pass. */
function standIn(params: { state: string }): string {
	return `
printf '%s\\n' "$*" >> '${params.state}/calls.txt'
case " $* " in *" --changed "*) files=${CHANGED_FILE} ;; *) files=; for word in "$@"; do case "$word" in *.test.ts) files="$files $word" ;; esac; done ;; esac
for file in $files; do printf ' \\342\\234\\223 %s (2 tests | 1 skipped)\\n' "$file"; done
printf ' Test Files  1 passed (1)\\n      Tests  1 passed | 1 skipped (2)\\n'
`
}

function lotWith(params: { run: string }) {
	const state = temporaryFolder('dialecte-named-state-')
	const lot = createStepLot({
		fast: [
			{
				name: 'unit',
				run: params.run,
				counts: 'tests' as const,
				changedOnly: true,
			},
		],
		files: { vitest: standIn({ state }), [OWED_FILE]: '' },
	})
	return { lot, state }
}

function callsOf(state: string): string[] {
	const file = join(state, 'calls.txt')
	return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n') : []
}

/** The lot's `tests.json` replaced by a gate part holding one open named key. */
function seedOpenKey(params: { lot: StepLot; key: string }): void {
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
				failures: [failureRunOf({ ...run, key: params.key, cases: [`${params.key} > g > c`] })],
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
	'gate --fast: a step narrowed by test name',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('an open key, the changed-only step holding -t → the owed pass printed the file and the gate part still holds the key', async () => {
			const { lot, state } = lotWith({
				run: 'sh ./vitest run --changed -t foo',
			})
			seedOpenKey({ lot, key: OWED_FILE })

			await runGate({ cwd: lot.worktree, argv: [] })

			expect(callsOf(state).some((line) => line.includes('--passWithNoTests'))).toBe(true)
			expect(openKeysOf(lot)).toEqual([OWED_FILE])
		})

		it('a run with no open key, then the same run → the record holds the step named with no ran file, and the second run is answered by it', async () => {
			const { lot, state } = lotWith({
				run: 'sh ./vitest run --changed -t foo',
			})

			await runGate({ cwd: lot.worktree, argv: [] })
			await runGate({ cwd: lot.worktree, argv: [] })

			const steps = readGateRecords(lot.worktree).flatMap((record) => record.steps)
			expect(steps.find((step) => step.name === 'unit')).toMatchObject({
				selects: 'named',
				ranFiles: [],
			})
			expect(callsOf(state)).toHaveLength(1)
			expect(readGateRecords(lot.worktree).some((record) => record.reused !== undefined)).toBe(true)
		})
	},
)
