/**
 * `dialecte runner run --fallback print` on a real lot, the fake agent as both forms (F-0, F-3 to F-6, F-8, F-10,
 * F-11). Every line and word is written out here, never read from the constants under test.
 */
import { realpathSync } from 'node:fs'

import { eventually } from '../factory/runner/__tests__/chat-kit.ts'
import { RUN_BUDGET } from '../factory/runner/run-budget.constants.ts'
import { COMMAND_MAP } from '../lib/command-map/command-map.constants.ts'
import { runChild } from '../lib/progress/run-child.ts'
import { MISSING_AGENT, RESULT_LINE, withPrintRun } from './__tests__/print-run-kit.ts'
import { runnerFaultsOf } from './__tests__/runner-verb-case.ts'
import { pickOf, startAndEndOf } from './__tests__/station-case.ts'

import { describe, expect, it } from 'vitest'

import type {
	FakeAcpScript,
	FakePrintScript,
} from '../factory/runner/__tests__/fake-acp-script.types.ts'
import type { RunnerDeps } from '../factory/runner/station/station-run.types.ts'
import type { PrintCaseParams } from './__tests__/print-run-kit.types.ts'

const MISSING_PRINT = 'dialecte-no-such-print'

const AGENT_TEXT = 'runner claude-print; print fallback: tokens not exact, shell commands denied'
const ROUTE_LINE = 'runner: or run again with --fallback print'
const NO_SHARED_SIGN_IN = "runner: the print form shares the agent's sign-in: no fallback"
const NOT_INSTALLED = `${MISSING_AGENT} is not on PATH: install the pinned adapter claude-agent-acp 1.2.3 yourself; the cli never installs it`

const ERROR_LINE = JSON.stringify({ type: 'result', is_error: true })
const NO_USAGE_LINE = JSON.stringify({
	type: 'result',
	is_error: false,
	result: 'done',
})

const START_KEYS = ['executor', 'tier', 'model', 'vendor', 'agent', 'session', 'runner']
const END_KEYS = ['exit', 'verdict', 'model', 'tokens', 'money', 'session', 'agent', 'runner']

/** The `!` line said before a print run, after the refusal line that led to it. */
function noticeOf(refusal: string): string {
	return `! runner: ${refusal}: running in print form (claude-print): shell commands denied, tokens not exact`
}

function linesOf(text: string): string[] {
	return text.split('\n').filter((line) => line !== '')
}

describe('RUNNER_DEFINITION: the usage of runner run (F-0)', () => {
	it('the command map -> a usage line of run with --fallback print', () => {
		expect(COMMAND_MAP.runner.usage).toContain(
			'dialecte runner run <lot> --fallback print [--json]',
		)
	})
})

describe('runner run --fallback print: the agent not on PATH -> the station run in print form (F-3)', () => {
	it('a test-writer, the print fake answering -> the ! and ended lines, one unattested start and end, the print words, folder, stall bound and marker', async () => {
		const stallAfters: (number | undefined)[] = []
		const deps: Partial<RunnerDeps> = {
			bounds: { stallMs: 43_210, budget: RUN_BUDGET },
			runChild: (call) => {
				stallAfters.push(call.watchdog?.stallAfter)
				return runChild(call)
			},
		}
		await withPrintRun({
			deps,
			check: async (run) => {
				const said = await run.said
				const { start, end } = startAndEndOf(run.events())
				const logged = run.printLog().find((entry) => entry.kind === 'print')

				expect(linesOf(said.stderr)).toContain(noticeOf(NOT_INSTALLED))
				expect(said.stdout).toContain('tokens 100 (partial), model claude-sonnet-5-5')
				expect(said.exitCode).toBe(0)
				expect(run.events()).toHaveLength(2)
				expect(pickOf({ event: start, keys: START_KEYS })).toEqual({
					executor: 'command',
					tier: 'standard',
					model: 'sonnet',
					vendor: 'anthropic',
					agent: AGENT_TEXT,
				})
				expect(pickOf({ event: end, keys: END_KEYS })).toEqual({
					exit: 0,
					model: 'claude-sonnet-5-5',
					tokens: {
						input: 10,
						output: 20,
						cacheRead: 30,
						cacheWrite: 40,
						total: null,
					},
					money: { amount: 0.25, currency: 'USD' },
				})
				expect(end?.run).toBe(start?.id)
				expect(logged).toMatchObject({
					runnerAgent: '1',
					cwd: realpathSync(run.worktree),
				})
				expect(logged?.kind === 'print' && logged.argv.join(' ')).toContain(
					'-p --output-format json --model sonnet --permission-mode default',
				)
				expect(logged?.kind === 'print' && logged.stdin).toContain('test-writer')
				expect(stallAfters).toEqual([43_210])
			},
		})
	})

	it.each<{ name: string; print: FakePrintScript }>([
		{
			name: 'no result line, exit 0 -> failed, 15',
			print: { stdoutLines: ['boom'] },
		},
		{
			name: 'is_error true, exit 0 -> failed, 15',
			print: { stdoutLines: [ERROR_LINE] },
		},
		{
			name: 'a good result, exit 1 -> failed, 15',
			print: { stdoutLines: [RESULT_LINE], exitCode: 1 },
		},
	])('$name', async ({ print }) => {
		await withPrintRun({
			print,
			check: async (run) => {
				const said = await run.said
				const { end } = startAndEndOf(run.events())

				expect(pickOf({ event: end, keys: ['exit', 'verdict', 'runner'] })).toEqual({
					exit: 15,
					verdict: 'failed',
				})
				expect(said.exitCode).toBe(1)
			},
		})
	})
})

