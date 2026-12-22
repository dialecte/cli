/**
 * `runGateSteps` records a vitest step whose command skips files as `skipsFiles: true`, beside the files it ran
 * (they still clear their keys), whatever the step's selection, status or run: the suite as a whole did not run.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { recordGateOf } from '../../../test/gate-record-fixtures.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../../test/scratch-checks.constants.ts'
import {
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { failureRunOf } from '../../../test/tests-record-file.ts'
import { readGateRecords } from '../gate-records/gate-records.ts'
import { computeStateTree } from '../gate-records/state-hash.ts'
import { FLAKY_NOTE } from './gate-config.constants.ts'
import { runGateSteps } from './run-gate.ts'

import { describe, expect, it } from 'vitest'

import type { GateStep } from './gate-config.types.ts'

/** The file the stand-in prints a module line for when no test file is named. */
const RAN_FILE = 'src/a.test.ts'
const OWED_FILE = 'src/owed.test.ts'

/**
 * A stand-in for vitest; its `mode` file says how it behaves:
 * - `pass`: a passing module line for each `*.test.ts` word (else `RAN_FILE`);
 * - `broken`: a failing module line and its `FAIL` line, exit 1;
 * - `flaky`: `broken` without `--no-file-parallelism`, `pass` with it.
 * Every call appends its arguments to `calls.txt`.
 */
const STAND_IN = `
printf '%s\\n' "$*" >> "$(dirname "$0")/calls.txt"
mode=$(cat "$(dirname "$0")/mode")
case " $* " in *" --no-file-parallelism "*) serial=1 ;; *) serial= ;; esac
files=
for word in "$@"; do case "$word" in *.test.ts) files="$files $word" ;; esac; done
[ -z "$files" ] && files=${RAN_FILE}
if [ "$mode" = broken ] || { [ "$mode" = flaky ] && [ -z "$serial" ]; }; then
	printf ' \\342\\235\\257 ${RAN_FILE} (1 test | 1 failed)\\n FAIL  ${RAN_FILE} > g > c\\n Test Files  1 failed (1)\\n      Tests  1 failed (1)\\n'
	exit 1
fi
for file in $files; do printf ' \\342\\234\\223 %s (2 tests)\\n' "$file"; done
printf ' Test Files  1 passed (1)\\n      Tests  2 passed (2)\\n'
`

type Mode = 'pass' | 'broken' | 'flaky'

/** A package folder holding the stand-in and its mode. */
function packageIn(params: { mode: Mode; scripts?: Record<string, string> }): string {
	const root = temporaryFolder('dialecte-skips-files-')
	writeFiles({
		root,
		files: {
			vitest: STAND_IN,
			mode: params.mode,
			'package.json': JSON.stringify({ scripts: params.scripts ?? {} }),
		},
	})
	return root
}

async function runOne(params: {
	root: string
	step: GateStep
	scripts?: Record<string, string>
	extra?: Partial<Parameters<typeof runGateSteps>[0]>
}) {
	const [result] = await runGateSteps({
		root: params.root,
		steps: [params.step],
		packageJson: { scripts: params.scripts ?? {} },
		...params.extra,
	})
	return result
}

describe('runGateSteps: a passed step that skips files', () => {
	it.each([
		{ words: '--shard 1/2', ran: [RAN_FILE] },
		{ words: '--exclude x', ran: [RAN_FILE] },
		{ words: RAN_FILE, ran: [RAN_FILE] },
	])(
		'run $words → skipsFiles, selects all, the file it ran, no projects',
		async ({ words, ran }) => {
			const result = await runOne({
				root: packageIn({ mode: 'pass' }),
				step: { name: 'tests', run: `sh ./vitest run ${words}`, counts: 'tests' },
			})

			expect(result).toMatchObject({
				status: 'passed',
				selects: 'all',
				skipsFiles: true,
				ranFiles: ran,
			})
			expect(result?.projects).toBeUndefined()
		},
	)

	it('a step running an npm script that holds --shard → skipsFiles', async () => {
		const scripts = { s: 'sh ./vitest run --shard 1/2' }

		const result = await runOne({
			root: packageIn({ mode: 'pass', scripts }),
			scripts,
			step: { name: 'tests', run: 'npm run s', counts: 'tests' },
		})

		expect(result).toMatchObject({ status: 'passed', selects: 'all', skipsFiles: true })
	})

	it('a changed-only step with --exclude → skipsFiles, selects changed', async () => {
		const result = await runOne({
			root: packageIn({ mode: 'pass' }),
			step: {
				name: 'tests',
				run: 'sh ./vitest run --exclude x',
				counts: 'tests',
				changedOnly: true,
			},
		})

		expect(result).toMatchObject({ status: 'passed', selects: 'changed', skipsFiles: true })
	})

	it('a step holding a name filter and --shard → named, no ran file, skipsFiles', async () => {
		const result = await runOne({
			root: packageIn({ mode: 'pass' }),
			step: { name: 'tests', run: 'sh ./vitest run -t foo --shard 1/2', counts: 'tests' },
		})

		expect(result).toMatchObject({
			status: 'passed',
			selects: 'named',
			ranFiles: [],
			skipsFiles: true,
		})
	})
})

