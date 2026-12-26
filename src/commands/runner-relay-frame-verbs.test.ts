/**
 * The `runner` send, cancel, answer and stop sub-verbs against a live run: one acknowledgement each, no pending
 * request, a session not live, and a prompt refused after a stop. The lines are written out here, never read from
 * the constants under test.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { END_TURN, promptTextsOf } from '../factory/runner/__tests__/chat-kit.ts'
import { shortStateHome } from '../factory/runner/__tests__/relay-kit.ts'
import { runAddressOf } from './__tests__/relay-case.ts'
import { runnerFaultsOf, shownOf, verbOf } from './__tests__/runner-verb-case.ts'
import { fakeRelayAt } from './__tests__/runner-verb-fake-relay.ts'
import {
	allowOf,
	ASKING_TURN,
	attachThroughOf,
	endVerbCases,
	heldRequestOf,
	inFlightOf,
	liveReaderOf,
	PATIENT_BOUNDS,
	SESSION,
	SILENT_TURN,
	verbOfRun,
	withHeldRun,
	withHeldTurn,
	withoutFollowUpClock,
} from './__tests__/runner-verb-run.ts'
import { startAndEndOf, withStationCase } from './__tests__/station-case.ts'

import { afterEach, describe, expect, it } from 'vitest'

import type { FakeTurn } from '../factory/runner/__tests__/fake-acp-script.types.ts'
import type { RelayReader } from '../factory/runner/__tests__/relay-kit.ts'
import type { StationCase } from './__tests__/station-case.ts'
import type { Socket } from 'node:net'

afterEach(endVerbCases)

type FrameRow = {
	name: string
	turns: readonly FakeTurn[]
	/** Waits for the run to be ready for the verb, and answers the permission it names (empty when none). */
	ready(reader: RelayReader): Promise<string>
	argvOf(request: string): string[]
	lineOf(request: string): RegExp
	result: string
}

const FRAME_ROWS: readonly FrameRow[] = [
	{
		name: 'send',
		turns: [ASKING_TURN, { steps: [], end: END_TURN }],
		ready: heldRequestOf,
		argvOf: () => ['send', SESSION, 'also run the lint'],
		lineOf: () => /^runner: prompt \S+ queued in session-claude$/,
		result: 'queued',
	},
	{
		name: 'cancel',
		turns: [SILENT_TURN],
		ready: inFlightOf,
		argvOf: () => ['cancel', SESSION],
		lineOf: () => /^runner: cancel sent to session-claude$/,
		result: 'cancel-sent',
	},
	{
		name: 'answer',
		turns: [ASKING_TURN],
		ready: heldRequestOf,
		argvOf: (request) => ['answer', SESSION, request, 'allow'],
		lineOf: (request) => new RegExp(`^runner: permission ${request} answered allow$`),
		result: 'answered',
	},
	{
		name: 'stop',
		turns: [SILENT_TURN],
		ready: inFlightOf,
		argvOf: () => ['stop', SESSION],
		lineOf: () =>
			/^runner: stopping session-claude: the station ends as stopped, and another client may load the session once it is closed$/,
		result: 'stopping',
	},
]

describe('runner send, cancel, answer and stop: a live run -> one acknowledgement line, exit 0', () => {
	it.skipIf(process.platform === 'win32').each(FRAME_ROWS)(
		'V-4a $name -> its one ack line, exit 0',
		async ({ turns, ready, argvOf, lineOf }) => {
			await withStationCase({
				station: 'test-writer',
				step: 1,
				script: { turns: [...turns] },
				bounds: PATIENT_BOUNDS,
				check: async (run) => {
					const reader = await liveReaderOf(run)
					const request = await ready(reader)

					const answer = await verbOfRun({ run, argv: argvOf(request) })

					allowOf({ reader, requestId: request })
					expect(shownOf(answer)).toEqual({
						exitCode: 0,
						stdout: [expect.stringMatching(lineOf(request))],
						stderr: [],
					})
				},
			})
		},
		20_000,
	)

	it.skipIf(process.platform === 'win32').each(FRAME_ROWS)(
		'V-4a $name --json -> one ack object valid against the schema, exit 0',
		async ({ turns, ready, argvOf, result }) => {
			await withStationCase({
				station: 'test-writer',
				step: 1,
				script: { turns: [...turns] },
				bounds: PATIENT_BOUNDS,
				check: async (run) => {
					const reader = await liveReaderOf(run)
					const request = await ready(reader)

					const answer = await verbOfRun({ run, argv: [...argvOf(request), '--json'] })

					allowOf({ reader, requestId: request })
					expect(answer.exitCode).toBe(0)
					expect(runnerFaultsOf(answer.output)).toEqual([])
					expect(JSON.parse(answer.output)).toMatchObject({
						schema: 1,
						kind: 'ack',
						session: SESSION,
						result,
					})
				},
			})
		},
		20_000,
	)
})

