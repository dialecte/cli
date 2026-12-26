/** A turn the case holds until it lets go: no row depends on how long a turn lasts. */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { shortStateHome } from '../../factory/runner/__tests__/relay-kit.ts'

import { onTestFinished } from 'vitest'

import type { FakeTurnStep } from '../../factory/runner/__tests__/fake-acp-script.types.ts'

export type TurnGate = {
	/** The step that holds the turn. */
	step: FakeTurnStep
	release(): void
	/** `check`, after which the turn is released whatever it did, so the run can end. */
	releasedAfter<Run>(check: (run: Run) => Promise<void>): (run: Run) => Promise<void>
}

/** A gate of one test, its folder removed once the test is over. */
export function turnGateOf(): TurnGate {
	const folder = shortStateHome()
	const path = join(folder.path, 'turn-end')
	onTestFinished(folder.dispose)
	function release(): void {
		writeFileSync(path, '')
	}
	return {
		step: { kind: 'wait-for-file', path },
		release,
		releasedAfter: (check) =>
			async function checkThenRelease(run) {
				try {
					await check(run)
				} finally {
					release()
				}
			},
	}
}
