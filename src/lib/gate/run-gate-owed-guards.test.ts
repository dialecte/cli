/**
 * guard: `runGateSteps` runs a step once, with no owed pass, whatever the ledger owes, in every case an owed pass
 * must never start. The files import only what the base holds: `owed` goes through a spread, the base ignores it.
 */
import { chmodSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { runGateSteps } from './run-gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { GateStep } from './gate-config.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A stand-in for vitest: it logs its arguments; it fails when the first word of its folder's `mode` is `broken`. */
const STAND_IN = `
printf '%s\\n' "$*" >> "$(dirname "$0")/calls.txt"
if [ "$(cat "$(dirname "$0")/mode")" = broken ]; then
	printf ' \\342\\235\\257 src/changed.test.ts (1 test | 1 failed)\\n FAIL  src/changed.test.ts > g > c\\n Test Files  1 failed (1)\\n      Tests  1 failed (1)\\n'
	exit 1
fi
printf ' \\342\\234\\223 src/changed.test.ts (2 tests)\\n Test Files  1 passed (1)\\n      Tests  2 passed (2)\\n'
`

const CHANGED_STEP: GateStep = {
	name: 'tests',
	run: 'sh ./vitest run --changed',
	counts: 'tests',
	changedOnly: true,
}

const OPEN_ENTRY = {
	key: 'src/a.test.ts',
	cases: ['src/a.test.ts > g > c'],
	mode: 'fast',
	head: 'h1',
	stateHash: 's1',
	at: '2026-12-01T10:00:00.000Z',
} as const

/** The ledger a fast run in a lot would hand the owed pass: one open key, every file held. */
const OWED = { owed: { failures: [OPEN_ENTRY], hasFile: () => true } }

function packageIn(mode: 'pass' | 'broken'): string {
	const root = temporaryFolder('dialecte-gate-owed-guards-')
	writeFiles({ root, files: { vitest: STAND_IN, mode } })
	return root
}

function callsOf(root: string): string[] {
	return readFileSync(join(root, 'calls.txt'), 'utf8').trim().split('\n')
}

async function runWith(params: { root: string; steps: GateStep[]; extra?: object }) {
	return runGateSteps({
		root: params.root,
		steps: params.steps,
		packageJson: {},
		...(params.extra ?? OWED),
	})
}

describe('guard: runGateSteps with an open ledger runs once where no owed pass belongs', () => {
	it('guard: a failed first run → its serial rerun only, no owed run', async () => {
		const root = packageIn('broken')

		const [result] = await runWith({ root, steps: [CHANGED_STEP] })

		expect(callsOf(root)).toEqual([
			'run --changed',
			'run --changed src/changed.test.ts --no-file-parallelism',
		])
		expect(result?.status).toBe('failed')
	})

	it.each([
		{
			how: 'a step that selects all',
			step: { ...CHANGED_STEP, run: 'sh ./vitest run', changedOnly: false },
		},
		{
			how: 'a step that counts no test',
			step: { name: 'tests', run: 'sh ./vitest run --changed' },
		},
		{ how: 'a test step that is not changed-only', step: { ...CHANGED_STEP, changedOnly: false } },
	])('guard: $how → run once, no extra run', async ({ step }) => {
		const root = packageIn('pass')

		const [result] = await runWith({ root, steps: [step] })

		expect(callsOf(root)).toHaveLength(1)
		expect(result?.status).toBe('passed')
	})

	it('guard: no owed given → a passing changed-only step runs once', async () => {
		const root = packageIn('pass')

		const [result] = await runWith({ root, steps: [CHANGED_STEP], extra: {} })

		expect(callsOf(root)).toEqual(['run --changed'])
		expect(result?.status).toBe('passed')
	})

	it('guard: the ledger holds keys but none is owed (HEAD holds none of the files) → run once, no owed pass', async () => {
		const root = packageIn('pass')

		const [result] = await runWith({
			root,
			steps: [CHANGED_STEP],
			extra: { owed: { failures: [OPEN_ENTRY], hasFile: () => false } },
		})

		expect(callsOf(root)).toEqual(['run --changed'])
		expect(result?.status).toBe('passed')
	})

	it('guard: the ledger holds keys but only of a project the step does not run (all left open) → run once, no owed pass', async () => {
		const root = packageIn('pass')
		const bin = join(root, 'bin')
		writeFiles({ root, files: { 'bin/vitest': `#!/bin/sh\n${STAND_IN}` } })
		chmodSync(join(bin, 'vitest'), 0o755)
		writeFileSync(join(bin, 'mode'), 'pass')
		vi.stubEnv('PATH', `${bin}:${process.env.PATH ?? ''}`)

		const [result] = await runWith({
			root,
			steps: [{ ...CHANGED_STEP, run: 'vitest run --project node --changed' }],
			extra: {
				owed: { failures: [{ ...OPEN_ENTRY, key: '|web| src/w.test.ts' }], hasFile: () => true },
			},
		})

		expect(callsOf(bin)).toEqual(['run --project node --changed'])
		expect(result?.status).toBe('passed')
	})
})
