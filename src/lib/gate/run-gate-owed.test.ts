/**
 * `runGateSteps` with `owed`: a changed-only test step that passed is run once more on the files the open ledger
 * entries owe (the `--changed` word removed, the files appended, the default reporter, no failure on no test file).
 */
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { failureRunOf } from '../../../test/tests-record-file.ts'
import { FLAKY_NOTE, NO_AFFECTED_TEST_NOTE } from './gate-config.constants.ts'
import {
	OWED_DROPPED_FILES_NOTE,
	OWED_LEFT_OPEN_NOTE,
	OWED_NOT_REWRITABLE_NOTE,
	OWED_UNKNOWN_ENTRY_NOTE,
} from './owed-keys.constants.ts'
import { runGateSteps } from './run-gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { TestFailure } from '../tdd/tests-record.types.ts'
import type { GateStep } from './gate-config.types.ts'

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
const RUN = { mode: 'fast', head: 'h1', stateHash: 's1', at: '2026-12-01T10:00:00.000Z' } as const

/** A changed-only test step run through the stand-in. */
const CHANGED_STEP: GateStep = {
	name: 'tests',
	run: 'sh ./vitest run --changed',
	counts: 'tests',
	changedOnly: true,
}

function named(key: string): TestFailure {
	return failureRunOf({ ...RUN, key, cases: [`${key} > g > c`] })
}

function unknown(): TestFailure {
	return failureRunOf({ key: null, unknown: 'tests.json did not read', at: RUN.at })
}

function holdsEveryFile(): boolean {
	return true
}

/** A package folder holding the stand-in and the state it reads. */
function packageWith(params: { mode?: OwedMode; failing?: string[]; absent?: string[] }) {
	const state = createOwedState(params)
	const root = temporaryFolder('dialecte-gate-owed-')
	writeFiles({ root, files: { vitest: fakeOwedVitest({ state }) } })
	return { root, state }
}

async function runOwed(params: {
	root: string
	steps: GateStep[]
	failures: TestFailure[]
	hasFile?: (file: string) => boolean
}) {
	return runGateSteps({
		root: params.root,
		steps: params.steps,
		packageJson: {},
		owed: { failures: params.failures, hasFile: params.hasFile ?? holdsEveryFile },
	})
}

describe('runGateSteps: the owed pass of a changed-only test step', { timeout: 30_000 }, () => {
	it('a passed changed-only step, two files owed → run once more on them without --changed, with the default reporter and --passWithNoTests; both runs recorded', async () => {
		const { root, state } = packageWith({})

		const [result] = await runOwed({
			root,
			steps: [CHANGED_STEP],
			failures: [named('src/b.test.ts'), named(OWED_FILE)],
		})

		expect(owedCallsOf(state)).toEqual([
			CHANGED_RUN,
			owedCall({ files: [OWED_FILE, 'src/b.test.ts'] }),
		])
		expect(result).toMatchObject({
			status: 'passed',
			testStep: true,
			selects: 'changed',
			ranFiles: [OWED_FILE, 'src/b.test.ts', CHANGED_FILE],
			counts: { tests: { passed: 4, failed: 0, total: 4 } },
		})
		expect(result?.reason).toBeUndefined()
	})

	it('a pass with the no-affected-test note → run once more on the owed files', async () => {
		const { root, state } = packageWith({ mode: 'noaffected' })

		const [result] = await runOwed({ root, steps: [CHANGED_STEP], failures: [named(OWED_FILE)] })

		expect(owedCallsOf(state)).toEqual([CHANGED_RUN, owedCall({ files: [OWED_FILE] })])
		expect(result).toMatchObject({ status: 'passed', ranFiles: [OWED_FILE] })
		expect(result?.note ?? '').toContain(NO_AFFECTED_TEST_NOTE)
	})

	it('a flaky pass (failed in parallel, passed serially) → the owed run follows the serial one, from the step’s own command', async () => {
		const { root, state } = packageWith({ mode: 'flaky' })

		const [result] = await runOwed({ root, steps: [CHANGED_STEP], failures: [named(OWED_FILE)] })

		expect(owedCallsOf(state)).toEqual([
			CHANGED_RUN,
			`${CHANGED_RUN} ${CHANGED_FILE} --no-file-parallelism`,
			owedCall({ files: [OWED_FILE] }),
		])
		expect(result).toMatchObject({ status: 'passed', ranFiles: [OWED_FILE, CHANGED_FILE] })
		expect(result?.note ?? '').toContain(FLAKY_NOTE)
	})

	it('a changed-only step already run one file at a time → the owed run is run like any other, with no serial flag added', async () => {
		const { root, state } = packageWith({})

		const [result] = await runOwed({
			root,
			steps: [{ ...CHANGED_STEP, run: 'sh ./vitest run --changed --no-file-parallelism' }],
			failures: [named(OWED_FILE)],
		})

		expect(owedCallsOf(state)).toEqual([
			`${CHANGED_RUN} --no-file-parallelism`,
			owedCall({ files: [OWED_FILE], words: 'run --no-file-parallelism' }),
		])
		expect(result).toMatchObject({ status: 'passed', ranFiles: [OWED_FILE, CHANGED_FILE] })
	})

	it('an owed run that ran no file (HEAD holds it, the runner does not find it) → the step passes noted, its key left open: not among the ran files', async () => {
		const { root, state } = packageWith({ absent: [OWED_FILE] })

		const [result] = await runOwed({ root, steps: [CHANGED_STEP], failures: [named(OWED_FILE)] })

		expect(owedCallsOf(state)).toHaveLength(2)
		expect(result).toMatchObject({ status: 'passed', ranFiles: [CHANGED_FILE] })
		expect(result?.reason).toBeUndefined()
		expect(result?.failingKeys).toBeUndefined()
		expect(result?.note ?? '').toContain(NO_AFFECTED_TEST_NOTE)
	})

	it('an owed file that fails → the step fails with that key, one run only (no serial rerun), its name, command and hash unchanged', async () => {
		const { root, state } = packageWith({ failing: [OWED_FILE] })

		const [result] = await runOwed({ root, steps: [CHANGED_STEP], failures: [named(OWED_FILE)] })

		expect(owedCallsOf(state)).toEqual([CHANGED_RUN, owedCall({ files: [OWED_FILE] })])
		expect(result).toMatchObject({
			status: 'failed',
			failingKeys: [OWED_FILE],
			ranFiles: [OWED_FILE, CHANGED_FILE],
		})
		expect(result?.step).toEqual(CHANGED_STEP)
	})
})

