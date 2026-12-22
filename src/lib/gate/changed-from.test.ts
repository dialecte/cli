/**
 * `changedFromRunsOf`: the changed-only steps of a fast run in a lot, rebased onto the lot base when their command
 * allows it, else marked as measuring the uncommitted work only.
 */
import { UNCOMMITTED_ONLY_NOTE } from './changed-from.constants.ts'
import { changedFromRunsOf } from './changed-from.ts'

import { describe, expect, it } from 'vitest'

import type { PackageJson } from '../package-json.types.ts'
import type { ChangedRun } from './changed-from.types.ts'
import type { GateStep } from './gate-config.types.ts'

const COMMIT = 'c0ffee1'

const PACKAGE_JSON: PackageJson = {
	name: 'demo',
	scripts: { 'test:changed': 'vitest run --changed' },
}

function stepOf(params: { run: string; changedOnly?: boolean }): GateStep {
	return {
		name: 'unit',
		run: params.run,
		counts: 'tests',
		...(params.changedOnly !== false && { changedOnly: true }),
	}
}

function mapOf(step: GateStep): ChangedRun | undefined {
	return changedFromRunsOf({
		steps: [step],
		packageJson: PACKAGE_JSON,
		commit: COMMIT,
	}).get(step)
}

describe('changedFromRunsOf: a changed-only vitest step the gate can rebase', () => {
	it.each([
		{
			name: 'npx vitest run --changed → the same command with the lot base after --changed',
			run: 'npx vitest run --changed',
			expected: { run: `npx vitest run --changed ${COMMIT}` },
		},
		{
			name: 'the bare word between other flags → the lot base follows --changed, the flags keep their order',
			run: 'npx vitest run --changed --reporter=default',
			expected: {
				run: `npx vitest run --reporter=default --changed ${COMMIT}`,
			},
		},
	])('$name', ({ run, expected }) => {
		expect(mapOf(stepOf({ run }))).toEqual(expected)
	})
})

describe('changedFromRunsOf: a changed-only step the gate cannot rebase', () => {
	it.each([
		{ name: 'an npm script', run: 'npm run test:changed' },
		{ name: 'a chain of commands', run: 'a && vitest run --changed' },
		{ name: 'a ref the package wrote', run: 'vitest run --changed main' },
		{ name: 'another runner (jest --onlyChanged)', run: 'jest --onlyChanged' },
	])('$name → a note, no command', ({ run }) => {
		expect(mapOf(stepOf({ run }))).toEqual({ note: UNCOMMITTED_ONLY_NOTE })
	})
})

describe('changedFromRunsOf: a step that is not changed-only', () => {
	it('a whole-suite vitest step → no entry, whatever its command', () => {
		const step = stepOf({ run: 'npx vitest run', changedOnly: false })

		expect(
			changedFromRunsOf({
				steps: [step],
				packageJson: PACKAGE_JSON,
				commit: COMMIT,
			}).has(step),
		).toBe(false)
	})
})
