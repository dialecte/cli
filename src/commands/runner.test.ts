/**
 * `dialecte runner run` on a real lot and the scripted Claude fake: the printed lines and the exit of a station that
 * ran, a failed outcome and a run that was refused, its `--json` object, and the linked-worktree guard. The lines are
 * written out here, never read from the constants under test.
 */
import { STATION_LOT, STATION_LOT_INDEX } from '../../test/lot-station-workspace.constants.ts'
import { caseEventsOf } from '../../test/lot-station-workspace.ts'
import { createSelfJudgeWorkspace } from '../../test/self-judge-workspace.ts'
import { fakeClaudeRowOf } from '../factory/runner/__tests__/fake-agent-row.ts'
import { parsedJsonOf, runnerDepsOf, runnerLotOf } from './__tests__/runner-station-kit.ts'
import { runnerFaultsOf, shownOf, verbOf } from './__tests__/runner-verb-case.ts'
import { startAndEndOf } from './__tests__/station-case.ts'
import { runRunner } from './runner.ts'

import { describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { FakeTurn, FakeUsage } from '../factory/runner/__tests__/fake-acp-script.types.ts'
import type { PinnedAgent } from '../factory/runner/runner.types.ts'
import type { RunnerDeps } from '../factory/runner/station/station-run.types.ts'
import type { VerbAnswer } from './__tests__/runner-verb-case.ts'

/** A turn that states its usage and a served model, so the run is whole. */
const WHOLE_TURN: FakeTurn = {
	steps: [{ kind: 'chunk', text: 'The tests are written.' }],
	end: {
		kind: 'result',
		stopReason: 'end_turn',
		usage: {
			inputTokens: 10,
			outputTokens: 20,
			cachedReadTokens: 30,
			cachedWriteTokens: 40,
			totalTokens: 100,
		},
		modelUsage: [{ model: 'claude-sonnet-5-5', token_count: 100 }],
	},
}

/** Runs `runner run <lot> <flags>` on a fresh test-writer lot and a fake playing `turns`; `row` changes the fake's row. */
async function ranOf(params: {
	turns: readonly FakeTurn[]
	flags?: string[]
	row?: Partial<PinnedAgent>
	deps?: Partial<RunnerDeps>
	/** The word that names the lot after `run`; its full name by default. */
	wordOf?(lot: StationLot): string
}): Promise<{ lot: StationLot; answer: VerbAnswer; run: string | undefined }> {
	const lot = runnerLotOf({ station: 'test-writer', step: 1 })
	const fake = fakeClaudeRowOf({ script: { turns: params.turns } })
	const kit = runnerDepsOf({ lot, rows: { acp: [{ ...fake.row, ...params.row }] } })
	try {
		const answer = await verbOf({
			argv: ['run', params.wordOf?.(lot) ?? lot.name, ...(params.flags ?? [])],
			home: kit.home.path,
			cwd: lot.worktree,
			deps: ({ base }) => ({ ...kit.deps, out: base.out, ...params.deps }),
		})
		const { start } = startAndEndOf(caseEventsOf(lot))
		return { lot, answer, run: start?.id }
	} finally {
		kit.home.dispose()
		fake.dispose()
	}
}

describe('runner run: a station that ran -> the started, watch and ended lines, exit 0', () => {
	it.skipIf(process.platform === 'win32')(
		'V-1a a test-writer turn ending end_turn -> started, watch and ended lines exact, exit 0',
		async () => {
			const { lot, answer, run } = await ranOf({ turns: [WHOLE_TURN] })

			expect(answer.exitCode).toBe(0)
			expect(lot.name).toBe(STATION_LOT)
			expect(answer.printed.slice(0, 2)).toEqual([
				`runner: ${lot.name} test-writer step 1 started, run ${run}, session session-claude on claude-agent-acp@1.2.3 (tier standard, model sonnet)`,
				'runner: watch and answer with dialecte runner attach session-claude',
			])
			expect(shownOf(answer).stderr).toEqual([])
			expect(shownOf(answer).stdout.slice(2)).toEqual([
				expect.stringMatching(
					new RegExp(
						`^runner: ${lot.name} test-writer step 1 ended no verdict, exit 0 \\(end_turn\\), run ${run}: tokens 100 \\(exact\\), model claude-sonnet-5-5, \\d+(\\.\\d+)? s$`,
					),
				),
			])
		},
	)

	it.skipIf(process.platform === 'win32')(
		'V-1a the same run with --json -> one object valid against runner.schema.json, kind run, exit 0',
		async () => {
			const { lot, answer, run } = await ranOf({ turns: [WHOLE_TURN], flags: ['--json'] })

			expect(answer.exitCode).toBe(0)
			expect(runnerFaultsOf(answer.output)).toEqual([])
			expect(JSON.parse(answer.output)).toMatchObject({
				schema: 1,
				kind: 'run',
				lot: lot.name,
				station: 'test-writer',
				step: 1,
				round: null,
				run,
				via: 'acp',
				sessionId: 'session-claude',
				agentPin: 'claude-agent-acp@1.2.3',
				outcome: { kind: 'ended', stopReason: 'end_turn' },
				exit: 0,
			})
		},
	)
})

describe('runner run: the lot named any way lot prime accepts -> the station runs', () => {
	it.skipIf(process.platform === 'win32').each<{ name: string; wordOf(lot: StationLot): string }>([
		{
			name: 'by its index -> the ended line of the full name, exit 0',
			wordOf: () => STATION_LOT_INDEX,
		},
		{
			name: 'by the path of its lot folder -> the ended line, exit 0',
			wordOf: (lot) => lot.lotFolder,
		},
		{ name: 'by the .dialecte/lot link -> the ended line, exit 0', wordOf: () => '.dialecte/lot' },
	])('$name', async ({ wordOf }) => {
		const { lot, answer, run } = await ranOf({ turns: [WHOLE_TURN], wordOf })

		expect(shownOf(answer)).toEqual({
			exitCode: 0,
			stdout: [
				expect.any(String),
				expect.any(String),
				expect.stringMatching(
					new RegExp(
						`^runner: ${lot.name} test-writer step 1 ended no verdict, exit 0 .*run ${run}:`,
					),
				),
			],
			stderr: [],
		})
	})
})

describe('runner run --json: standard output holds the object alone, the human lines go to standard error', () => {
	it.skipIf(process.platform === 'win32')(
		'V-1c run --json -> one object valid against the schema on stdout; the started then watch lines on stderr',
		async () => {
			const written: string[] = []
			const spy = vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
				written.push(String(chunk))
				return true
			})
			const { lot, answer, run } = await ranOf({ turns: [WHOLE_TURN], flags: ['--json'] }).finally(
				() => spy.mockRestore(),
			)

			expect({ exitCode: answer.exitCode, printed: answer.printed }).toEqual({
				exitCode: 0,
				printed: [],
			})
			expect(runnerFaultsOf(answer.output)).toEqual([])
			expect(written.join('')).toBe(
				`runner: ${lot.name} test-writer step 1 started, run ${run}, session session-claude on claude-agent-acp@1.2.3 (tier standard, model sonnet)\nrunner: watch and answer with dialecte runner attach session-claude\n`,
			)
		},
	)
})

