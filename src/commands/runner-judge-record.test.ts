/**
 * `runner judge` keeps its run and says when it could not: the floor it stands behind, the writer it hands in, the
 * two lines and the `--json` key of a run not recorded, and the record a real repository holds afterwards.
 */
import { git, initializeRepository, writeFiles } from '../../test/scratch-repository.ts'
import { createSelfJudgeWorkspace } from '../../test/self-judge-workspace.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import {
	ANSWERED,
	APPROVES_NOTHING,
	claimOf,
	COST,
	EVERY_RESULT,
	FAILED,
	FLATTENED,
	HEADER,
	HOSTILE,
	INVALID,
	LOOKS_REFUSED,
	outcomeOf,
	reportOf,
	sha256Of,
	shippedKindBytesOf,
} from '../factory/judgement/__tests__/judgement-kit.ts'
import {
	answerTextOf,
	JUDGED_TEXT,
	messageTurnOf,
	SILENT_TURN,
} from '../factory/judgement/__tests__/judgement-run-kit.ts'
import { judgementRunBodyOf } from '../factory/judgement/judgement-run-record.ts'
import { eventually, promptTextsOf } from '../factory/runner/__tests__/chat-kit.ts'
import { fakeClaudeRowOf } from '../factory/runner/__tests__/fake-agent-row.ts'
import { shortStateHome } from '../factory/runner/__tests__/relay-kit.ts'
import { vocabularyFixtureOf } from '../factory/runner/__tests__/station-kit.ts'
import { escapeControlCharacters } from '../lib/print/print.ts'
import {
	folderOf,
	judgeCaseOf,
	judgeChildOf,
	judgeDepsOf,
	judgeEnvOf,
	LIMITED_TURN,
	monthNow,
	recordRefsOf,
	runsKeptIn,
} from './__tests__/runner-judge-child.ts'
import { PINNED_VERSION } from './__tests__/runner-run-child.ts'
import { runnerFaultsOf } from './__tests__/runner-verb-case.ts'
import { defaultRunnerDeps } from './runner-deps.ts'
import { judgementDepsOf } from './runner-judge-deps.ts'
import { judgementLinesOf, judgementObjectOf } from './runner-judge-render.ts'
import { runRunner } from './runner.ts'

import { describe, expect, it, onTestFinished, vi } from 'vitest'

import type { ReportChange } from '../factory/judgement/__tests__/judgement-kit.ts'
import type { FakeTurn } from '../factory/runner/__tests__/fake-acp-script.types.ts'

const SOUND_TURN = messageTurnOf({ text: answerTextOf([claimOf({ at: 'src/ended.ts:2' })]) })
const JUDGE = ['judge', 'design-facts', 'DESIGN-A.md']
const STARTED =
	'runner: judgement design-facts started, session session-claude on claude-agent-acp@1.2.3 (tier standard, model sonnet)\n'
/** A cli started from its sources takes over 20 s on a loaded machine. */
const CHILD_WAIT_MILLISECONDS = 45_000

describe.skipIf(process.platform === 'win32')(
	'runRunner: a judgement from a linked worktree of the cli’s own repository -> refused as a run is, no agent started',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each<{ name: string; flags: string[]; outputOf(line: string): string }>([
			{ name: 'as text', flags: [], outputOf: (line) => line },
			{
				name: 'with --json',
				flags: ['--json'],
				outputOf: (line) => JSON.stringify({ schema: 1, error: line, next: null }, null, 2),
			},
		])('$name -> the guard’s line, exit 2', async ({ flags, outputOf }) => {
			const workspace = createSelfJudgeWorkspace()
			const cwd = workspace.worktreeA
			writeFiles({ root: cwd, files: { 'DESIGN-A.md': JUDGED_TEXT } })
			const home = shortStateHome()
			const fake = fakeClaudeRowOf({ script: { turns: [SOUND_TURN] } })
			const silenced = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
			onTestFinished(function removeAgent() {
				silenced.mockRestore()
				fake.dispose()
				home.dispose()
			})
			const env = judgeEnvOf({ state: home.env })
			const started = `${cwd}/src/cli.ts`
			const line = `runner: this cli runs from the linked worktree ${cwd} (started as ${started}), and a worktree never judges its own repository: run the main checkout’s build, node ${workspace.main}/dist/cli.js runner … (npm run build in ${workspace.main} first); nothing done`

			const result = await runRunner({
				argv: [...JUDGE, ...flags],
				cwd,
				env,
				invokedPath: started,
				deps: judgeDepsOf({ env, cwd, fake }),
			})

			expect({
				exitCode: result.exitCode,
				output: String(result.output),
				agent: fake.log(),
			}).toEqual({ exitCode: 2, output: outputOf(line), agent: [] })
		})
	},
)

