import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'

import { createFakeClock } from '../../../test/fake-clock.ts'
import { createFakeTree } from '../../../test/fake-process-tree.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { runChild } from '../progress/run-child.ts'
import { runReportingChild } from './run-reporting-child.ts'
import { REPORT_ENVIRONMENT_VARIABLE } from './tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../progress/run-child.ts', () => ({ runChild: vi.fn() }))

const BOUND_MS = 600_000
const FAR_MS = 3_600_000_000

/** The pid of a detached child that already ended: its group is gone, a kill of it is ESRCH, never another process. */
async function endedGroupPid(): Promise<number> {
	const child = spawn(process.execPath, ['-e', ''], {
		detached: true,
		stdio: 'ignore',
	})
	await new Promise((resolve) => child.on('close', resolve))
	return child.pid ?? 0
}

/**
 * A runChild that starts, optionally exits, writes the report, lets the bound run out on the clock, then settles.
 */
function stubRunChild(params: {
	pid: number
	exits: boolean
	advance: (milliseconds: number) => void
}): void {
	vi.mocked(runChild).mockImplementation(async (call) => {
		call.onProcessGroup?.(params.pid)
		if (params.exits) call.onExit?.(0)
		writeFileSync(call.environment?.[REPORT_ENVIRONMENT_VARIABLE] ?? '', '[]')
		params.advance(BOUND_MS)
		return { exitCode: 0, output: '' }
	})
}

async function reportedWith(params: { exits: boolean }) {
	const clock = createFakeClock()
	const pid = await endedGroupPid()
	const kill = vi.spyOn(process, 'kill')
	stubRunChild({ pid, exits: params.exits, advance: clock.advance })

	const answer = await runReportingChild({
		runner: 'vitest',
		command: 'unused',
		args: [],
		environment: {},
		run: {
			root: temporaryFolder('dialecte-bound-root-'),
			files: [],
			filter: 'all',
			timeoutMs: BOUND_MS,
			clock,
			watchdog: { stallAfter: FAR_MS, checkEvery: FAR_MS, ...createFakeTree() },
		},
	})
	return {
		answer,
		killed: kill.mock.calls.some(([target, signal]) => target === -pid && signal === 'SIGKILL'),
	}
}

afterEach(() => {
	vi.restoreAllMocks()
})

describe('runReportingChild: the bound against the runner process', () => {
	it('the runner exited before the bound ran out → its report, no timeout, and its group still stopped', async () => {
		const { answer, killed } = await reportedWith({ exits: true })

		expect({ answer, killed }).toEqual({ answer: [], killed: true })
	})

	it('the runner did not exit when the bound ran out → answered timed out', async () => {
		const { answer } = await reportedWith({ exits: false })

		expect(answer).toMatchObject({ timedOut: true })
	})
})