/** Deps whose interrupt hook is called as it is registered, before the start is recorded. */
const INTERRUPTED_AT_ONCE: Partial<RunnerDeps> = {
	onInterrupt: (hook) => {
		hook()
		return () => undefined
	},
}

const INTERRUPTED_LINE = 'the run was interrupted before its start was recorded: nothing recorded'

describe('runner run: interrupted before its start -> refused, nothing recorded', () => {
	it.skipIf(process.platform === 'win32').each<{
		name: string
		flags: string[]
		refusalShown(answer: VerbAnswer): unknown
		expected: unknown
	}>([
		{
			name: 'V-1d as text -> the interrupted-before-start line on stderr, exit 2',
			flags: [],
			refusalShown: (answer) => shownOf(answer),
			expected: { exitCode: 2, stdout: [], stderr: [`runner: refused: ${INTERRUPTED_LINE}`] },
		},
		{
			name: 'V-1d with --json -> the refusal object of interrupted-before-start, exit 2',
			flags: ['--json'],
			refusalShown: (answer) => ({
				exitCode: answer.exitCode,
				answer: answer.answer,
				printed: answer.printed,
				object: parsedJsonOf({ text: answer.output }),
			}),
			expected: {
				exitCode: 2,
				answer: undefined,
				printed: [],
				object: {
					schema: 1,
					kind: 'refusal',
					refusal: 'interrupted-before-start',
					line: INTERRUPTED_LINE,
				},
			},
		},
	])('$name', async ({ flags, refusalShown, expected }) => {
		const { lot, answer } = await ranOf({ turns: [], flags, deps: INTERRUPTED_AT_ONCE })

		expect(refusalShown(answer)).toEqual(expected)
		expect(caseEventsOf(lot)).toEqual([])
	})
})

