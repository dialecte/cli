/**
 * `gate --fast` in a lot's own worktree whose lot base is not HEAD measures the lot from its base: the tdd step, and a
 * changed-only vitest step it can rewrite with `--changed <lot base>`; a step it cannot rewrite runs as written and says
 * so, and its run never stands as the lot's gate.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	CHANGED_RUN,
	FAILING_FILE,
	NO_TEST_CODE,
	REBASABLE_STEP,
	SCRIPT_STEP,
	TEST_FILE,
} from '../../test/gate-fast-lot-helpers.constants.ts'
import {
	callsOf,
	createFastLot,
	lotBaseOf,
	runAsPlainCheckout,
} from '../../test/gate-fast-lot-helpers.ts'
import {
	SCRATCH_REPOSITORY_TIMEOUT,
	TDD_GATE_TIMEOUT,
} from '../../test/scratch-checks.constants.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { VITEST_FOLDER } from '../../test/scratch-vitest-package.constants.ts'
import { readGateRecords } from '../lib/gate-records/gate-records.ts'
import { headStateHashOf } from '../lib/gate-records/state-hash.ts'
import { UNCOMMITTED_ONLY_NOTE } from '../lib/gate/changed-from.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { testEvidenceRefusalOf } from '../lib/tdd/test-evidence.ts'
import { runGate } from './gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StepLot } from '../../test/step-events-lot.types.ts'
import type { GateStep } from '../lib/gate/gate-config.types.ts'
import type { TestsRecordGate } from '../lib/tdd/tests-record.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/**
 * A lot's own worktree one commit beyond its base (a test file and its production file); the lot base is `main`.
 * `exempt` declares the tdd step exempt (the receipts of the committed test file are not this file's subject).
 */
function lotWithCommit(params: { step: GateStep; exempt?: boolean }) {
	const { lot, state } = createFastLot({ step: params.step })
	const { worktree } = lot
	writeFiles({
		root: worktree,
		files: {
			[TEST_FILE]: "import { expect, it } from 'vitest'\nit('one', () => expect(1).toBe(1))\n",
			'src/a.ts': 'export const a = 1\n',
		},
	})
	git({ root: worktree, args: ['add', '-A'] })
	git({ root: worktree, args: ['commit', '-q', '-m', 'feat: a'] })
	// the receipts of a non-exempt lot are judged through the suite's own vitest, linked as a package holds it
	if (params.exempt === false) {
		mkdirSync(join(worktree, 'node_modules', '.bin'), { recursive: true })
		symlinkSync(VITEST_FOLDER, join(worktree, 'node_modules', 'vitest'))
		symlinkSync(
			join('..', 'vitest', 'vitest.mjs'),
			join(worktree, 'node_modules', '.bin', 'vitest'),
		)
	}
	if (params.exempt !== false)
		writeFiles({
			root: worktree,
			files: {
				'.dialecte/lot.json': `${JSON.stringify({ tdd: 'exempt: a fixture' })}\n`,
			},
		})
	return { lot, state, base: lotBaseOf(lot) }
}

/** The lot's gate part, or undefined without a file or a part. */
function gatePartOf(lot: StepLot): TestsRecordGate | undefined {
	const file = join(lot.lotFolder, STORE_FILES.tests)
	if (!existsSync(file)) return undefined
	return (JSON.parse(readFileSync(file, 'utf8')) as { gate?: TestsRecordGate }).gate
}

