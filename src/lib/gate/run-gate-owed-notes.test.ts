/**
 * `runGateSteps` with `owed`, several changed-only steps in one run and the notes they carry: each step's owed run
 * takes the keys of its own project, each step names the keys it leaves open that no step runs, the run-level
 * notes ride once, and a flaky step keeps its flaky note exact.
 */
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { failureRunOf } from '../../../test/tests-record-file.ts'
import { FLAKY_NOTE } from './gate-config.constants.ts'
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
	absent: 'absent',
} as const

/** The words an owed run ends with. */
const OWED_FLAGS = '--reporter=default --passWithNoTests'

/** The file the first (changed-only) run of the owed stand-in runs. */
const CHANGED_FILE = 'src/changed.test.ts'

/**
 * The words the stand-in's `mode` file may hold: how its changed-only run (a command holding `--changed`) behaves.
 * - `pass`: runs `CHANGED_FILE` and passes;
 * - `flaky`: fails in parallel, passes with `--no-file-parallelism`;
 */
type OwedMode = 'pass' | 'flaky'

/**
 * A stand-in for vitest, its state in the folder `state` (outside the repository, so a run never changes the
 * tree): it appends its arguments to `calls.txt`, reads its `mode` file for a run holding `--changed`, and runs each
 * `*.test.ts` word of any other run holding `--passWithNoTests` (an owed run): a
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
	if [ "$mode" = flaky ] && [ -z "$serial" ]; then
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
for word in "$@"; do
	case "$word" in *.test.ts) ;; *) continue ;; esac
	if grep -qx "$word" "$state/${OWED_STATE_FILES.absent}" 2>/dev/null; then continue; fi
	ran=$((ran + 1))
	printf ' \\342\\234\\223 %s (1 test)\\n' "$word"
done
if [ "$ran" -eq 0 ]; then printf 'No test files found, exiting with code 0\\n'; exit 0; fi
printf ' Test Files  %s passed (%s)\\n      Tests  %s passed (%s)\\n' "$ran" "$ran" "$ran" "$ran"
exit 0
`
}

/** A state folder for the stand-in: its mode, the files it fails and the files it does not find. */
function createOwedState(params: { mode?: OwedMode; absent?: string[] } = {}): string {
	const state = temporaryFolder('dialecte-owed-state-')
	writeFileSync(join(state, OWED_STATE_FILES.mode), params.mode ?? 'pass')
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

const RUN = { mode: 'fast', head: 'h1', stateHash: 's1', at: '2026-12-01T10:00:00.000Z' } as const

const NODE_STEP: GateStep = {
	name: 'node',
	run: 'vitest run --project node --changed',
	counts: 'tests',
	changedOnly: true,
}
const BROWSER_STEP: GateStep = {
	...NODE_STEP,
	name: 'browser',
	run: 'vitest run --project browser --changed',
}
const PLAIN_STEP: GateStep = {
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

/** A package folder holding the stand-in as `vitest` (also first on PATH, for a command the claim reader knows). */
function packageWith(params: { mode?: OwedMode; absent?: string[] }) {
	const state = createOwedState(params)
	const root = temporaryFolder('dialecte-gate-owed-notes-')
	writeFiles({
		root,
		files: {
			vitest: fakeOwedVitest({ state }),
			'bin/vitest': `#!/bin/sh\n${fakeOwedVitest({ state })}`,
		},
	})
	chmodSync(join(root, 'bin', 'vitest'), 0o755)
	vi.stubEnv('PATH', `${join(root, 'bin')}:${process.env.PATH ?? ''}`)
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

describe('runGateSteps: two changed-only steps of different projects', { timeout: 30_000 }, () => {
	it('each owed run takes its own project’s key; no note names a key the other step runs, the run-level notes ride once on the first step', async () => {
		const { root, state } = packageWith({})

		const [first, second] = await runOwed({
			root,
			steps: [NODE_STEP, BROWSER_STEP],
			failures: [
				unknown(),
				named('|node| src/a.test.ts'),
				named('|browser| src/b.test.ts'),
				named('src/gone.test.ts'),
			],
			hasFile: (file) => file !== 'src/gone.test.ts',
		})

		expect(owedCallsOf(state)).toEqual([
			'run --project node --changed',
			owedCall({ files: ['src/a.test.ts'], words: 'run --project node' }),
			'run --project browser --changed',
			owedCall({ files: ['src/b.test.ts'], words: 'run --project browser' }),
		])
		expect(first?.note ?? '').toContain(OWED_UNKNOWN_ENTRY_NOTE)
		expect(first?.note ?? '').toContain(`${OWED_DROPPED_FILES_NOTE}: src/gone.test.ts`)
		expect(first?.note ?? '').not.toContain(OWED_LEFT_OPEN_NOTE)
		expect(second?.note ?? '').not.toContain(OWED_UNKNOWN_ENTRY_NOTE)
		expect(second?.note ?? '').not.toContain(OWED_DROPPED_FILES_NOTE)
		expect(second?.note ?? '').not.toContain(OWED_LEFT_OPEN_NOTE)
	})

	it('a key no step runs → every step names it as left open, and neither names a key the other step runs', async () => {
		const { root } = packageWith({})

		const [first, second] = await runOwed({
			root,
			steps: [NODE_STEP, BROWSER_STEP],
			failures: [named('|node| src/a.test.ts'), named('|web| src/w.test.ts')],
		})

		expect(first?.note ?? '').toContain(`${OWED_LEFT_OPEN_NOTE}: |web| src/w.test.ts`)
		expect(second?.note ?? '').toContain(`${OWED_LEFT_OPEN_NOTE}: |web| src/w.test.ts`)
		expect(second?.note ?? '').not.toContain('|node| src/a.test.ts')
		expect(first?.note ?? '').not.toContain('|node| src/a.test.ts')
	})

	it('a second step that is not rewritable → it carries the not-rewritable note itself, the first does not', async () => {
		const { root } = packageWith({})

		const [first, second] = await runOwed({
			root,
			steps: [NODE_STEP, { ...NODE_STEP, name: 'again', run: 'vitest run --changed=main' }],
			failures: [named('|node| src/a.test.ts')],
		})

		expect(first?.note ?? '').not.toContain(OWED_NOT_REWRITABLE_NOTE)
		expect(second?.note ?? '').toContain(OWED_NOT_REWRITABLE_NOTE)
	})
})

describe('runGateSteps: a flaky pass keeps its note exact', { timeout: 30_000 }, () => {
	it('the first changed-only step flaky, the plan carrying a run-level note → its note is the flaky note alone', async () => {
		const { root } = packageWith({ mode: 'flaky' })

		const [result] = await runOwed({
			root,
			steps: [PLAIN_STEP],
			failures: [unknown(), named('src/a.test.ts')],
		})

		expect(result?.status).toBe('passed')
		expect(result?.note).toBe(FLAKY_NOTE)
	})

	it('a flaky step whose owed run ran no file → its note is still the flaky note alone', async () => {
		const { root } = packageWith({ mode: 'flaky', absent: ['src/a.test.ts'] })

		const [result] = await runOwed({
			root,
			steps: [PLAIN_STEP],
			failures: [named('src/a.test.ts')],
		})

		expect(result?.status).toBe('passed')
		expect(result?.note).toBe(FLAKY_NOTE)
	})
})