describe('runner run --fallback print: the agent refusing at start -> the station run in print form (F-4a)', () => {
	it.each<{
		name: string
		initialize: Partial<FakeAcpScript['initialize']>
		refusal: string
	}>([
		{
			name: 'the agent answers another version -> the print run, both events recorded',
			initialize: { agentInfo: { name: 'claude-agent-acp', version: '9.9.9' } },
			refusal: 'the agent is not the pinned adapter version: ',
		},
		{
			name: 'the agent exits during initialize -> the print run, both events recorded',
			initialize: { exitInstead: { steps: [], code: 1 } },
			refusal: 'the agent exited before it answered initialize: ',
		},
	])('$name', async ({ initialize, refusal }) => {
		const agent: Partial<FakeAcpScript> = {
			initialize: {
				protocolVersion: 1,
				agentInfo: { name: 'claude-agent-acp', version: '1.2.3' },
				agentCapabilities: {},
				...initialize,
			},
		}
		await withPrintRun({
			agent,
			check: async (run) => {
				const said = await run.said
				const notice = linesOf(said.stderr).find((line) => line.startsWith('! runner: '))

				expect(notice?.startsWith(`! runner: ${refusal}`)).toBe(true)
				expect(notice?.endsWith(noticeOf('').slice('! runner: '.length))).toBe(true)
				expect(run.events().map((event) => event.kind)).toEqual(['station.start', 'station.end'])
				expect(said.exitCode).toBe(0)
			},
		})
	})
})

/** A Claude session offering `sonnet`, changed by `session`. */
function agentOf(session: Partial<FakeAcpScript['session']>): Partial<FakeAcpScript> {
	const base = {
		sessionId: 'session-claude',
		models: [{ value: 'sonnet' }],
		model: 'sonnet',
	}
	return {
		session: { ...base, modes: ['default'], mode: 'default', ...session },
	}
}

describe('runner run: a refusal the print form does not answer -> nothing recorded (F-4b, F-5, F-6, F-8)', () => {
	it.each<{
		name: string
		params: PrintCaseParams
		lines: (string | RegExp)[]
	}>([
		{
			name: 'a sign-in asked at session/new with --fallback print -> the refusal and the shared sign-in line',
			params: { agent: agentOf({ authRequiredOnNew: 'sign in' }) },
			lines: [/^runner: refused: the agent asks for its own sign-in /u, NO_SHARED_SIGN_IN],
		},
		{
			name: 'the model not offered at session/new with --fallback print -> session-not-opened alone',
			params: { agent: agentOf({ models: [{ value: 'haiku' }] }) },
			lines: [/^runner: refused: the agent did not open the session: /u],
		},
		{
			name: 'the agent not on PATH and no fallback -> the refusal and the route line',
			params: { flags: [] },
			lines: [`runner: refused: ${NOT_INSTALLED}`, ROUTE_LINE],
		},
		{
			name: 'a reviewer, the agent not on PATH and no fallback -> the refusal alone, no route line',
			params: { station: 'reviewer', flags: [] },
			lines: [`runner: refused: ${NOT_INSTALLED}`],
		},
		{
			name: 'neither the agent nor the print command on PATH -> print-not-installed',
			params: { printCommand: MISSING_PRINT },
			lines: [`runner: refused: ${MISSING_PRINT} is not on PATH: the print form cannot run either`],
		},
		{
			name: 'a reviewer with --fallback print -> print-cannot-judge, no route line',
			params: { station: 'reviewer' },
			lines: [
				'runner: refused: the station reviewer judges, and the print form has no session to attest its verdict: run it on the agent',
			],
		},
	])('$name', async ({ params, lines }) => {
		await withPrintRun({
			...params,
			check: async (run) => {
				const said = await run.said

				expect(linesOf(said.stderr)).toEqual(
					lines.map((line) => (typeof line === 'string' ? line : expect.stringMatching(line))),
				)
				expect(run.printLog()).toEqual([])
				expect(run.events()).toEqual([])
				expect(said.exitCode).toBe(2)
			},
		})
	})
})

