/**
 * `runner judge` over a scratch repository and the fake agent: run in this process, or as a real child of the cli so
 * a case can send it a signal; and the run records its repository holds.
 */
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { realpathSync } from 'node:fs'
import { delimiter, join } from 'node:path'

import { CLI_SOURCE } from '../../../test/cli-floor-workspace.constants.ts'
import { git, initializeRepository, temporaryFolder } from '../../../test/scratch-repository.ts'
import { JUDGED_TEXT } from '../../factory/judgement/__tests__/judgement-run-kit.ts'
import { readStream } from '../../factory/records/read-stream.ts'
import { fakeClaudeRowOf, shimOf } from '../../factory/runner/__tests__/fake-agent-row.ts'
import { shortStateHome } from '../../factory/runner/__tests__/relay-kit.ts'
import { vocabularyFixtureOf } from '../../factory/runner/__tests__/station-kit.ts'
import { PINNED_AGENTS } from '../../factory/runner/pinned-agents.constants.ts'
import { RUN_BUDGET } from '../../factory/runner/run-budget.constants.ts'
import { JSON_RPC_RATE_LIMITED } from '../../factory/runner/runner.constants.ts'
import { DIALECTE_RUNNER_AGENT_ENV } from '../../factory/runner/station/run-station.constants.ts'
import { defaultRunnerDeps } from '../runner-deps.ts'
import { printedRunOf } from './runner-verb-print.ts'

import { onTestFinished } from 'vitest'

import type { FactoryRecord } from '../../factory/records/records.types.ts'
import type { FakeTurn } from '../../factory/runner/__tests__/fake-acp-script.types.ts'
import type { FakeAgent } from '../../factory/runner/__tests__/fake-agent-row.ts'
import type { RunnerVocabulary } from '../../factory/runner/station/station-run.types.ts'

/** A turn the provider refuses, so the run ends failed. */
export const LIMITED_TURN: FakeTurn = {
	steps: [],
	end: { kind: 'error', code: JSON_RPC_RATE_LIMITED, message: 'no' },
}

export function folderOf(): string {
	return realpathSync.native(temporaryFolder('dialecte-judge-'))
}

/** The environment of a case: its own state home, outside every runner agent. */
export function judgeEnvOf(params: {
	state: Record<string, string>
}): Record<string, string | undefined> {
	return { ...process.env, ...params.state, [DIALECTE_RUNNER_AGENT_ENV]: undefined }
}

/** The deps of a judgement on the fake agent, asked from `cwd`. */
export function judgeDepsOf(params: {
	env: Record<string, string | undefined>
	cwd: string
	fake: FakeAgent
	vocabulary?: RunnerVocabulary
}) {
	const { env, cwd, fake, vocabulary = vocabularyFixtureOf() } = params
	return {
		...defaultRunnerDeps({ env, cwd, out: () => undefined }),
		vocabulary,
		tiersAt: () => vocabularyFixtureOf().tiers,
		findExecutable: ({ word }: { word: string }) => word,
		rows: { acp: [fake.row], print: [] },
		bounds: { stallMs: 5_000, budget: RUN_BUDGET },
		onInterrupt: () => () => undefined,
		interrupted: () => false,
	}
}

/** A committed repository holding the judged file, and `runner` run in it on the fake agent. */
export function judgeCaseOf(turns: readonly FakeTurn[]) {
	const root = realpathSync.native(
		initializeRepository({
			root: join(folderOf(), 'repository'),
			files: { 'DESIGN-A.md': JUDGED_TEXT, 'src/ended.ts': 'one\ntwo\nthree\n' },
		}),
	)
	const head = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
	const home = shortStateHome()
	const fake = fakeClaudeRowOf({ script: { turns: [...turns] } })
	onTestFinished(function removeAgent() {
		fake.dispose()
		home.dispose()
	})
	function run(params: { argv: string[]; cwd?: string; vocabulary?: RunnerVocabulary }) {
		const { argv, cwd = root, vocabulary } = params
		const env = judgeEnvOf({ state: home.env })
		const deps = judgeDepsOf({ env, cwd, fake, vocabulary })
		return printedRunOf({ argv, cwd, env, deps })
	}
	return { run, root, head, fake }
}

/** The month of now in UTC, as a run's stream names it. */
export function monthNow(): string {
	return new Date().toISOString().slice(0, 'yyyy-mm'.length)
}

/** The names of the record refs a repository holds, local and shared. */
export function recordRefsOf(root: string): string[] {
	const args = ['for-each-ref', '--format=%(refname)', 'refs/atelier', 'refs/atelier-local']
	return git({ root, args })
		.split('\n')
		.filter((line) => line !== '')
}

/** The current records of this month's runs, those another record replaces left out. */
export function runsKeptIn(root: string): FactoryRecord[] {
	const stream = `runs/${monthNow()}`
	const read = readStream({ root, stream, visibility: 'local' })
	if (!read.ok) return []
	const records = read.records.map(({ value }) => value as FactoryRecord)
	const replaced = new Set(records.flatMap((record) => record.supersedes))
	return records.filter((record) => !replaced.has(record.id))
}

/** `dialecte runner <argv>` as a real child in `cwd`, the fake agent on its PATH as the pinned adapter. */
export function judgeChildOf(params: {
	cwd: string
	fake: FakeAgent
	state: Record<string, string>
	argv: string[]
}) {
	const { cwd, fake, state, argv } = params
	shimOf({ fake, command: PINNED_AGENTS[0]?.command ?? '', folder: fake.folder })
	const env = {
		...judgeEnvOf({ state }),
		PATH: `${fake.folder}${delimiter}${process.env.PATH ?? ''}`,
	}
	const child = spawn(process.execPath, [CLI_SOURCE, 'runner', ...argv], {
		cwd,
		env,
		stdio: ['ignore', 'pipe', 'pipe'],
	})
	onTestFinished(function endChild() {
		child.kill('SIGKILL')
	})
	let said = ''
	for (const stream of [child.stdout, child.stderr]) {
		stream.setEncoding('utf8').on('data', (chunk: string) => {
			said += chunk
		})
	}
	let hasExited = false
	const exited = once(child, 'close').then(([code, signal]) => {
		hasExited = true
		return { code: code as number | null, signal: signal as NodeJS.Signals | null }
	})
	return {
		/** What it printed on both streams so far. */
		said: () => said,
		hasExited: () => hasExited,
		interrupt: () => void child.kill('SIGINT'),
		exited,
	}
}
