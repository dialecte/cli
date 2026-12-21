/**
 * Shared helpers of the `gate --fast` lot-base suites: the vitest stand-in, the lot fixtures, the plain-checkout run.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { runGate } from '../src/commands/gate.ts'
import { CALLS_FILE, FAILING_FILE, TEST_FILE } from './gate-fast-lot-helpers.constants.ts'
import { WIRED_DEFAULT_SCRIPTS } from './rule-gaps-unwired.constants.ts'
import { git, temporaryFolder } from './scratch-repository.ts'
import { createStepLot } from './step-events-lot.ts'

import type { GateStep } from '../src/lib/gate/gate-config.types.ts'
import type { StepLot } from './step-events-lot.types.ts'

/** A stand-in for vitest: appends its arguments to `calls.txt` in `state` (outside the repository), passes one file; fails while `failing` exists in `state`. */
export function fakeVitest(params: { state: string }): string {
	return `
printf '%s\\n' "$*" >> '${join(params.state, CALLS_FILE)}'
if [ -e '${join(params.state, FAILING_FILE)}' ]; then
	printf ' \\342\\235\\257 ${TEST_FILE} (1 test | 1 failed)\\n FAIL  ${TEST_FILE} > g > c\\n Test Files  1 failed (1)\\n      Tests  1 failed (1)\\n'
	exit 1
fi
printf ' \\342\\234\\223 ${TEST_FILE} (2 tests)\\n Test Files  1 passed (1)\\n      Tests  2 passed (2)\\n'
`
}

/** The argument lines the stand-in was called with, in order. */
export function callsOf(state: string): string[] {
	const file = join(state, CALLS_FILE)
	return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n') : []
}

/** A step lot with the vitest stand-in in its package; `state` holds what the stand-in records. */
export function createFastLot(params: { step: GateStep; full?: GateStep[] }) {
	const state = temporaryFolder('dialecte-fast-lot-state-')
	const lot = createStepLot({
		fast: [params.step],
		...(params.full && { full: params.full }),
		files: { vitest: fakeVitest({ state }) },
		extraPackage: {
			devDependencies: { vitest: '^4.1.8' },
			scripts: {
				...WIRED_DEFAULT_SCRIPTS,
				'test:changed': 'sh ./vitest run --changed',
			},
		},
	})
	return { lot, state }
}

/** The lot base: `main` of the lot's repository. */
export function lotBaseOf(lot: StepLot): string {
	return git({ root: lot.workspace.repository, args: ['rev-parse', 'main'] }).trim()
}

/** A real run of the same step in the worktree seen as a plain checkout (moved to a folder no lot names), then moved back. */
export async function runAsPlainCheckout(lot: StepLot): Promise<void> {
	const plain = join(lot.worktree, '..', 'plain-checkout')
	git({ root: lot.workspace.repository, args: ['worktree', 'move', lot.worktree, plain] })
	await runGate({ cwd: plain, argv: [] })
	git({ root: lot.workspace.repository, args: ['worktree', 'move', plain, lot.worktree] })
}