/** An `onInterrupt` that keeps the hook and counts its removals; `onRegistered` runs as it is registered. */
function interruptsOf(onRegistered: (hook: () => void) => void = () => undefined) {
	const seen: { hook?: () => void; removed: number } = { removed: 0 }
	function onInterrupt(hook: () => void) {
		seen.hook = hook
		onRegistered(hook)
		return () => {
			seen.removed += 1
		}
	}
	return { seen, onInterrupt }
}

describe('runner run --fallback print: an interrupt (F-10)', () => {
	it('the captured hook called during the print run -> one paired end, exit 12, verdict failed, unattested, the hook removed', async () => {
		const { seen, onInterrupt } = interruptsOf()
		await withPrintRun({
			print: { stdoutLines: [RESULT_LINE], delayMs: 1_500 },
			deps: { onInterrupt },
			check: async (run) => {
				await eventually({
					check: () => run.printLog().some((entry) => entry.kind === 'print'),
				})
				seen.hook?.()
				await run.said
				const { start } = startAndEndOf(run.events())
				const ends = run.events().filter((event) => event.kind === 'station.end')

				expect(
					ends.map((event) => pickOf({ event, keys: ['run', 'exit', 'verdict', 'runner'] })),
				).toEqual([{ run: start?.id, exit: 12, verdict: 'failed' }])
				expect(seen.removed).toBe(1)
			},
		})
	})

	it('an interrupt before the print start -> interrupted-before-start, nothing recorded, no print run, the hook removed', async () => {
		const { seen, onInterrupt } = interruptsOf((hook) => hook())
		await withPrintRun({
			deps: { onInterrupt, interrupted: () => true },
			check: async (run) => {
				const said = await run.said

				expect(linesOf(said.stderr)).toContain(
					'runner: refused: the run was interrupted before its start was recorded: nothing recorded',
				)
				expect(run.events()).toEqual([])
				expect(run.printLog()).toEqual([])
				expect(seen.removed).toBe(1)
				expect(said.exitCode).toBe(2)
			},
		})
	})
})

const NO_USAGE: FakePrintScript = { stdoutLines: [NO_USAGE_LINE] }

describe('runner run --fallback print: a result line with no usage -> the ended line and the --json object (F-11)', () => {
	it('text -> the ! line, then the ended line with tokens unknown, no started or watch line', async () => {
		await withPrintRun({
			print: NO_USAGE,
			check: async (run) => {
				const said = await run.said
				const { start } = startAndEndOf(run.events())
				const [ended, ...others] = linesOf(said.stdout)

				expect(linesOf(said.stderr)).toEqual([noticeOf(NOT_INSTALLED)])
				expect(ended?.replace(/, [\d.]+ s$/u, '')).toBe(
					`runner: ${run.lotName} test-writer step 1 ended no verdict, exit 0 (end_turn), run ${String(start?.id)}: tokens unknown (partial), model unknown`,
				)
				expect(others).toEqual([])
			},
		})
	})

	it('--json -> one object valid against the runner schema, via print, the ! line on standard error', async () => {
		await withPrintRun({
			print: NO_USAGE,
			flags: ['--fallback', 'print', '--json'],
			check: async (run) => {
				const said = await run.said

				expect(runnerFaultsOf(said.stdout)).toEqual([])
				expect(JSON.parse(said.stdout)).toMatchObject({
					via: 'print',
					agentPin: 'claude-print',
					partial: true,
				})
				expect(linesOf(said.stderr)).toEqual([noticeOf(NOT_INSTALLED)])
			},
		})
	})
})
