/**
 * guard: the file-skipping words do not leak into the project claim (`testProjectsOf`), and the owed-keys rewrite of a
 * changed-only step answers as it did before the positional reader moved. The file imports only what the base holds.
 */
import { OWED_NOT_REWRITABLE_NOTE } from './owed-keys.constants.ts'
import { owedPlansOf, withoutChangedWord } from './owed-keys.ts'
import { testProjectsOf } from './step-projects.ts'

import { describe, expect, it } from 'vitest'

import type { GateStep } from './gate-config.types.ts'

const VITEST = './node_modules/.bin/vitest'

function claimOf(run: string): string[] | undefined {
	return testProjectsOf({
		step: { name: 'tests', run, counts: 'tests' },
		packageJson: { scripts: {} },
	})
}

describe('guard: testProjectsOf and the file-skipping words', () => {
	it.each([{ words: '--project p --shard 1/2' }, { words: '--project p a.test.ts' }])(
		'guard: run $words → no claim',
		({ words }) => {
			expect(claimOf(`${VITEST} run ${words}`)).toBeUndefined()
		},
	)

	it('guard: run --project p alone → claims p', () => {
		expect(claimOf(`${VITEST} run --project p`)).toEqual(['p'])
	})
})

describe('guard: the owed-keys rewrite of a changed-only step', () => {
	it('guard: --changed with a positional file → not rewritten', () => {
		expect(withoutChangedWord({ run: `${VITEST} run --changed a.test.ts` })).toEqual({
			note: OWED_NOT_REWRITABLE_NOTE,
		})
	})

	it('guard: --changed 2>&1 → still refused', () => {
		expect(withoutChangedWord({ run: `${VITEST} run --changed 2>&1` })).toEqual({
			note: OWED_NOT_REWRITABLE_NOTE,
		})
	})

	it('guard: the owed plan of a --changed step with a positional file → no rewritten run', () => {
		const step: GateStep = {
			name: 'tests',
			run: `${VITEST} run --changed a.test.ts`,
			counts: 'tests',
			changedOnly: true,
		}

		const plans = owedPlansOf({
			steps: [step],
			packageJson: { scripts: {} },
			owed: { failures: [], hasFile: () => true },
		})

		expect(plans.get(step)?.run).toBeUndefined()
	})
})