describe('runGateSteps: a failed or retried step that skips files', () => {
	const SHARDED: GateStep = { name: 'tests', run: 'sh ./vitest run --shard 1/2', counts: 'tests' }

	it('a failed step → skipsFiles, its failing key kept', async () => {
		const result = await runOne({ root: packageIn({ mode: 'broken' }), step: SHARDED })

		expect(result).toMatchObject({
			status: 'failed',
			skipsFiles: true,
			failingKeys: [RAN_FILE],
		})
	})

	it('a step flaky in parallel, passing in its serial rerun → skipsFiles', async () => {
		const result = await runOne({ root: packageIn({ mode: 'flaky' }), step: SHARDED })

		expect(result).toMatchObject({
			status: 'passed',
			note: FLAKY_NOTE,
			skipsFiles: true,
			rerun: { status: 'passed' },
		})
	})
})

describe('runGateSteps: the owed pass of a changed-only step', () => {
	it('the merged step → skipsFiles, the ran files of the step and of the owed run', async () => {
		const owedEntry = failureRunOf({
			key: OWED_FILE,
			cases: [`${OWED_FILE} > g > c`],
			mode: 'fast',
			head: 'h1',
			stateHash: 's1',
			at: '2026-12-01T10:00:00.000Z',
		})
		const root = packageIn({ mode: 'pass' })

		const result = await runOne({
			root,
			step: {
				name: 'tests',
				run: 'sh ./vitest run --changed',
				counts: 'tests',
				changedOnly: true,
			},
			extra: { owed: { failures: [owedEntry], hasFile: () => true } },
		})

		expect(readFileSync(join(root, 'calls.txt'), 'utf8')).toContain('--passWithNoTests')
		expect([...(result?.ranFiles ?? [])].sort()).toEqual([RAN_FILE, OWED_FILE])
		expect(result).toMatchObject({ status: 'passed', skipsFiles: true })
	})
})

describe(
	'runGateSteps: a declared scoped step that skips files',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('a passed scoped step with --exclude → skipsFiles, selects scoped', async () => {
			const root = createScratchRepository({ 'src/keep.ts': 'export const keep = 1\n' })
			const base = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
			writeFiles({ root, files: { 'src/a.ts': 'a\n' } })
			git({ root, args: ['add', '-A'] })
			git({ root, args: ['commit', '-q', '-m', 'feat: change'] })
			const tree = computeStateTree(root)
			writeFiles({
				root,
				files: {
					'step.sh': `cp selection.json "$DIALECTE_GATE_SELECTION"\nprintf ' \\342\\234\\223 ${RAN_FILE} (2 tests)\\n Test Files  1 passed (1)\\n      Tests  2 passed (2)\\n'\n`,
				},
			})
			writeFileSync(
				join(root, 'selection.json'),
				JSON.stringify({
					schema: 1,
					base,
					tree,
					changed: 1,
					selected: [{ id: 'T0', reasons: ['always'] }],
					skipped: [],
				}),
			)

			const result = await runOne({
				root,
				step: {
					name: 'scoped',
					run: 'sh ./step.sh vitest --exclude x',
					counts: 'tests',
					scoped: true,
				},
				extra: { scope: { base, tree } },
			})

			expect(result).toMatchObject({ status: 'passed', selects: 'scoped', skipsFiles: true })
		})
	},
)

describe('recordGate: the record a run writes', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('a --shard step → the stored step holds skipsFiles', async () => {
		const root = createScratchRepository({ vitest: STAND_IN, mode: 'pass' })
		const results = await runGateSteps({
			root,
			steps: [{ name: 'tests', run: 'sh ./vitest run --shard 1/2', counts: 'tests' }],
			packageJson: { scripts: {} },
		})

		recordGateOf({ root, mode: 'fast', results })

		const steps = readGateRecords(root).flatMap((record) => record.steps)
		expect(steps.find((step) => step.name === 'tests')).toMatchObject({
			skipsFiles: true,
			selects: 'all',
			ranFiles: [RAN_FILE],
		})
	})
})
