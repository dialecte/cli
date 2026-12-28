/** The version question on a real child, through the runner's own `runChild`. */
import { PRINT_AGENTS } from '../factory/runner/fallback/print-agents.constants.ts'
import { printVersionOf } from '../factory/runner/fallback/print-version.ts'
import { runChild } from '../lib/progress/run-child.ts'
import { createSystemClock } from '../lib/progress/system-clock.ts'

import { describe, expect, it } from 'vitest'

describe('printVersionOf: a real child printing its version -> that version', () => {
	it('node printing the floor, through the cli runChild -> 2.1.347', async () => {
		const [row] = PRINT_AGENTS
		if (row === undefined) throw new Error('no print row')
		const script = "console.log('2.1.347 (Claude Code)')"

		await expect(
			printVersionOf({
				agent: { ...row, command: process.execPath, args: ['-e', script, '--'] },
				cwd: process.cwd(),
				clock: createSystemClock(),
				runChild,
			}),
		).resolves.toEqual('2.1.347')
	})
})