describe('runGateSteps: which owed files a step takes, and the notes', { timeout: 30_000 }, () => {
	it('the project claim is read once --changed is gone: a key of a project the claim does not take is not appended, left open and named in the note', async () => {
		const { root, state } = packageWith({})
		// the claim reader knows a command starting with the word vitest
		const bin = join(root, 'bin')
		writeFiles({ root, files: { 'bin/vitest': `#!/bin/sh\n${fakeOwedVitest({ state })}` } })
		chmodSync(join(bin, 'vitest'), 0o755)
		vi.stubEnv('PATH', `${bin}:${process.env.PATH ?? ''}`)

		const [result] = await runOwed({
			root,
			steps: [{ ...CHANGED_STEP, run: 'vitest run --project node --changed' }],
			failures: [named('|node| src/n.test.ts'), named('|web| src/w.test.ts')],
		})

		expect(owedCallsOf(state)).toEqual([
			'run --project node --changed',
			owedCall({ files: ['src/n.test.ts'], words: 'run --project node' }),
		])
		expect(result?.note ?? '').toContain(`${OWED_LEFT_OPEN_NOTE}: |web| src/w.test.ts`)
		expect(result?.ranFiles).toEqual(['src/n.test.ts', CHANGED_FILE])
	})

	it('the run-level notes ride on the first changed-only test step only', async () => {
		const { root, state } = packageWith({})
		const lint: GateStep = { name: 'lint', run: 'true' }

		const results = await runOwed({
			root,
			steps: [lint, CHANGED_STEP, { ...CHANGED_STEP, name: 'again' }],
			failures: [unknown(), named(OWED_FILE), named('src/gone.test.ts')],
			hasFile: (file) => file !== 'src/gone.test.ts',
		})

		const [, first, second] = results
		expect(owedCallsOf(state)).toHaveLength(4)
		expect(results[0]?.note).toBeUndefined()
		expect(first?.note ?? '').toContain(OWED_UNKNOWN_ENTRY_NOTE)
		expect(first?.note ?? '').toContain(`${OWED_DROPPED_FILES_NOTE}: src/gone.test.ts`)
		expect(second?.note ?? '').not.toContain(OWED_UNKNOWN_ENTRY_NOTE)
		expect(second?.note ?? '').not.toContain(OWED_DROPPED_FILES_NOTE)
	})

	it('a file HEAD no longer holds → not appended to the owed run', async () => {
		const { root, state } = packageWith({})

		await runOwed({
			root,
			steps: [CHANGED_STEP],
			failures: [named(OWED_FILE), named('src/gone.test.ts')],
			hasFile: (file) => file !== 'src/gone.test.ts',
		})

		expect(owedCallsOf(state)).toEqual([CHANGED_RUN, owedCall({ files: [OWED_FILE] })])
	})

	it('only an unknown entry open → nothing owed: the step runs once, the note still rides on it', async () => {
		const { root, state } = packageWith({})

		const [result] = await runOwed({ root, steps: [CHANGED_STEP], failures: [unknown()] })

		expect(owedCallsOf(state)).toEqual([CHANGED_RUN])
		expect(result?.status).toBe('passed')
		expect(result?.note ?? '').toContain(OWED_UNKNOWN_ENTRY_NOTE)
	})

	it('a step whose --changed carries a ref → not rewritten: it runs once, the note says so', async () => {
		const { root, state } = packageWith({})

		const [result] = await runOwed({
			root,
			steps: [{ ...CHANGED_STEP, run: 'sh ./vitest run --changed=main' }],
			failures: [named(OWED_FILE)],
		})

		expect(owedCallsOf(state)).toEqual(['run --changed=main'])
		expect(result?.status).toBe('passed')
		expect(result?.note ?? '').toContain(OWED_NOT_REWRITABLE_NOTE)
	})
})