describe('runner answer and send: no pending request -> exit 1; a session not live -> exit 2', () => {
	it.skipIf(process.platform === 'win32')(
		'V-4b answer naming no pending request -> the not-pending line, exit 1',
		async () => {
			await withHeldRun(async ({ run }) => {
				const answer = await verbOfRun({ run, argv: ['answer', SESSION, 'nope', 'allow'] })

				expect(shownOf(answer)).toEqual({
					exitCode: 1,
					stdout: [],
					stderr: ['runner: permission nope is not pending in session-claude'],
				})
			})
		},
		20_000,
	)

	it.skipIf(process.platform === 'win32')(
		'V-4c send to a session that is not live -> the session-not-live line, exit 2',
		async () => {
			const home = shortStateHome()
			try {
				const answer = await verbOf({
					argv: ['send', 'gone-session', 'hello'],
					home: home.path,
					cwd: home.path,
				})

				expect(shownOf(answer)).toEqual({
					exitCode: 2,
					stdout: [],
					stderr: ['runner: refused: session gone-session is not live: dialecte runner list'],
				})
			} finally {
				home.dispose()
			}
		},
	)

	it.skipIf(process.platform === 'win32')(
		'send after stop -> refused with its line, exit 2, the refused prompt not counted on the end nor sent to the agent',
		async () => {
			const gate = shortStateHome()
			const released = join(gate.path, 'turn-end')
			try {
				await withStationCase({
					station: 'test-writer',
					step: 1,
					script: {
						turns: [
							{
								steps: [{ kind: 'wait-for-file', path: released }],
								end: { kind: 'cancelled' },
								ignoreCancel: true,
							},
						],
					},
					bounds: PATIENT_BOUNDS,
					deps: () => ({ clock: withoutFollowUpClock() }),
					check: async (run) => {
						try {
							const reader = await liveReaderOf(run)
							await inFlightOf(reader)
							const stopped = await verbOfRun({ run, argv: ['stop', SESSION] })
							expect(stopped.exitCode).toBe(0)

							const sent = await verbOfRun({ run, argv: ['send', SESSION, 'one more thing'] })
							expect(shownOf(sent)).toEqual({
								exitCode: 2,
								stdout: [],
								stderr: ['runner: refused: the run is ending: no prompt is accepted'],
							})
							writeFileSync(released, '')
							const report = await run.running

							expect(report).toMatchObject({
								result: { outside: { prompts: 0, answers: 0, cancels: 0 } },
							})
							expect(promptTextsOf(run.fake)).toHaveLength(1)
							expect(startAndEndOf(run.recorded()).end?.runner).toMatchObject({
								outside: { prompts: 0, answers: 0, cancels: 0 },
							})
						} finally {
							writeFileSync(released, '')
						}
					},
				})
			} finally {
				gate.dispose()
			}
		},
		30_000,
	)
})

describe('runner attach: an event with no line of its own -> its line among the event lines', () => {
	it.skipIf(process.platform === 'win32')(
		'V-3c (a) a request the runner does not serve -> unsupported request <method>',
		async () => {
			const turn: FakeTurn = {
				steps: [{ kind: 'fs-read', path: '/nonexistent/notes.txt' }, ...ASKING_TURN.steps],
				end: END_TURN,
			}
			await withHeldTurn({
				turn,
				check: async (held) => {
					const answer = await attachThroughOf(held)

					expect(shownOf(answer).stdout).toContain('unsupported request fs/read_text_file')
					expect(answer.exitCode).toBe(0)
				},
			})
		},
		30_000,
	)

	it.skipIf(process.platform === 'win32')(
		'V-3c (b) a reader of the run throws -> runner: a reader of the run failed and was dropped: <reason>',
		async () => {
			let thrown = false
			await withStationCase({
				station: 'test-writer',
				step: 1,
				script: { turns: [ASKING_TURN] },
				bounds: PATIENT_BOUNDS,
				deps: () => ({
					out: () => {
						if (thrown) return
						thrown = true
						throw new Error('the held lines cannot be printed')
					},
				}),
				check: async (run) => {
					const reader = await liveReaderOf(run)
					const requestId = await heldRequestOf(reader)
					const answer = await attachThroughOf({ run, reader, requestId })

					expect(shownOf(answer).stdout).toContain(
						'runner: a reader of the run failed and was dropped: the held lines cannot be printed',
					)
					expect(answer.exitCode).toBe(0)
				},
			})
		},
		30_000,
	)
})

/** Runs `argv` against a relay that says hello and then does `answer`, on a live run. */
async function withFailingRelay(params: {
	answer(connection: { socket: Socket; helloLine: string }): void
	argv: string[]
	check(shown: { run: StationCase; answer: ReturnType<typeof shownOf> }): void
}): Promise<void> {
	await withHeldRun(async ({ run }) => {
		const path = runAddressOf({ home: run.home.path })?.path ?? ''
		const relay = await fakeRelayAt({ run, path, answer: params.answer })
		try {
			const answer = await verbOfRun({ run, argv: params.argv })

			params.check({ run, answer: shownOf(answer) })
		} finally {
			relay.close()
		}
	})
}

describe('runner attach and send: a relay that fails mid-talk -> refused with its line, exit 2', () => {
	it.skipIf(process.platform === 'win32')(
		'V-9a a relay closing after its hello -> attach says it closed before the run ended, exit 2',
		async () => {
			await withFailingRelay({
				answer: ({ socket, helloLine }) => socket.end(helloLine),
				argv: ['attach', SESSION],
				check: ({ run, answer }) => {
					expect(answer).toEqual({
						exitCode: 2,
						stdout: [
							`runner: attached to session-claude (${run.lot.name} test-writer step 1, run ${startAndEndOf(run.recorded()).start?.id})`,
						],
						stderr: [
							'runner: refused: the relay of session session-claude closed before the run ended: attach again to replay what it holds',
						],
					})
				},
			})
		},
		20_000,
	)

	it.skipIf(process.platform === 'win32')(
		'V-9b a relay silent after its hello -> send says it gave no answer within 5000 ms, exit 2',
		async () => {
			await withFailingRelay({
				answer: ({ socket, helloLine }) => socket.write(helloLine),
				argv: ['send', SESSION, 'also run the lint'],
				check: ({ answer }) => {
					expect(answer).toEqual({
						exitCode: 2,
						stdout: [],
						stderr: [
							'runner: refused: the relay of session session-claude gave no answer within 5000 ms',
						],
					})
				},
			})
		},
		20_000,
	)
})
