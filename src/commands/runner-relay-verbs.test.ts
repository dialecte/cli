/** `runner list` and `attach`, and a verb run inside a runner agent. The lines are written out here. */
import { rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { caseEventsOf } from '../../test/lot-station-workspace.ts'
import { END_TURN, permissionAnswersOf } from '../factory/runner/__tests__/chat-kit.ts'
import { fakeClaudeRowOf } from '../factory/runner/__tests__/fake-agent-row.ts'
import { shortStateHome } from '../factory/runner/__tests__/relay-kit.ts'
import { sessionLockPath } from '../factory/runner/session-lock.ts'
import { runAddressOf } from './__tests__/relay-case.ts'
import { parsedJsonOf, runnerDepsOf, runnerLotOf } from './__tests__/runner-station-kit.ts'
import { runnerFaultsOf, shownOf, verbOf } from './__tests__/runner-verb-case.ts'
import {
	ASKING_TURN,
	attachThroughOf,
	endVerbCases,
	SESSION,
	verbOfRun,
	withHeldRun,
	withHeldTurn,
} from './__tests__/runner-verb-run.ts'
import { deadListenerAt, goneLockBeside } from './__tests__/runner-verb-socket.ts'
import { startAndEndOf } from './__tests__/station-case.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { FakeTurn } from '../factory/runner/__tests__/fake-acp-script.types.ts'
import type { VerbAnswer } from './__tests__/runner-verb-case.ts'

afterEach(endVerbCases)

describe('runner list: the live sessions with their lot and station', () => {
	it.skipIf(process.platform === 'win32')(
		'V-2a one live run beside a lock of a gone writer -> one line for the live session, --json valid with one session',
		async () => {
			await withHeldRun(async ({ run }) => {
				goneLockBeside(run)

				const text = await verbOfRun({ run, argv: ['list'] })
				const json = await verbOfRun({ run, argv: ['list', '--json'] })
				const start = startAndEndOf(run.recorded()).start

				expect(shownOf(text)).toEqual({
					exitCode: 0,
					stdout: [
						`session-claude claude-agent-acp pid ${process.pid} ${run.lot.name} test-writer step 1 run ${start?.id}`,
					],
					stderr: [],
				})
				expect(runnerFaultsOf(json.output)).toEqual([])
				expect(JSON.parse(json.output)).toMatchObject({
					kind: 'list',
					sessions: [
						{
							sessionId: SESSION,
							agentId: 'claude-agent-acp',
							pid: process.pid,
							lot: run.lot.name,
							station: 'test-writer',
							step: 1,
							round: null,
							run: start?.id,
						},
					],
				})
			})
		},
		30_000,
	)

	it.skipIf(process.platform === 'win32')(
		'V-2b no lock in the state home -> runner: no live session, exit 0',
		async () => {
			const home = shortStateHome()
			try {
				const answer = await verbOf({ argv: ['list'], home: home.path, cwd: home.path })

				expect(shownOf(answer)).toEqual({
					exitCode: 0,
					stdout: ['runner: no live session'],
					stderr: [],
				})
			} finally {
				home.dispose()
			}
		},
	)
})

describe('runner list: a relay that answers nothing and a lock of another format', () => {
	it.skipIf(process.platform === 'win32').each<{
		name: string
		argv: string[]
		breakSocket(path: string): unknown
		expected(path: string): ReturnType<typeof shownOf>
	}>([
		{
			name: 'V-2c the live run’s socket removed -> list says the socket is gone, naming it, exit 0',
			argv: ['list'],
			breakSocket: (path) => rmSync(path),
			expected: (path) => ({
				exitCode: 0,
				stdout: [
					`session-claude claude-agent-acp pid ${process.pid} (relay not reachable: the relay socket of session session-claude is gone: ${path})`,
				],
				stderr: [],
			}),
		},
		{
			name: 'V-2c attach to the session whose socket is gone -> refused with its line, exit 2',
			argv: ['attach', SESSION],
			breakSocket: (path) => rmSync(path),
			expected: (path) => ({
				exitCode: 2,
				stdout: [],
				stderr: [`runner: refused: the relay socket of session session-claude is gone: ${path}`],
			}),
		},
		{
			name: 'V-2c a socket file left by a killed listener -> list says no relay listens at it, exit 0',
			argv: ['list'],
			breakSocket: deadListenerAt,
			expected: (path) => ({
				exitCode: 0,
				stdout: [
					`session-claude claude-agent-acp pid ${process.pid} (relay not reachable: no relay listens at the socket of session session-claude: ${path})`,
				],
				stderr: [],
			}),
		},
	])(
		'$name',
		async ({ argv, breakSocket, expected }) => {
			await withHeldRun(async ({ run }) => {
				const path = runAddressOf({ home: run.home.path })?.path ?? ''
				await breakSocket(path)

				const answer = await verbOfRun({ run, argv })

				expect(shownOf(answer)).toEqual(expected(path))
			})
		},
		30_000,
	)

	it.skipIf(process.platform === 'win32')(
		'V-2c a lock of another format beside the live one -> ! runner: the lock-unreadable line on stderr, the live line kept, exit 0',
		async () => {
			await withHeldRun(async ({ run }) => {
				const live = sessionLockPath({
					agentId: 'claude-agent-acp',
					sessionId: SESSION,
					stateHome: { environment: { XDG_STATE_HOME: run.home.path } },
				})
				const other = join(dirname(live), 'ffffffffffffffff.lock')
				writeFileSync(other, 'a lock of another format\n')
				const written: string[] = []
				const spy = vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
					written.push(String(chunk))
					return true
				})
				const answer = await verbOfRun({ run, argv: ['list'] }).finally(() => spy.mockRestore())
				const start = startAndEndOf(run.recorded()).start

				expect(shownOf(answer)).toEqual({
					exitCode: 0,
					stdout: [
						`session-claude claude-agent-acp pid ${process.pid} ${run.lot.name} test-writer step 1 run ${start?.id}`,
					],
					stderr: [],
				})
				expect(written.join('')).toBe(
					`! runner: the session lock is not one this runner reads: ${other}\n`,
				)
			})
		},
		30_000,
	)
})