describe(
	'gate --fast in a lot own worktree with commits',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it(
			'G-1 a committed test file, a clean tree → the tdd step measures the lot, its base line under it',
			async () => {
				const { lot } = lotWithCommit({ step: REBASABLE_STEP, exempt: false })

				const result = await runGate({ cwd: lot.worktree, argv: [] })

				expect(result.output).not.toContain(NO_TEST_CODE)
				expect(result.output).toMatch(/tdd base: [0-9a-f]{7,} \(lot base /)
			},
			TDD_GATE_TIMEOUT,
		)

		it('G-2 a clean tree, the default changed-only step → vitest called with the lot base; the part counts its files on the head tree', async () => {
			const { lot, state, base } = lotWithCommit({ step: REBASABLE_STEP })

			const result = await runGate({ cwd: lot.worktree, argv: [] })

			expect(callsOf(state)).toEqual([`${CHANGED_RUN} ${base}`])
			expect(result.exitCode).toBe(0)
			expect(gatePartOf(lot)?.testFiles?.total).toBe(1)
			expect(gatePartOf(lot)?.stateHash).toBe(headStateHashOf({ root: lot.worktree }))
		})

		it('G-3 an uncommitted edit on top → still called with the lot base', async () => {
			const { lot, state, base } = lotWithCommit({ step: REBASABLE_STEP })
			writeFileSync(join(lot.worktree, 'src/a.ts'), 'export const a = 2\n')

			await runGate({ cwd: lot.worktree, argv: [] })

			expect(callsOf(state)).toEqual([`${CHANGED_RUN} ${base}`])
		})

		it('G-4 a step the gate cannot rewrite (an npm script) → run as written, said so, recorded uncommitted, never the gate part', async () => {
			const { lot, state } = lotWithCommit({ step: SCRIPT_STEP })

			const result = await runGate({ cwd: lot.worktree, argv: [] })

			expect(result.output).toContain(UNCOMMITTED_ONLY_NOTE)
			const steps = readGateRecords(lot.worktree).flatMap((record) => record.steps)
			expect(steps.find((step) => step.name === 'unit')?.selects).toBe('uncommitted')
			expect(callsOf(state)).toEqual([CHANGED_RUN])
			expect(gatePartOf(lot)).toBeUndefined()
		})

		it('G-5 a green record of the bare step on the same tree, made outside a lot → not reused: run again with the lot base', async () => {
			const { lot, state, base } = lotWithCommit({ step: REBASABLE_STEP })
			await runAsPlainCheckout(lot)

			const result = await runGate({ cwd: lot.worktree, argv: [] })

			expect(result.output).not.toContain('reused')
			expect(callsOf(state)).toEqual([CHANGED_RUN, `${CHANGED_RUN} ${base}`])
		})

		it('G-6 the same run twice → the second is answered from the first, vitest called once, with the lot base', async () => {
			const { lot, state, base } = lotWithCommit({ step: REBASABLE_STEP })
			await runGate({ cwd: lot.worktree, argv: [] })

			const second = await runGate({ cwd: lot.worktree, argv: [] })

			expect(callsOf(state)).toEqual([`${CHANGED_RUN} ${base}`])
			expect(second.output).toContain('reused')
		})

		it('G-14 the step run as written failing → its failure opens in a part holding no counts; lot land refuses it', async () => {
			const { lot, state } = lotWithCommit({ step: SCRIPT_STEP })
			writeFileSync(join(state, FAILING_FILE), '')

			await runGate({ cwd: lot.worktree, argv: [] })
			const run = readGateRecords(lot.worktree).find((record) => record.mode === 'fast')

			expect(gatePartOf(lot)).toEqual({
				mode: 'fast',
				seq: run?.seq,
				at: expect.any(String),
				head: git({ root: lot.worktree, args: ['rev-parse', 'HEAD'] }).trim(),
				stateHash: headStateHashOf({ root: lot.worktree }),
				failures: [expect.objectContaining({ key: TEST_FILE })],
			})
			expect(
				testEvidenceRefusalOf({ lotFolder: lot.lotFolder, worktree: lot.worktree }),
			).toBeDefined()
		})

		it('G-18 that failure fixed (uncommitted), the step passing → exit 0, the failure cleared, still no counts, the red tree refused until the fix is committed', async () => {
			const { lot, state } = lotWithCommit({ step: SCRIPT_STEP })
			writeFileSync(join(state, FAILING_FILE), '')
			await runGate({ cwd: lot.worktree, argv: [] })
			rmSync(join(state, FAILING_FILE))
			writeFileSync(join(lot.worktree, 'src/a.ts'), 'export const a = 2\n')

			const result = await runGate({ cwd: lot.worktree, argv: [] })

			expect(gatePartOf(lot)?.failures).toEqual([])
			expect(gatePartOf(lot)?.tests).toBeUndefined()
			expect(gatePartOf(lot)?.testFiles).toBeUndefined()
			expect(result.exitCode).toBe(0)
			// HEAD is still the tree the red run read
			const evidence = { lotFolder: lot.lotFolder, worktree: lot.worktree }
			const onRedTree = testEvidenceRefusalOf(evidence)
			git({ root: lot.worktree, args: ['commit', '-qam', 'fix: a'] })
			expect([onRedTree, testEvidenceRefusalOf(evidence)]).toEqual([
				`gate --fast failed at its unit step on this tree: fix it, then run dialecte gate --fast --no-reuse in ${lot.worktree}`,
				undefined,
			])
		})
	},
)