describe('runner run: a failed outcome -> the ended line names it, exit 1', () => {
	it.skipIf(process.platform === 'win32')(
		'V-1b a turn answered -32003 -> ended limit, exit 5 (rate-limited), verb exit 1',
		async () => {
			const { lot, answer, run } = await ranOf({
				turns: [{ steps: [], end: { kind: 'error', code: -32003, message: 'rate limited' } }],
			})

			expect(shownOf(answer)).toEqual({
				exitCode: 1,
				stdout: [
					expect.any(String),
					expect.any(String),
					expect.stringMatching(
						new RegExp(
							`^runner: ${lot.name} test-writer step 1 ended limit, exit 5 \\(rate-limited\\), run ${run}: tokens unknown \\(partial\\), model unknown, \\d+(\\.\\d+)? s$`,
						),
					),
				],
				stderr: [],
			})
		},
	)
})

/** A turn that ends `end_turn` reporting only these usage parts. */
function partialTurnOf(usage: FakeUsage): FakeTurn {
	return { steps: [], end: { kind: 'result', stopReason: 'end_turn', usage } }
}

describe('runner run: a turn that leaves out a part -> the held total on the ended line', () => {
	it.skipIf(process.platform === 'win32').each<{ name: string; usage: FakeUsage; word: string }>([
		{ name: 'a total only -> the total', usage: { totalTokens: 100 }, word: '100' },
		{
			name: 'parts and no total -> their sum',
			usage: { inputTokens: 10, outputTokens: 20, cachedReadTokens: 30 },
			word: '60',
		},
	])('$name, partial', async ({ usage, word }) => {
		const { answer } = await ranOf({ turns: [partialTurnOf(usage)] })

		expect(shownOf(answer).stdout.at(-1)).toContain(`: tokens ${word} (partial), model `)
	})

	it.skipIf(process.platform === 'win32')(
		'a part absent with --json -> the object passes the schema, the part left out',
		async () => {
			const turns = [partialTurnOf({ totalTokens: 100 })]

			const { answer } = await ranOf({ turns, flags: ['--json'] })

			expect(runnerFaultsOf(answer.output)).toEqual([])
			expect(JSON.parse(answer.output)).toHaveProperty('observation.tokens', { total: 100 })
		},
	)
})

describe('runner run: a run refused -> its line after "runner: refused: ", exit 2, nothing recorded', () => {
	it.skipIf(process.platform === 'win32')(
		'G-1 the pinned command not on PATH -> runner: refused: … is not on PATH …, exit 2, no station recorded',
		async () => {
			const { answer, run } = await ranOf({
				turns: [],
				row: { command: '/nonexistent/claude-agent-acp' },
			})

			expect(shownOf(answer)).toMatchObject({ exitCode: 2, stdout: [] })
			expect(shownOf(answer).stderr).toContain(
				'runner: refused: /nonexistent/claude-agent-acp is not on PATH: install the pinned adapter claude-agent-acp 1.2.3 yourself; the cli never installs it',
			)
			expect(run).toBeUndefined()
		},
	)
})

/** Deps that fail the case when the run reaches any of them. */
const UNREACHED_DEPS = {
	prime: () => {
		throw new Error('the run went on past the guard')
	},
} as unknown as RunnerDeps

describe('runner run from a linked worktree of the cli repository -> refused as lot is, nothing run', () => {
	it.skipIf(process.platform === 'win32').each<{
		name: string
		flags: string[]
		outputOf(line: string): string
		faultsOf(output: string): readonly string[]
	}>([
		{
			name: 'V-7 as text -> the guard line naming main’s build, exit 2',
			flags: [],
			outputOf: (line) => line,
			faultsOf: () => [],
		},
		{
			name: 'V-7 with --json -> { schema: 1, error: <line>, next: null }, exit 2',
			flags: ['--json'],
			outputOf: (line) => JSON.stringify({ schema: 1, error: line, next: null }, null, 2),
			faultsOf: runnerFaultsOf,
		},
	])('$name', async ({ flags, outputOf, faultsOf }) => {
		const workspace = createSelfJudgeWorkspace()
		const started = `${workspace.worktreeA}/src/cli.ts`
		const line = `runner: this cli runs from the linked worktree ${workspace.worktreeA} (started as ${started}), and a worktree never judges its own repository: run the main checkout’s build, node ${workspace.main}/dist/cli.js runner … (npm run build in ${workspace.main} first); nothing done`

		const result = await runRunner({
			argv: ['run', '0712', ...flags],
			cwd: workspace.worktreeA,
			env: process.env,
			invokedPath: started,
			deps: UNREACHED_DEPS,
		})

		const output = String(result.output)
		expect({ exitCode: result.exitCode, answer: result.answer, output }).toEqual({
			exitCode: 2,
			answer: undefined,
			output: outputOf(line),
		})
		expect(faultsOf(output)).toEqual([])
	})
})