describe('runner attach: a live run -> the attached line, the history then live lines, the ended line', () => {
	it.skipIf(process.platform === 'win32')(
		'V-3a attach after the first chunk -> attached, prompt started, update, prompt ended and ended lines, exit 0',
		async () => {
			const turn: FakeTurn = {
				steps: [{ kind: 'chunk', text: 'one' }, ...ASKING_TURN.steps],
				end: END_TURN,
			}
			await withHeldTurn({
				turn,
				check: async (held) => {
					const answer = await attachThroughOf(held)
					const { run } = held
					const start = startAndEndOf(run.recorded()).start

					const shown = shownOf(answer)
					expect({
						...shown,
						stdout: shown.stdout.map((line) => line.replace(/^prompt \S+ /, 'prompt P ')),
					}).toEqual({
						exitCode: 0,
						stderr: [],
						stdout: [
							`runner: attached to session-claude (${run.lot.name} test-writer step 1, run ${start?.id})`,
							'prompt P from runner started',
							'update agent_message_chunk: one',
							'permission permission-1 asked: Print the folder',
							'permission permission-1 allow by outside',
							'prompt P ended: end_turn',
							'runner: session session-claude ended: end_turn, exit 0',
						],
					})
				},
			})
		},
		30_000,
	)

	it.skipIf(process.platform === 'win32').each<{
		name: string
		flags: string[]
		refusalShown(answer: VerbAnswer): unknown
		expected: unknown
	}>([
		{
			name: 'V-3b attach of an unknown session -> the session-not-live line, exit 2',
			flags: [],
			refusalShown: (answer) => shownOf(answer),
			expected: {
				exitCode: 2,
				stdout: [],
				stderr: ['runner: refused: session unknown-session is not live: dialecte runner list'],
			},
		},
		{
			name: 'V-3b the same with --json -> the refusal object of session-not-live, exit 2',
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
					refusal: 'session-not-live',
					line: 'session unknown-session is not live: dialecte runner list',
				},
			},
		},
	])('$name', async ({ flags, refusalShown, expected }) => {
		const home = shortStateHome()
		try {
			const answer = await verbOf({
				argv: ['attach', 'unknown-session', ...flags],
				home: home.path,
				cwd: home.path,
			})

			expect(refusalShown(answer)).toEqual(expected)
		} finally {
			home.dispose()
		}
	})
})

