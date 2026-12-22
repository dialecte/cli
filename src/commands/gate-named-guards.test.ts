/**
 * guard: the same `gate --fast` run with no name filter clears the key through its owed pass (OL-2's case), so a name
 * filter is the only thing that keeps it open. The file imports only what the base holds.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { createStepLot } from '../../test/step-events-lot.ts'
import { failureRunOf, gatePartOf, testsFileText } from '../../test/tests-record-file.ts'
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

describe('guard: gate --fast with no name filter', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('guard: an open key, the changed-only step with no -t → the owed pass clears the key', async () => {
		const { lot } = lotWith({ run: 'sh ./vitest run --changed' })
		seedOpenKey({ lot, key: OWED_FILE })

		await runGate({ cwd: lot.worktree, argv: [] })

		expect(openKeysOf(lot)).toEqual([])
	})
})
