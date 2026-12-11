/**
 * `runGateSteps` records a vitest step narrowed by test name as `selects: 'named'` with no ran files: the module
 * lines of a name-narrowed run list files whose other cases were skipped, so none of them ran whole.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { SCRATCH_REPOSITORY_TIMEOUT } from '../../../test/scratch-checks.constants.ts'
import {
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { computeStateTree } from '../gate-records/state-hash.ts'
import { runGateSteps } from './run-gate.ts'

import { describe, expect, it } from 'vitest'

import type { NamedTestFailure } from '../tdd/tests-record.types.ts'
import type { GateStep } from './gate-config.types.ts'

/** The file the stand-in prints a module line for when no test file is named. */
const RAN_FILE = 'src/a.test.ts'

/**
 * A stand-in for vitest; its `mode` file says how it behaves:
 * - `pass`: a passing module line for each `*.test.ts` word (else `RAN_FILE`);
 * - `broken`: a failing module line and its `FAIL` line, exit 1;
 * - `keyless`: a failing module line and the failed counts, no `FAIL` line, exit 1;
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
if [ "$mode" = keyless ]; then
	printf ' \\342\\235\\257 ${RAN_FILE} (1 test | 1 failed)\\n Test Files  1 failed (1)\\n      Tests  1 failed (1)\\n'
	exit 1
fi
for file in $files; do printf ' \\342\\234\\223 %s (2 tests | 1 skipped)\\n' "$file"; done
printf ' Test Files  1 passed (1)\\n      Tests  1 passed | 1 skipped (2)\\n'
`

type Mode = 'pass' | 'broken' | 'keyless' | 'flaky'

/** A package folder holding the stand-in and its mode. */
function packageIn(params: { mode: Mode; scripts?: Record<string, string> }): string {
	const root = temporaryFolder('dialecte-name-narrowed-')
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

const CHANGED_NAMED: GateStep = {
	name: 'tests',
	run: 'sh ./vitest run --changed -t foo',
	counts: 'tests',
	changedOnly: true,
}

async function runOne(params: {
	root: string
	step: GateStep
	extra?: Partial<Parameters<typeof runGateSteps>[0]>
}) {
	const [result] = await runGateSteps({
		root: params.root,
		steps: [params.step],
		packageJson: { scripts: {} },
		...params.extra,
	})
	return result
}

describe('runGateSteps: a step narrowed by test name', () => {
	it('a passed changed-only step with -t → selects named, no ran file', async () => {
		const result = await runOne({
			root: packageIn({ mode: 'pass' }),
			step: CHANGED_NAMED,
		})

		expect(result).toMatchObject({
			status: 'passed',
			selects: 'named',
			ranFiles: [],
		})
	})

	it('a passed step selecting all with --testNamePattern → selects named, no ran file, no projects', async () => {
		const result = await runOne({
			root: packageIn({ mode: 'pass' }),
			step: {
				name: 'tests',
				run: 'sh ./vitest run --testNamePattern foo',
				counts: 'tests',
			},
		})

		expect(result).toMatchObject({
			status: 'passed',
			selects: 'named',
			ranFiles: [],
		})
		expect(result?.projects).toBeUndefined()
	})

	it('a failed named step → its failing key kept, no ran file', async () => {
		const result = await runOne({
			root: packageIn({ mode: 'broken' }),
			step: CHANGED_NAMED,
		})

		expect(result).toMatchObject({
			status: 'failed',
			selects: 'named',
			ranFiles: [],
			failingKeys: [RAN_FILE],
			failingCases: [`${RAN_FILE} > g > c`],
		})
	})

	it('a failed named step with no FAIL line → no failing key, no ran file', async () => {
		const result = await runOne({
			root: packageIn({ mode: 'keyless' }),
			step: CHANGED_NAMED,
		})

		expect(result).toMatchObject({
			status: 'failed',
			selects: 'named',
			ranFiles: [],
		})
		expect(result?.failingKeys).toBeUndefined()
	})

	it('a named step flaky in parallel, passing in its serial rerun → named, no ran file', async () => {
		const result = await runOne({
			root: packageIn({ mode: 'flaky' }),
			step: CHANGED_NAMED,
		})

		expect(result).toMatchObject({
			status: 'passed',
			selects: 'named',
			ranFiles: [],
		})
	})

	it('a step running an npm script that holds -t → selects named, no ran file', async () => {
		const root = packageIn({
			mode: 'pass',
			scripts: { s: 'sh ./vitest run -t foo' },
		})

		const [result] = await runGateSteps({
			root,
			steps: [{ name: 'tests', run: 'npm run s', counts: 'tests' }],
			packageJson: { scripts: { s: 'sh ./vitest run -t foo' } },
		})

		expect(result).toMatchObject({
			status: 'passed',
			selects: 'named',
			ranFiles: [],
		})
	})

	it('the owed pass of a named step, which printed the owed file → the merged step is named with no ran file', async () => {
		const owedEntry: NamedTestFailure = {
			key: 'src/owed.test.ts',
			cases: ['src/owed.test.ts > g > c'],
			mode: 'fast',
			head: 'h1',
			stateHash: 's1',
			at: '2026-12-01T10:00:00.000Z',
		}

		const root = packageIn({ mode: 'pass' })

		const result = await runOne({
			root,
			step: CHANGED_NAMED,
			extra: { owed: { failures: [owedEntry], hasFile: () => true } },
		})

		expect(result).toMatchObject({
			status: 'passed',
			selects: 'named',
			ranFiles: [],
		})
		expect(readFileSync(join(root, 'calls.txt'), 'utf8')).toContain('--passWithNoTests')
	})
})

describe(
	'runGateSteps: a declared scoped vitest step narrowed by test name',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('a passed scoped step with -t → selects named, no ran file', async () => {
			const root = createScratchRepository({
				'src/keep.ts': 'export const keep = 1\n',
			})
			const base = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
			writeFiles({ root, files: { 'src/a.ts': 'a\n' } })
			git({ root, args: ['add', '-A'] })
			git({ root, args: ['commit', '-q', '-m', 'feat: change'] })
			const tree = computeStateTree(root)
			writeFiles({
				root,
				files: {
					'step.sh': `cp selection.json "$DIALECTE_GATE_SELECTION"\nprintf ' \\342\\234\\223 ${RAN_FILE} (2 tests | 1 skipped)\\n Test Files  1 passed (1)\\n      Tests  1 passed | 1 skipped (2)\\n'\n`,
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

			const [result] = await runGateSteps({
				root,
				steps: [
					{
						name: 'scoped',
						run: 'sh ./step.sh vitest -t foo',
						counts: 'tests',
						scoped: true,
					},
				],
				packageJson: {},
				scope: { base, tree },
			})

			expect(result).toMatchObject({
				status: 'passed',
				selects: 'named',
				ranFiles: [],
			})
		})
	},
)
