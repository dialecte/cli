import type { GateStep } from '../src/lib/gate/gate-config.types.ts'

export const CALLS_FILE = 'calls.txt'
export const FAILING_FILE = 'failing'
export const TEST_FILE = 'src/a.test.ts'
export const CHANGED_RUN = 'run --changed'
export const NO_TEST_CODE = 'no test code new or changed since the base'

export const REBASABLE_STEP: GateStep = {
	name: 'unit',
	run: 'sh ./vitest run --changed',
	counts: 'tests',
	changedOnly: true,
}

export const SCRIPT_STEP: GateStep = {
	name: 'unit',
	run: 'npm run test:changed',
	counts: 'tests',
	changedOnly: true,
}
