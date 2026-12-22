/**
 * guard: `gate` runs a step once, with no owed pass, whatever the lot's ledger holds, in every case an owed pass
 * must never start; and answers a step from a record when nothing is owed. The file imports only what the base holds.
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { createStepLot } from '../../test/step-events-lot.ts'
import { failureRunOf, gatePartOf, testsFileText } from '../../test/tests-record-file.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runGate } from './gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StepLot } from '../../test/step-events-lot.types.ts'
import type { GateStep } from '../lib/gate/gate-config.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const SEEDED_AT = '2026-01-01T00:00:00.000Z'
const CHANGED_RUN = 'run --changed'

/** A stand-in for vitest writing its arguments to the file its folder's `calls` names; `broken` fails it. */
function standIn(params: { state: string; broken: boolean }): string {
	return `
printf '%s\\n' "$*" >> '${params.state}/calls.txt'
if [ ${params.broken ? '1' : '0'} = 1 ]; then
	printf ' \\342\\235\\257 src/changed.test.ts (1 test | 1 failed)\\n FAIL  src/changed.test.ts > g > c\\n Test Files  1 failed (1)\\n      Tests  1 failed (1)\\n'
	exit 1
fi
printf ' \\342\\234\\223 src/changed.test.ts (2 tests)\\n Test Files  1 passed (1)\\n      Tests  2 passed (2)\\n'
`
}

const CHANGED_STEP: GateStep = {
	name: 'unit',
	run: 'sh ./vitest run --changed',
	counts: 'tests',
	changedOnly: true,
}

/** A lot whose fast list, and full list, hold `steps`; the stand-in and the files a ledger may name are committed. */
function lotWith(params: { steps: GateStep[]; broken?: boolean }) {
	const state = temporaryFolder('dialecte-owed-guards-')
	const lot = createStepLot({
		fast: params.steps,
		full: params.steps,
		release: params.steps,
		files: {
			vitest: standIn({ state, broken: params.broken === true }),
			'src/a.test.ts': '',
			'src/w.test.ts': '',
		},
	})
	return { lot, state }
}

/** The stand-in as an executable `vitest` first on PATH, for a step whose command starts with the word vitest. */
function putStandInOnPath(state: string): void {
	const bin = join(temporaryFolder('dialecte-owed-bin-'), 'bin')
	mkdirSync(bin)
	writeFileSync(join(bin, 'vitest'), `#!/bin/sh\n${standIn({ state, broken: false })}`)
	chmodSync(join(bin, 'vitest'), 0o755)
	vi.stubEnv('PATH', `${bin}:${process.env.PATH ?? ''}`)
}

function callsOf(state: string): string[] {
	const file = join(state, 'calls.txt')
	return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n') : []
}

/** The lot's `tests.json` replaced by a gate part holding `failures`, each numbered 0 unless it says. */
function seed(params: { lot: StepLot; failures: Parameters<typeof failureRunOf>[0][] }): void {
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
				failures: params.failures.map((failure) => failureRunOf(failure)),
			}),
		}),
	)
}

function openKey(key: string): Parameters<typeof failureRunOf>[0] {
	return {
		mode: 'fast',
		head: 'a'.repeat(40),
		stateHash: '9'.repeat(64),
		at: SEEDED_AT,
		key,
		cases: [`${key} > g > c`],
	}
}

