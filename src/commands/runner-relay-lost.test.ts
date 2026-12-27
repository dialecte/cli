/**
 * A reader whose relay goes away (design SO5-A sections 4 and 6.2): an `attach` of the real cli dropped for falling
 * behind is told to attach again, and the next one replays everything; once the socket is gone, `attach` says so.
 */
import { END_TURN, eventually, valueWithin } from '../factory/runner/__tests__/chat-kit.ts'
import { RUN_BUDGET } from '../factory/runner/run-budget.constants.ts'
import { BIG_TEXT, SAFETY_MILLISECONDS } from './__tests__/relay-backlog.ts'
import { eventFramesOf, runAddressOf } from './__tests__/relay-case.ts'
import { shownOf } from './__tests__/runner-verb-case.ts'
import { verbChildOf } from './__tests__/runner-verb-child.ts'
import { fakeRelayAt } from './__tests__/runner-verb-fake-relay.ts'
import {
	allowOf,
	ASKING_TURN,
	endVerbCases,
	heldRequestOf,
	liveReaderOf,
	SESSION,
	verbOfRun,
} from './__tests__/runner-verb-run.ts'
import { startAndEndOf, withStationCase } from './__tests__/station-case.ts'

import { afterEach, describe, expect, it } from 'vitest'

import type { FakeTurn } from '../factory/runner/__tests__/fake-acp-script.types.ts'
import type { RelayReader } from '../factory/runner/__tests__/relay-kit.ts'
import type { VerbChild } from './__tests__/runner-verb-child.ts'

afterEach(endVerbCases)

/** No case's run stalls while a reader is stopped or a verb runs. */
const BOUNDS = { stallMs: 60_000, budget: RUN_BUDGET }

const OPTIONS = [
	{ optionId: 'allow-once-id', name: 'Once', kind: 'allow_once' },
	{ optionId: 'reject-once-id', name: 'No', kind: 'reject_once' },
]

const HELD = {
	kind: 'permission' as const,
	options: OPTIONS,
	toolCall: { kind: 'execute', title: 'Print the folder', rawInput: { command: 'echo done' } },
}

const CHUNKS = 12

/** The chunks between two held commands: a reader that reads has nothing queued at each hold. */
const CHUNKS_A_HOLD = 3

/** A command held, then 1.8 MB said, a command held again after every 450 KB. */
const FLOODING_TURN: FakeTurn = {
	steps: [
		HELD,
		...Array.from({ length: CHUNKS }, (_, index) => ({
			kind: 'chunk' as const,
			text: `${index} ${BIG_TEXT}`,
		})).flatMap((chunk, index) => ((index + 1) % CHUNKS_A_HOLD === 0 ? [chunk, HELD] : [chunk])),
	],
	end: END_TURN,
}

/** Every command held: the first, then one after each group of chunks. */
const HOLDS = 1 + CHUNKS / CHUNKS_A_HOLD

/** The run of V-9c stays silent while the stopped child exits and the second cli starts, so it stalls late. */
const FLOOD_BOUNDS = { stallMs: 300_000, budget: RUN_BUDGET }

/** The ids of the commands the watcher has seen the run hold. */
function askedOf(watcher: RelayReader): string[] {
	return eventFramesOf(watcher).flatMap(({ event }) =>
		event.kind === 'permission-asked' ? [event.requestId] : [],
	)
}

/** The id of the `nth` command the run holds, once the watcher has seen it. */
async function nthHeldOf(params: { watcher: RelayReader; nth: number }): Promise<string> {
	await eventually({
		check: () => askedOf(params.watcher).length >= params.nth,
		milliseconds: SAFETY_MILLISECONDS,
	})
	return askedOf(params.watcher)[params.nth - 1] ?? ''
}

const LOST_LINE =
	'runner: refused: the relay of session session-claude closed before the run ended: attach again to replay what it holds'

/** A cli started from its sources takes over 20 s on a loaded machine: a safety net, under the run's stall. */
const CHILD_WAIT_MILLISECONDS = 45_000