describe('judgementDepsOf: the deps of a call -> keep the run in the work tree’s repository', () => {
	it('a body kept -> one record in the local stream of the month', () => {
		const root = initializeRepository({ root: `${folderOf()}/repository` })
		const { kind, subject, tree, observation } = reportOf()
		const body = judgementRunBodyOf({ kind, subject, tree, observation })
		const deps = defaultRunnerDeps({ env: process.env, cwd: root, out: () => undefined })

		const kept = outcomeOf(() => judgementDepsOf({ cwd: root, deps }).keepRun({ root, body }))

		expect(kept).toEqual({ id: expect.any(String), month: monthNow() })
		expect(recordRefsOf(root)).toEqual([`refs/atelier-local/runs/${monthNow()}`])
		expect(runsKeptIn(root).map((record) => record.body)).toEqual([body])
	})
})

describe.skipIf(process.platform === 'win32')(
	'runner judge: an answer, and no answer -> one current record in the local ref of the month',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each<{ name: string; turn: FakeTurn; exitCode: number; end: Record<string, unknown> }>([
			{
				name: 'an answer -> exit 0, kept as answered with its tokens',
				turn: SOUND_TURN,
				exitCode: 0,
				end: {
					state: 'answered',
					servedModels: ['model-s'],
					tokens: { input: 10, output: 20, cacheRead: 30, cacheWrite: 40, total: 100 },
					exactness: 'exact',
				},
			},
			{
				name: 'no answer -> exit 1, kept as failed with the outcome’s word',
				turn: LIMITED_TURN,
				exitCode: 1,
				end: expect.objectContaining({ state: 'failed', outcome: 'rate-limited' }),
			},
		])('$name', async ({ turn, exitCode, end }) => {
			const { run, root, head } = judgeCaseOf([turn])

			const shown = await run({ argv: JUDGE })

			expect({ exitCode: shown.exitCode, stderr: shown.stderr }).toEqual({
				exitCode,
				stderr: STARTED,
			})
			expect(recordRefsOf(root)).toEqual([`refs/atelier-local/runs/${monthNow()}`])
			expect(runsKeptIn(root).map((record) => record.body)).toEqual([
				{
					judgement: 'design-facts',
					kindHash: sha256Of(String(shippedKindBytesOf({ name: 'design-facts' }))),
					side: 'lot',
					inputs: [
						{ what: 'file', hash: sha256Of(JUDGED_TEXT) },
						{ what: 'head', hash: head },
					],
					askedTier: 'standard',
					setModel: 'sonnet',
					end,
				},
			])
		})
	},
)

describe.skipIf(process.platform === 'win32')(
	'runner judge: a refusal before the start -> no record ref made',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each<{ name: string; words: string[] }>([
			{ name: 'a file that is not there', words: ['design-facts', 'nope.md'] },
			{ name: 'an unknown kind', words: ['nope', 'DESIGN-A.md'] },
		])('$name', async ({ words }) => {
			const { run, root } = judgeCaseOf([SOUND_TURN])

			const shown = await run({ argv: ['judge', ...words] })

			expect({ exitCode: shown.exitCode, refs: recordRefsOf(root) }).toEqual({
				exitCode: 2,
				refs: [],
			})
		})
	},
)

describe.skipIf(process.platform === 'win32')(
	'judgeVerb: a start that was not kept -> one line on standard error beside the started line',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		/** An escape that marks the reason, so a line that passed through it shows. */
		const marking = {
			...vocabularyFixtureOf(),
			escape: (text: string) => text.replaceAll('symbolic ref', 'symbolic ref (escaped)'),
		}

		/** A case whose month's ref is symbolic, which the store refuses to write. */
		function unwritableCaseOf(turn: FakeTurn) {
			const judged = judgeCaseOf([turn])
			const ref = `refs/atelier-local/runs/${monthNow()}`
			git({ root: judged.root, args: ['symbolic-ref', ref, 'refs/heads/main'] })
			return { ...judged, why: `stream: ${ref} is a symbolic ref (escaped)` }
		}

		it.each<{ name: string; turn: FakeTurn; exitCode: number }>([
			{ name: 'an answer -> exit 0 as before', turn: SOUND_TURN, exitCode: 0 },
			{ name: 'no answer -> exit 1 as before', turn: LIMITED_TURN, exitCode: 1 },
		])('$name, a line at the start and one before the cost line', async ({ turn, exitCode }) => {
			const { run, why } = unwritableCaseOf(turn)

			const shown = await run({ argv: JUDGE, vocabulary: marking })

			const lines = shown.stdout.split('\n')
			expect({
				exitCode: shown.exitCode,
				stderr: shown.stderr,
				beforeCost: lines.at(-3),
				cost: lines.at(-2)?.startsWith('Checked by design-facts'),
			}).toEqual({
				exitCode,
				stderr: `${STARTED}runner: the start of this judgement is not recorded: ${why}\n`,
				beforeCost: `This run is not recorded: ${why}`,
				cost: true,
			})
		})

		it('with --json -> the reasons in the object, which the schema accepts', async () => {
			const { run } = unwritableCaseOf(SOUND_TURN)

			const shown = await run({ argv: [...JUDGE, '--json'] })

			expect(runnerFaultsOf(shown.stdout)).toEqual([])
			expect(JSON.parse(shown.stdout)).toHaveProperty('notRecorded', [
				`stream: refs/atelier-local/runs/${monthNow()} is a symbolic ref`,
			])
		})
	},
)