describe(
	'guard: gate with an open key runs once where no owed pass belongs',
	{
		timeout: SCRATCH_REPOSITORY_TIMEOUT,
	},
	() => {
		it('guard: a failed first run → its serial rerun only, the run fails', async () => {
			const { lot, state } = lotWith({ steps: [CHANGED_STEP], broken: true })
			seed({ lot, failures: [openKey('src/a.test.ts')] })

			const result = await runGate({ cwd: lot.worktree, argv: [] })

			expect(callsOf(state)).toEqual([
				CHANGED_RUN,
				'run --changed src/changed.test.ts --no-file-parallelism',
			])
			expect(result.exitCode).toBe(1)
		})

		it.each([
			{
				how: 'a step that selects all',
				step: { ...CHANGED_STEP, run: 'sh ./vitest run', changedOnly: false },
			},
			{
				how: 'a step that counts no test',
				step: { name: 'unit', run: 'sh ./vitest run --changed' },
			},
			{
				how: 'a test step that is not changed-only',
				step: { ...CHANGED_STEP, changedOnly: false },
			},
		])('guard: $how → run once, no extra run', async ({ step }) => {
			const { lot, state } = lotWith({ steps: [step] })
			seed({ lot, failures: [openKey('src/a.test.ts')] })

			const result = await runGate({ cwd: lot.worktree, argv: [] })

			expect(callsOf(state)).toHaveLength(1)
			expect(result.exitCode).toBe(0)
		})

		it.each([{ flag: '--full' }, { flag: '--hook' }, { flag: '--release' }])(
			'guard: gate $flag → the changed-only step runs once, no owed pass',
			async ({ flag }) => {
				const { lot, state } = lotWith({ steps: [CHANGED_STEP] })
				seed({ lot, failures: [openKey('src/a.test.ts')] })

				await runGate({ cwd: lot.worktree, argv: [flag] })

				expect(callsOf(state).filter((line) => line.includes('--passWithNoTests'))).toEqual([])
				expect(callsOf(state)).toHaveLength(1)
			},
		)

		it('guard: no open entry, a second run on the same tree → answered by the record: the step ran once', async () => {
			const { lot, state } = lotWith({ steps: [CHANGED_STEP] })
			await runGate({ cwd: lot.worktree, argv: [] })

			const second = await runGate({ cwd: lot.worktree, argv: [] })

			expect(callsOf(state)).toEqual([CHANGED_RUN])
			expect(second.output).toContain('reused')
		})

		it('guard: --no-reuse with no open entry → the step runs again, never an owed run', async () => {
			const { lot, state } = lotWith({ steps: [CHANGED_STEP] })
			await runGate({ cwd: lot.worktree, argv: [] })

			await runGate({ cwd: lot.worktree, argv: ['--no-reuse'] })

			expect(callsOf(state)).toEqual([CHANGED_RUN, CHANGED_RUN])
		})

		it('guard: the ledger holds keys, none owed (a file HEAD lacks, an entry naming no key) → run once, no owed pass', async () => {
			const { lot, state } = lotWith({ steps: [CHANGED_STEP] })
			seed({
				lot,
				failures: [
					openKey('src/gone.test.ts'),
					{ key: null, unknown: 'tests.json did not read', at: SEEDED_AT },
				],
			})

			const result = await runGate({ cwd: lot.worktree, argv: [] })

			expect(callsOf(state)).toEqual([CHANGED_RUN])
			expect(result.exitCode).toBe(0)
		})

		it('guard: the ledger holds only keys of a project the step does not run (all left open) → run once, no owed pass', async () => {
			const { lot, state } = lotWith({
				steps: [{ ...CHANGED_STEP, run: 'vitest run --project node --changed' }],
			})
			putStandInOnPath(state)
			seed({ lot, failures: [openKey('|web| src/w.test.ts')] })

			const result = await runGate({ cwd: lot.worktree, argv: [] })

			expect(callsOf(state)).toEqual(['run --project node --changed'])
			expect(result.exitCode).toBe(0)
		})

		it.each([
			{
				how: 'a key of a project the step does not run',
				run: 'vitest run --project node --changed',
				failures: [openKey('|web| src/w.test.ts')],
			},
			{
				how: 'a file HEAD lacks and an entry naming no key',
				run: 'sh ./vitest run --changed',
				failures: [
					openKey('src/gone.test.ts'),
					{ key: null, unknown: 'tests.json did not read', at: SEEDED_AT },
				],
			},
		])(
			'guard: a green fast record, then a ledger holding only $how → answered from the record, the step called once',
			async ({ run, failures }) => {
				const { lot, state } = lotWith({ steps: [{ ...CHANGED_STEP, run }] })
				putStandInOnPath(state)
				await runGate({ cwd: lot.worktree, argv: [] })
				seed({ lot, failures })

				const second = await runGate({ cwd: lot.worktree, argv: [] })

				expect(callsOf(state)).toHaveLength(1)
				expect(second.output).toContain('reused')
			},
		)
	},
)