/** Whether the child printed its attached line, within the safety net. */
function attachedOf(child: VerbChild): Promise<boolean> {
	return eventually({
		check: () =>
			child.stdout().some((line) => line.startsWith('runner: attached to session-claude ')),
		milliseconds: CHILD_WAIT_MILLISECONDS,
	})
}

/** The number each chunk line of an attach starts with, in order. */
function chunkNumbersOf(lines: readonly string[]): number[] {
	return lines.flatMap((line) => {
		const found = /^update agent_message_chunk: (\d+) /u.exec(line)
		return found === null ? [] : [Number(found[1])]
	})
}

describe('runner attach: a reader dropped for falling behind -> told to attach again, which replays all', () => {
	it.skipIf(process.platform === 'win32')(
		'V-9c a stopped attach over 1 MiB behind -> the lost line, exit 2; a second attach shows every chunk and ends',
		async () => {
			await withStationCase({
				station: 'test-writer',
				step: 1,
				script: { turns: [FLOODING_TURN] },
				bounds: FLOOD_BOUNDS,
				check: async (run) => {
					const watcher = await liveReaderOf(run)
					const first = await nthHeldOf({ watcher, nth: 1 })
					const children: VerbChild[] = []
					try {
						const dropped = verbChildOf({ run, argv: ['attach', SESSION] })
						children.push(dropped)
						const isAttached = await attachedOf(dropped)
						dropped.stop()
						allowOf({ reader: watcher, requestId: first })
						for (let nth = 2; nth < HOLDS; nth++) {
							const requestId = await nthHeldOf({ watcher, nth })
							allowOf({ reader: watcher, requestId })
						}
						const last = await nthHeldOf({ watcher, nth: HOLDS })
						dropped.resume()
						const code = await valueWithin({
							promise: dropped.exited,
							milliseconds: CHILD_WAIT_MILLISECONDS,
						})

						expect({ isAttached, code, stderr: dropped.stderr() }).toEqual({
							isAttached: true,
							code: 2,
							stderr: [LOST_LINE],
						})

						const again = verbChildOf({ run, argv: ['attach', SESSION] })
						children.push(again)
						const isAgainAttached = await attachedOf(again)
						allowOf({ reader: watcher, requestId: last })
						const againCode = await valueWithin({
							promise: again.exited,
							milliseconds: CHILD_WAIT_MILLISECONDS,
						})

						expect({
							isAgainAttached,
							code: againCode,
							chunks: chunkNumbersOf(again.stdout()),
							last: again.stdout().at(-1),
						}).toEqual({
							isAgainAttached: true,
							code: 0,
							chunks: Array.from({ length: CHUNKS }, (_, index) => index),
							last: 'runner: session session-claude ended: end_turn, exit 0',
						})
					} finally {
						// a failed check leaves a command held: allow all, so the run ends without its stall
						for (const requestId of askedOf(watcher)) allowOf({ reader: watcher, requestId })
						for (const child of children) child.kill()
					}
				},
			})
		},
		240_000,
	)
})

describe('runner attach: the socket gone after a lost relay -> its line, exit 2', () => {
	it.skipIf(process.platform === 'win32')(
		'V-9d a second attach once the server is closed -> the relay socket is gone, exit 2',
		async () => {
			await withStationCase({
				station: 'test-writer',
				step: 1,
				script: { turns: [ASKING_TURN] },
				bounds: BOUNDS,
				check: async (run) => {
					const watcher = await liveReaderOf(run)
					const requestId = await heldRequestOf(watcher)
					const path = runAddressOf({ home: run.home.path })?.path ?? ''
					const relay = await fakeRelayAt({
						run,
						path,
						answer: ({ socket, helloLine }) => socket.end(helloLine),
					})
					await verbOfRun({ run, argv: ['attach', SESSION] })
					relay.close()

					const answer = await verbOfRun({ run, argv: ['attach', SESSION] })
					watcher.send({ type: 'answer', id: 'a-1', requestId, decision: 'allow' })
					await run.running

					expect(startAndEndOf(run.recorded()).end).toBeDefined()
					expect(shownOf(answer)).toEqual({
						exitCode: 2,
						stdout: [],
						stderr: [
							`runner: refused: the relay socket of session session-claude is gone: ${path}`,
						],
					})
				},
			})
		},
		30_000,
	)
})
