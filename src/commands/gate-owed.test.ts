/**
 * `gate --fast` in a lot's worktree re-runs, once, the files the open keys of the lot's `tests.json` gate part owe,
 * so a pass clears them; and it runs a step it would answer from a record while that run would carry owed files.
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

// the stand-in for vitest and its state, kept here: a lot's scope holds no shared test helper
/** The file the owed stand-in names, in its state folder, for each thing it reads or writes. */
const OWED_STATE_FILES = {
	calls: 'calls.txt',
	mode: 'mode',
	failing: 'failing',
	absent: 'absent',
} as const

/** The first run of a changed-only step, as the stand-in is called. */
const CHANGED_RUN = 'run --changed'

/** The words an owed run ends with. */
const OWED_FLAGS = '--reporter=default --passWithNoTests'

/** The file the first (changed-only) run of the owed stand-in runs. */
const CHANGED_FILE = 'src/changed.test.ts'

/**
 * The words the stand-in's `mode` file may hold: how its changed-only run (a command holding `--changed`) behaves.
 * - `pass`: runs `CHANGED_FILE` and passes;
 * - `noaffected`: runs no file and prints vitest's no-test-file line, exit 0;
 * - `flaky`: fails in parallel, passes with `--no-file-parallelism`;
 * - `broken`: fails whatever the flags.
 */
type OwedMode = 'pass' | 'noaffected' | 'flaky' | 'broken'

/**
 * A stand-in for vitest, its state in the folder `state` (outside the repository, so a run never changes the
 * tree): it appends its arguments to `calls.txt`, reads its `mode` file for a run holding `--changed`, and runs each
 * `*.test.ts` word of any other run holding `--passWithNoTests` (an owed run): a file named in `failing` fails, a
 * file named in `absent` is not found, and a run that found no file prints vitest's no-test-file line. A run with
 * neither passes as a whole suite.
 */
function fakeOwedVitest(params: { state: string }): string {
	const { state } = params
	return `
state='${state}'
printf '%s\\n' "$*" >> "$state/${OWED_STATE_FILES.calls}"
mode=$(cat "$state/${OWED_STATE_FILES.mode}")
case " $* " in *" --changed "*) changed=1 ;; *) changed= ;; esac
case " $* " in *" --no-file-parallelism "*) serial=1 ;; *) serial= ;; esac
case " $* " in *" --passWithNoTests "*) owed=1 ;; *) owed= ;; esac
if [ -n "$changed" ]; then
	if [ "$mode" = noaffected ]; then printf 'No test files found, exiting with code 0\\n'; exit 0; fi
	if [ "$mode" = broken ] || { [ "$mode" = flaky ] && [ -z "$serial" ]; }; then
		printf ' \\342\\235\\257 ${CHANGED_FILE} (1 test | 1 failed)\\n FAIL  ${CHANGED_FILE} > g > c\\n Test Files  1 failed (1)\\n      Tests  1 failed (1)\\n'
		exit 1
	fi
	printf ' \\342\\234\\223 ${CHANGED_FILE} (2 tests)\\n Test Files  1 passed (1)\\n      Tests  2 passed (2)\\n'
	exit 0
fi
if [ -z "$owed" ]; then
	printf ' \\342\\234\\223 src/all.test.ts (4 tests)\\n Test Files  1 passed (1)\\n      Tests  4 passed (4)\\n'
	exit 0
fi
ran=0
failed=0
for word in "$@"; do
	case "$word" in *.test.ts) ;; *) continue ;; esac
	if grep -qx "$word" "$state/${OWED_STATE_FILES.absent}" 2>/dev/null; then continue; fi
	ran=$((ran + 1))
	if grep -qx "$word" "$state/${OWED_STATE_FILES.failing}" 2>/dev/null; then
		failed=$((failed + 1))
		printf ' \\342\\235\\257 %s (1 test | 1 failed)\\n FAIL  %s > g > c\\n' "$word" "$word"
	else
		printf ' \\342\\234\\223 %s (1 test)\\n' "$word"
	fi
done
if [ "$ran" -eq 0 ]; then printf 'No test files found, exiting with code 0\\n'; exit 0; fi
passed=$((ran - failed))
if [ "$failed" -gt 0 ]; then
	files="$failed failed"
	[ "$passed" -gt 0 ] && files="$files | $passed passed"
	printf ' Test Files  %s (%s)\\n      Tests  %s (%s)\\n' "$files" "$ran" "$files" "$ran"
	exit 1
fi
printf ' Test Files  %s passed (%s)\\n      Tests  %s passed (%s)\\n' "$ran" "$ran" "$ran" "$ran"
exit 0
`
}