describe('runner sub-verbs inside a runner agent -> refused, nothing sent', () => {
	it.skipIf(process.platform === 'win32').each<{ name: string; argv: string[] }>([
		{ name: 'V-5 list', argv: ['list'] },
		{ name: 'V-5 attach', argv: ['attach', SESSION] },
		{ name: 'V-5 send', argv: ['send', SESSION, 'hello'] },
		{ name: 'V-5 cancel', argv: ['cancel', SESSION] },
		{ name: 'V-5 answer', argv: ['answer', SESSION, 'r1', 'allow'] },
		{ name: 'V-5 stop', argv: ['stop', SESSION] },
	])('$name with DIALECTE_RUNNER_AGENT=1 -> answer-from-agent, exit 2', async ({ argv }) => {
		const home = shortStateHome()
		try {
			const answer = await verbOf({
				argv,
				home: home.path,
				cwd: home.path,
				env: { DIALECTE_RUNNER_AGENT: '1' },
			})

			expect(shownOf(answer)).toEqual({
				exitCode: 2,
				stdout: [],
				stderr: [
					'runner: refused: a runner agent cannot drive a runner session: this command runs inside one',
				],
			})
		} finally {
			home.dispose()
		}
	})

	it.skipIf(process.platform === 'win32')(
		'V-5 answer on a held request with DIALECTE_RUNNER_AGENT=1 -> refused, nothing sent: the request ends cancelled',
		async () => {
			await withHeldRun(async ({ run, reader, requestId }) => {
				const answer = await verbOfRun({
					run,
					argv: ['answer', SESSION, requestId, 'allow'],
					env: { DIALECTE_RUNNER_AGENT: '1' },
				})
				expect(shownOf(answer)).toEqual({
					exitCode: 2,
					stdout: [],
					stderr: [
						'runner: refused: a runner agent cannot drive a runner session: this command runs inside one',
					],
				})
				// had the verb sent its allow, the agent would have it: the case's cancel answers the held request
				reader.send({ type: 'cancel', id: 'own' })
				await run.running

				expect(permissionAnswersOf(run.fake)).toEqual([{ outcome: 'cancelled' }])
			})
		},
		30_000,
	)
})

describe('runner run inside a runner agent -> refused, nothing started', () => {
	it.skipIf(process.platform === 'win32')(
		'V-5b run with DIALECTE_RUNNER_AGENT=1 -> answer-from-agent on stderr, exit 2, no agent started, nothing recorded',
		async () => {
			const lot = runnerLotOf({ station: 'test-writer', step: 1 })
			const fake = fakeClaudeRowOf({ script: { turns: [] } })
			const kit = runnerDepsOf({ lot, rows: { acp: [fake.row] } })
			try {
				const answer = await verbOf({
					argv: ['run', lot.name],
					home: kit.home.path,
					cwd: lot.worktree,
					env: { DIALECTE_RUNNER_AGENT: '1' },
					deps: ({ base }) => ({ ...kit.deps, out: base.out }),
				})

				expect(shownOf(answer)).toEqual({
					exitCode: 2,
					stdout: [],
					stderr: [
						'runner: refused: a runner agent cannot drive a runner session: this command runs inside one',
					],
				})
				expect(caseEventsOf(lot)).toEqual([])
				expect(fake.pid()).toBeUndefined()
			} finally {
				kit.home.dispose()
				fake.dispose()
			}
		},
	)
})
