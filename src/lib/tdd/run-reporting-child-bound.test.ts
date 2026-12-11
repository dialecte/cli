import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { createFakeClock } from '../../../test/fake-clock.ts'
import { createFakeTree } from '../../../test/fake-process-tree.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { runReportingChild } from './run-reporting-child.ts'
import { REPORT_ENVIRONMENT_VARIABLE } from './tdd.constants.ts'

import { describe, expect, it, onTestFinished } from 'vitest'

import type { Clock } from '../progress/clock.types.ts'

const BOUND_MS = 600_000
/** Far above every bound of the rows: the watchdog never checks, and its timers never read as the bound's. */
const FAR_MS = 3_600_000_000
const GIVE_UP_MS = 5_000

/** A fake clock that records the milliseconds of each timer armed on it. */
function recordingClock() {
	const inner = createFakeClock()
	const armed: number[] = []
	const clock: Clock = {
		...inner,
		setTimeout(params) {
			armed.push(params.milliseconds)
			return inner.setTimeout(params)
		},
	}
	return { clock, inner, armed }
}

function isAlive(pid: number): boolean {
	try {
		process.kill(pid, 0)
		return true
	} catch {
		return false
	}
}

/** Resolves once `ready` holds, or after the give-up wait. */
async function until(ready: () => boolean): Promise<void> {
	const giveUpAt = Date.now() + GIVE_UP_MS
	while (!ready() && Date.now() < giveUpAt) await new Promise((resolve) => setImmediate(resolve))
}

function pidOf(file: string): number {
	return existsSync(file) ? Number(readFileSync(file, 'utf8')) : 0
}

/** A child that writes its pid, starts a grandchild of its group and writes its pid, then waits for ever. */
const LOOPING_CHILD = [
	"const { spawn } = require('node:child_process')",
	"const { writeFileSync } = require('node:fs')",
	"const grandchild = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1e9)'], { stdio: 'ignore' })",
	'writeFileSync(process.argv[2], String(grandchild.pid))',
	'writeFileSync(process.argv[1], String(process.pid))',
	'setInterval(() => {}, 1e9)',
].join(';')

describe('runReportingChild: the bound is on the run clock', { timeout: 30_000 }, () => {
	it('a looping child and its grandchild, the bound runs out on the clock → answered timed out, both gone', async () => {
		const { clock, inner, armed } = recordingClock()
		const root = temporaryFolder('dialecte-bound-root-')
		const leaderFile = join(root, 'leader.pid')
		const grandchildFile = join(root, 'grandchild.pid')
		onTestFinished(() => {
			const leader = pidOf(leaderFile)
			try {
				if (leader) process.kill(-leader, 'SIGKILL')
			} catch {
				// already gone
			}
		})

		const answer = runReportingChild({
			runner: 'vitest',
			command: process.execPath,
			args: ['-e', LOOPING_CHILD, leaderFile, grandchildFile],
			environment: {},
			run: {
				root,
				files: [],
				filter: 'all',
				timeoutMs: BOUND_MS,
				clock,
				watchdog: {
					stallAfter: FAR_MS,
					checkEvery: FAR_MS,
					...createFakeTree(),
				},
			},
		})
		await until(() => pidOf(leaderFile) > 0 && pidOf(grandchildFile) > 0)
		inner.advance(BOUND_MS)
		let answered = false
		void answer.finally(() => (answered = true))
		await until(() => answered)
		const settled = answered ? await answer : ('no answer' as const)
		await until(() => !isAlive(pidOf(grandchildFile)))

		expect({
			answer: settled,
			armed: armed.includes(BOUND_MS),
			grandchildAlive: isAlive(pidOf(grandchildFile)),
		}).toEqual({
			answer: expect.objectContaining({ timedOut: true }),
			armed: true,
			grandchildAlive: false,
		})
	})

	it('a child that ends at once with a report → the report, no timer left armed', async () => {
		const { clock, inner } = recordingClock()

		const answer = await runReportingChild({
			runner: 'vitest',
			command: process.execPath,
			args: [
				'-e',
				`require('node:fs').writeFileSync(process.env.${REPORT_ENVIRONMENT_VARIABLE}, '[]')`,
			],
			environment: {},
			run: {
				root: temporaryFolder('dialecte-bound-root-'),
				files: [],
				filter: 'all',
				timeoutMs: BOUND_MS,
				clock,
				watchdog: {
					stallAfter: FAR_MS,
					checkEvery: FAR_MS,
					...createFakeTree(),
				},
			},
		})

		expect({ answer, pending: inner.pending() }).toEqual({
			answer: [],
			pending: 0,
		})
	})
})
