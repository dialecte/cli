/** A hook's per-step reuse line read into the step: the origin keeps the mode of the run that answered. */
import { WRITTEN_REUSE_AT, WRITTEN_REUSE_HEAD } from '../../../test/gate-hook.constants.ts'
import { GATE_HOOK_STEP_REUSED_LINE } from '../gate/gate-config.constants.ts'
import { hookSummarySteps, readHookSteps } from './hook-output.ts'

import { describe, expect, it } from 'vitest'

const HEADER = ['', '> demo@1.0.0 test:hook', '> node src/cli.ts gate --hook']

/** The line `gate --hook` prints for the step `tests` answered from a record of the run `mode`. */
function reusedLineOf(params: { mode: string }): string {
	return GATE_HOOK_STEP_REUSED_LINE.replace('{step}', 'tests')
		.replace('{mode}', params.mode)
		.replace('{at}', WRITTEN_REUSE_AT)
		.replace('{head}', WRITTEN_REUSE_HEAD)
}

describe('a hook step answered from a record: the origin names the mode of that record', () => {
	it.each([
		{
			label: 'a fast record',
			mode: 'fast',
			origin: 'mode fast',
			reused: { at: WRITTEN_REUSE_AT, head: WRITTEN_REUSE_HEAD, mode: 'fast' },
		},
		{
			label: 'a word outside the six modes',
			mode: 'banana',
			origin: 'no mode',
			reused: { at: WRITTEN_REUSE_AT, head: WRITTEN_REUSE_HEAD },
		},
	])('$label → test:hook is reused, the origin has $origin', ({ mode, reused }) => {
		const steps = readHookSteps([...HEADER, reusedLineOf({ mode })].join('\n'))

		expect(hookSummarySteps({ steps, passed: true })).toEqual([
			expect.objectContaining({ name: 'test:hook', failed: false, reused }),
		])
	})
})