/** A state folder for the stand-in: its mode, the files it fails and the files it does not find. */
function createOwedState(
	params: { mode?: OwedMode; failing?: string[]; absent?: string[] } = {},
): string {
	const state = temporaryFolder('dialecte-owed-state-')
	writeFileSync(join(state, OWED_STATE_FILES.mode), params.mode ?? 'pass')
	writeFileSync(join(state, OWED_STATE_FILES.failing), (params.failing ?? []).join('\n'))
	writeFileSync(join(state, OWED_STATE_FILES.absent), (params.absent ?? []).join('\n'))
	return state
}

/** The argument lines the stand-in was called with, in order; none before its first call. */
function owedCallsOf(state: string): string[] {
	const file = join(state, OWED_STATE_FILES.calls)
	return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n') : []
}

/** The call of an owed run on `files`, after the step's own words (`run` by default). */
function owedCall(params: { files: string[]; words?: string }): string {
	return [params.words ?? 'run', ...params.files, OWED_FLAGS].join(' ')
}

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const OWED_FILE = 'src/a.test.ts'
const SEEDED_AT = '2026-01-01T00:00:00.000Z'

const CHANGED_STEP = {
	name: 'unit',
	run: 'sh ./vitest run --changed',
	counts: 'tests' as const,
	changedOnly: true,
}

/** A lot whose committed package holds the stand-in and the owed test file; its state folder. */
function owedLot(params: { mode?: OwedMode; failing?: string[] } = {}) {
	const state = createOwedState(params)
	const lot = createStepLot({
		fast: [CHANGED_STEP],
		files: { vitest: fakeOwedVitest({ state }), [OWED_FILE]: '' },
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

/** The failures the lot's gate part holds; undefined without a file or a part. */
function failuresOf(lot: StepLot): { key: string | null }[] | undefined {
	const file = join(lot.lotFolder, STORE_FILES.tests)
	if (!existsSync(file)) return undefined
	return (
		JSON.parse(readFileSync(file, 'utf8')) as { gate?: { failures?: { key: string | null }[] } }
	).gate?.failures
}

describe('gate --fast: the owed pass in a lot', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('an open key of the ledger, its file passing in the owed pass → the run is green and the gate part holds no failure', async () => {
		const { lot, state } = owedLot()
		seedOpenKey({ lot, key: OWED_FILE })

		const result = await runGate({ cwd: lot.worktree, argv: [] })

		expect(owedCallsOf(state)).toEqual([CHANGED_RUN, owedCall({ files: [OWED_FILE] })])
		expect(result.exitCode).toBe(0)
		expect(failuresOf(lot)).toEqual([])
	})

	it('the owed file failing in the owed pass → the run fails and the gate part holds that key', async () => {
		const { lot, state } = owedLot({ failing: [OWED_FILE] })
		seedOpenKey({ lot, key: OWED_FILE })

		const result = await runGate({ cwd: lot.worktree, argv: [] })

		expect(owedCallsOf(state)).toEqual([CHANGED_RUN, owedCall({ files: [OWED_FILE] })])
		expect(result.exitCode).toBe(1)
		expect(failuresOf(lot)?.map((failure) => failure.key)).toEqual([OWED_FILE])
	})

	it('a green fast record of this tree, then a key opened → the step is run, not answered from the record, and its owed pass clears the key', async () => {
		const { lot, state } = owedLot()
		await runGate({ cwd: lot.worktree, argv: [] })
		seedOpenKey({ lot, key: OWED_FILE })

		const result = await runGate({ cwd: lot.worktree, argv: [] })

		expect(owedCallsOf(state)).toEqual([CHANGED_RUN, CHANGED_RUN, owedCall({ files: [OWED_FILE] })])
		expect(result.output).not.toContain('reused')
		expect(failuresOf(lot)).toEqual([])
	})
})
