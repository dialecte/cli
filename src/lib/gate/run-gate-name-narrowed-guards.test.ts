/**
 * guard: the steps that carry no name filter record what they recorded before (their selection and the files they
 * ran), and the words that choose files, not names, change nothing. The file imports only what the base holds.
 */
import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { runGateSteps } from './run-gate.ts'

import { describe, expect, it } from 'vitest'

import type { GateStep } from './gate-config.types.ts'

const STAND_IN = `
printf ' \\342\\234\\223 src/a.test.ts (2 tests)\\n Test Files  1 passed (1)\\n      Tests  2 passed (2)\\n'
`

async function recordedBy(step: GateStep) {
	const root = temporaryFolder('dialecte-name-guards-')
	writeFiles({ root, files: { vitest: STAND_IN } })
	const [result] = await runGateSteps({
		root,
		steps: [step],
		packageJson: { scripts: {} },
	})
	return result
}

describe('guard: a step with no name filter records its selection and its ran files', () => {
	it('guard: a changed-only step → selects changed, the file it ran', async () => {
		const result = await recordedBy({
			name: 'tests',
			run: 'sh ./vitest run --changed',
			counts: 'tests',
			changedOnly: true,
		})

		expect(result).toMatchObject({
			selects: 'changed',
			ranFiles: ['src/a.test.ts'],
		})
	})

	it('guard: a step selecting all → selects all, the file it ran', async () => {
		const result = await recordedBy({
			name: 'tests',
			run: 'sh ./vitest run',
			counts: 'tests',
		})

		expect(result).toMatchObject({
			selects: 'all',
			ranFiles: ['src/a.test.ts'],
		})
	})

	it.each([
		{ words: '--shard 1/2' },
		{ words: '--exclude src/other.test.ts' },
		{ words: '--bail 1' },
	])('guard: $words → selects all, the file it ran', async ({ words }) => {
		const result = await recordedBy({
			name: 'tests',
			run: `sh ./vitest run ${words}`,
			counts: 'tests',
		})

		expect(result).toMatchObject({
			selects: 'all',
			ranFiles: ['src/a.test.ts'],
		})
	})
})
