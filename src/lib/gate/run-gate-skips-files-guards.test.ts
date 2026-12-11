/**
 * guard: a step that skips no file, or no vitest step, carries no `skipsFiles`, with its selection and its ran files as
 * before; `-t` and `--bail` skip no file. The file imports only what the base holds.
 */
import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { FLAKY_NOTE } from './gate-config.constants.ts'
import { runGateSteps } from './run-gate.ts'

import { describe, expect, it } from 'vitest'

import type { GateStep } from './gate-config.types.ts'

const RAN_FILE = 'src/a.test.ts'

const STAND_IN = `
printf ' \\342\\234\\223 ${RAN_FILE} (2 tests)\\n Test Files  1 passed (1)\\n      Tests  2 passed (2)\\n'
`

async function recordedBy(step: GateStep) {
	const root = temporaryFolder('dialecte-skips-guards-')
	writeFiles({ root, files: { vitest: STAND_IN, other: STAND_IN } })
	const [result] = await runGateSteps({ root, steps: [step], packageJson: { scripts: {} } })
	return result
}

describe('guard: a step that skips no file carries no field', () => {
	it.each([
		{ run: 'sh ./vitest run', changedOnly: false, selects: 'all' },
		{ run: 'sh ./vitest run', changedOnly: true, selects: 'changed' },
		{ run: 'sh ./vitest run --bail 1', changedOnly: false, selects: 'all' },
	])('guard: $run → no skipsFiles, selects $selects, the file it ran', async (row) => {
		const result = await recordedBy({
			name: 'tests',
			run: row.run,
			counts: 'tests',
			...(row.changedOnly && { changedOnly: true }),
		})

		expect(result).toMatchObject({ selects: row.selects, ranFiles: [RAN_FILE] })
		expect(result?.skipsFiles).toBeUndefined()
	})

	it('guard: a step with -t → named, no skipsFiles', async () => {
		const result = await recordedBy({
			name: 'tests',
			run: 'sh ./vitest run -t foo',
			counts: 'tests',
		})

		expect(result).toMatchObject({ selects: 'named', ranFiles: [] })
		expect(result?.skipsFiles).toBeUndefined()
	})

	it('guard: a counting step that is not vitest, holding --shard → no skipsFiles', async () => {
		const result = await recordedBy({
			name: 'tests',
			run: 'sh ./other --shard 1/2',
			counts: 'tests',
		})

		expect(result?.skipsFiles).toBeUndefined()
	})
})

/** A stand-in failing in parallel; with `--no-file-parallelism` it passes when `mode` is `flaky`. */
const RETRY_STAND_IN = `
case " $* " in *" --no-file-parallelism "*) serial=1 ;; *) serial= ;; esac
if [ "$(cat "$(dirname "$0")/mode")" = broken ] || [ -z "$serial" ]; then
	printf ' \\342\\235\\257 ${RAN_FILE} (1 test | 1 failed)\\n FAIL  ${RAN_FILE} > g > c\\n Test Files  1 failed (1)\\n      Tests  1 failed (1)\\n'
	exit 1
fi
printf ' \\342\\234\\223 ${RAN_FILE} (2 tests)\\n Test Files  1 passed (1)\\n      Tests  2 passed (2)\\n'
`

async function retriedBy(params: { mode: 'broken' | 'flaky' }) {
	const root = temporaryFolder('dialecte-skips-retry-')
	writeFiles({ root, files: { vitest: RETRY_STAND_IN, mode: params.mode } })
	const [result] = await runGateSteps({
		root,
		steps: [{ name: 'tests', run: 'sh ./vitest run', counts: 'tests' }],
		packageJson: { scripts: {} },
	})
	return result
}

describe('guard: a failed or retried step with no skipping word carries no field', () => {
	it('guard: a plain failed step → failed, no skipsFiles', async () => {
		const result = await retriedBy({ mode: 'broken' })

		expect(result).toMatchObject({ status: 'failed', failingKeys: [RAN_FILE] })
		expect(result?.skipsFiles).toBeUndefined()
	})

	it('guard: a plain flaky step, whose serial rerun adds file words → passed, rerun passed, no skipsFiles', async () => {
		const result = await retriedBy({ mode: 'flaky' })

		expect(result).toMatchObject({
			status: 'passed',
			note: FLAKY_NOTE,
			rerun: { status: 'passed' },
		})
		expect(result?.skipsFiles).toBeUndefined()
	})
})
