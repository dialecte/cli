/** A print run of `runner run` on a fresh lot, the agent not on PATH unless scripted. */
import { caseEventsOf } from '../../../test/lot-station-workspace.ts'
import { fakeClaudeRowOf } from '../../factory/runner/__tests__/fake-agent-row.ts'
import { fakePrintAgentOf } from '../../factory/runner/__tests__/print-kit.ts'
import { shortStateHome } from '../../factory/runner/__tests__/relay-kit.ts'
import { defaultRunnerDeps } from '../runner-deps.ts'
import { runnerLotOf } from './runner-station-kit.ts'
import { printedRunOf } from './runner-verb-print.ts'

import type { FakePrintScript } from '../../factory/runner/__tests__/fake-acp-script.types.ts'
import type { RunnerDeps } from '../../factory/runner/station/station-run.types.ts'
import type { PrintCase, PrintCaseParams } from './print-run-kit.types.ts'

export const MISSING_AGENT = 'dialecte-no-such-agent'

export const RESULT_LINE = JSON.stringify({
	type: 'result',
	subtype: 'success',
	is_error: false,
	result: 'done',
	session_id: 'print-session',
	total_cost_usd: 0.25,
	usage: {
		input_tokens: 10,
		output_tokens: 20,
		cache_read_input_tokens: 30,
		cache_creation_input_tokens: 40,
	},
	modelUsage: { 'claude-sonnet-5-5': {} },
})

const ANSWERING: FakePrintScript = { stdoutLines: [RESULT_LINE] }

/** A verb run on a fresh lot: what it printed, the lot, and both fakes, disposed after `check`. */
export async function withPrintRun(
	params: PrintCaseParams & { check(run: PrintCase): Promise<void> },
): Promise<void> {
	const station = params.station ?? 'test-writer'
	const lot = runnerLotOf({
		station,
		...(station === 'reviewer' ? { round: 1 } : { step: 1 }),
	})
	const agent = fakeClaudeRowOf({ script: params.agent ?? {} })
	const print = fakePrintAgentOf({ script: params.print ?? ANSWERING })
	const home = shortStateHome()
	const env = { ...process.env, ...home.env }
	const base = defaultRunnerDeps({
		env,
		cwd: lot.worktree,
		out: () => undefined,
	})
	const versionFolders: string[] = []
	const merged: RunnerDeps = {
		...base,
		rows: {
			acp: [
				{
					...agent.row,
					...(params.agent === undefined && { command: MISSING_AGENT }),
				},
			],
			print: [
				{
					...print.agent,
					...(params.printCommand !== undefined && {
						command: params.printCommand,
					}),
				},
			],
		},
		stateHome: { environment: home.env },
		...params.deps,
	}
	// the version question is answered here, so a case's own `runChild` sees the print run alone
	const deps: RunnerDeps = {
		...merged,
		runChild: async (call) => {
			if (call.args.at(-1) !== '--version') return await merged.runChild(call)
			versionFolders.push(call.cwd)
			const version = params.printVersion ?? '2.1.347'
			return { exitCode: 0, output: `${version} (Claude Code)\n` }
		},
	}
	const said = printedRunOf({
		argv: ['run', lot.name, ...(params.flags ?? ['--fallback', 'print'])],
		cwd: lot.cwd,
		env,
		deps,
	})
	try {
		await params.check({
			said,
			lotName: lot.name,
			worktree: lot.worktree,
			versionCalls: () => versionFolders.length,
			versionFolders: () => versionFolders,
			events: () => caseEventsOf(lot),
			printLog: print.log,
		})
	} finally {
		await said.catch(() => undefined)
		home.dispose()
		agent.dispose()
		print.dispose()
	}
}