describe.skipIf(process.platform === 'win32')(
	'runner judge: a real process ended by an interrupt mid-turn -> the end is in the ref',
	{ timeout: 2 * CHILD_WAIT_MILLISECONDS },
	() => {
		it('ended by that signal, the run kept as stopped, its count at least', async () => {
			const { root } = judgeCaseOf([])
			const home = shortStateHome()
			const fake = fakeClaudeRowOf({
				script: {
					initialize: {
						protocolVersion: 1,
						agentInfo: { name: 'claude-agent-acp', version: PINNED_VERSION },
						agentCapabilities: {
							loadSession: true,
							sessionCapabilities: { resume: {}, close: {}, list: {} },
						},
						authMethods: [],
					},
					turns: [SILENT_TURN],
				},
			})
			onTestFinished(function removeAgent() {
				fake.dispose()
				home.dispose()
			})
			const child = judgeChildOf({ cwd: root, fake, state: home.env, argv: JUDGE })
			await eventually({
				check: () => child.hasExited() || promptTextsOf(fake).length === 1,
				milliseconds: CHILD_WAIT_MILLISECONDS,
			})
			expect({ exited: child.hasExited(), said: child.said() }).toMatchObject({ exited: false })

			child.interrupt()
			const ended = await child.exited

			expect(ended).toEqual({ code: null, signal: 'SIGINT' })
			expect(runsKeptIn(root).map((record) => record.body)).toEqual([
				expect.objectContaining({
					end: {
						state: 'failed',
						outcome: 'stopped',
						servedModels: [],
						tokens: {},
						exactness: 'atLeast',
					},
				}),
			])
		})
	},
)

const ALL_HOLD = '2 claims: 2 hold, 0 absent as said, 0 differ, 0 not found, 0 unproven'
const DAMAGED = 'stream: refs/atelier-local/runs/2026-12 is not a commit'

describe('judgementLinesOf: a run that was not recorded -> one line says so and why', () => {
	it.each<{ name: string; change: ReportChange; lines: string[] }>([
		{
			name: 'after refused looks and a refused answer -> the line right before the cost line',
			change: { refusedLooks: 2, refused: ['$.claims: missing'], notRecorded: [DAMAGED] },
			lines: [
				LOOKS_REFUSED,
				'A first answer was refused: $.claims: missing',
				`This run is not recorded: ${DAMAGED}`,
			],
		},
		{
			name: 'two reasons -> both on the one line',
			change: { notRecorded: ['body.side: missing', DAMAGED] },
			lines: [`This run is not recorded: body.side: missing; ${DAMAGED}`],
		},
		{
			name: 'a reason that would start lines and drive a terminal -> one escaped line',
			change: { notRecorded: [HOSTILE] },
			lines: [`This run is not recorded: ${FLATTENED}`],
		},
	])('$name', ({ change, lines }) => {
		const vocabulary = {
			...vocabularyFixtureOf(),
			escape: (text: string) => escapeControlCharacters({ text }),
		}

		expect(judgementLinesOf({ report: reportOf(change), vocabulary })).toEqual([
			HEADER,
			ALL_HOLD,
			'',
			APPROVES_NOTHING,
			...lines,
			COST,
		])
	})
})

const ENDS: { name: string; change: ReportChange; object: Record<string, unknown> }[] = [
	{
		name: 'an answered run',
		change: { end: { state: 'answered', claims: EVERY_RESULT } },
		object: ANSWERED,
	},
	{
		name: 'an invalid answer',
		change: { end: { state: 'invalid-answer', faults: ['$.claims: missing'] } },
		object: INVALID,
	},
	{
		name: 'a failed run',
		change: { end: { state: 'failed', outcome: { kind: 'no-verdict' } } },
		object: FAILED,
	},
]

describe('judgementObjectOf: a run that was not recorded -> the reasons, one object the runner’s schema accepts', () => {
	it.each(ENDS)('$name with reasons', ({ change, object }) => {
		const made = judgementObjectOf({ report: reportOf({ ...change, notRecorded: [DAMAGED] }) })

		expect({ made, faults: runnerFaultsOf(JSON.stringify(made)) }).toEqual({
			made: { ...object, notRecorded: [DAMAGED] },
			faults: [],
		})
	})

	it.each(ENDS)('$name without reasons -> no such key', ({ change }) => {
		expect(judgementObjectOf({ report: reportOf(change) })).not.toHaveProperty('notRecorded')
	})
})
