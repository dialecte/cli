/**
 * What the cases of the `runner` sub-verbs against a live run share: the turns a run plays, a reader that has its
 * hello, the verb run over the run's state home, and the waits for the run to be ready for a verb.
 */
import { END_TURN, eventually } from '../../factory/runner/__tests__/chat-kit.ts'
import { RUN_BUDGET } from '../../factory/runner/run-budget.constants.ts'
import { createSystemClock } from '../../lib/progress/system-clock.ts'
import { eventFrameOf, frameWhere, runReaderOf } from './relay-case.ts'
import { verbOf } from './runner-verb-case.ts'
import { withStationCase } from './station-case.ts'

import { expect } from 'vitest'

import type { FakeTurn } from '../../factory/runner/__tests__/fake-acp-script.types.ts'
import type { RelayReader } from '../../factory/runner/__tests__/relay-kit.ts'
import type { Clock } from '../../factory/runner/runner.types.ts'
import type { VerbAnswer } from './runner-verb-case.ts'
import type { StationCase } from './station-case.ts'

export const SESSION = 'session-claude'

/** No run of a case stalls while a verb of the case is on its way, however slow the machine. */
export const PATIENT_BOUNDS = { stallMs: 60_000, budget: RUN_BUDGET }

const OPTIONS = [
	{ optionId: 'allow-once-id', name: 'Once', kind: 'allow_once' },
	{ optionId: 'reject-once-id', name: 'No', kind: 'reject_once' },
]

/** A turn that waits for a cancel and ends cancelled. */
export const SILENT_TURN: FakeTurn = {
	steps: [{ kind: 'wait-for-cancel' }],
	end: { kind: 'cancelled' },
}

/** A turn that asks to run a command, held for a person, then ends. */
export const ASKING_TURN: FakeTurn = {
	steps: [
		{
			kind: 'permission',
			options: OPTIONS,
			toolCall: { kind: 'execute', title: 'Print the folder', rawInput: { command: 'echo done' } },
		},
	],
	end: END_TURN,
}

/** A run holding a command for the case: its turn is in flight until the case, or the case's end, allows it. */
export type HeldRun = { run: StationCase; reader: RelayReader; requestId: string }

/** Allows the held command from the reader; nothing happens to the run when it is no longer pending. */
export function allowOf(held: { reader: RelayReader; requestId: string }): void {
	held.reader.send({ type: 'answer', id: 'case', requestId: held.requestId, decision: 'allow' })
}

/** A station run whose first turn holds a command; `check` runs on it, then the command is allowed. */
export async function withHeldRun(check: (held: HeldRun) => Promise<void>): Promise<void> {
	await withHeldTurn({ turn: ASKING_TURN, check })
}

/** The same with a turn of the case's own, which holds a command too. */
export async function withHeldTurn(params: {
	turn: FakeTurn
	check(held: HeldRun): Promise<void>
}): Promise<void> {
	await withStationCase({
		station: 'test-writer',
		step: 1,
		script: { turns: [params.turn] },
		bounds: PATIENT_BOUNDS,
		check: async (run) => {
			const reader = await liveReaderOf(run)
			const requestId = await heldRequestOf(reader)
			try {
				await params.check({ run, reader, requestId })
			} finally {
				allowOf({ reader, requestId })
			}
		},
	})
}

/** Runs `attach` on a held run and allows the command once the attach says its first line, so it ends with the run. */
export async function attachThroughOf(held: HeldRun): Promise<VerbAnswer> {
	const said: string[] = []
	const attached = verbOf({
		argv: ['attach', SESSION],
		home: held.run.home.path,
		cwd: held.run.lot.worktree,
		deps: ({ base }) => ({
			...base,
			out: (line) => {
				said.push(line)
				base.out(line)
			},
		}),
	})
	await eventually({ check: () => said.length > 0, milliseconds: SAID_WAIT_MILLISECONDS })
	allowOf(held)
	return await attached
}

const SAID_WAIT_MILLISECONDS = 20_000

/** The system clock, except that a 5 000 ms timer never fires: a stop's follow-up cannot end the run under the case. */
export function withoutFollowUpClock(): Clock {
	const system = createSystemClock()
	return {
		now: () => system.now(),
		sleep: (milliseconds) => system.sleep(milliseconds),
		clearTimeout: (timer) => system.clearTimeout(timer),
		setTimeout: ({ callback, milliseconds }) =>
			system.setTimeout(
				milliseconds === 5_000
					? { callback: () => undefined, milliseconds: 0 }
					: { callback, milliseconds },
			),
	}
}

const readers: RelayReader[] = []

/** Closes the readers the cases opened; each file calls it after each case. */
export function endVerbCases(): void {
	for (const reader of readers.splice(0)) reader.close()
}

/** A reader that has its hello: the run is live. */
export async function liveReaderOf(run: StationCase): Promise<RelayReader> {
	const reader = await runReaderOf({ home: run.home.path })
	readers.push(reader)
	const hello = await frameWhere({ reader, isWanted: (frame) => frame.type === 'hello' })
	expect(hello).toMatchObject({ type: 'hello' })
	return reader
}

/** The verb run over the run's state home, from the lot's worktree. */
export function verbOfRun(params: {
	run: StationCase
	argv: string[]
	env?: Record<string, string>
}) {
	return verbOf({
		argv: params.argv,
		home: params.run.home.path,
		cwd: params.run.lot.worktree,
		...(params.env !== undefined && { env: params.env }),
	})
}

/** The id of the permission the run holds. */
export async function heldRequestOf(reader: RelayReader): Promise<string> {
	const asked = await eventFrameOf({ reader, kind: 'permission-asked' })
	expect(asked).toMatchObject({ type: 'event' })
	return asked?.type === 'event' && asked.event.kind === 'permission-asked'
		? asked.event.requestId
		: ''
}

/** Waits for the station's prompt to start, so a turn is in flight; answers its prompt id. */
export async function inFlightOf(reader: RelayReader): Promise<string> {
	const started = await eventFrameOf({ reader, kind: 'prompt-started' })
	expect(started).toMatchObject({ type: 'event' })
	return started?.type === 'event' && started.event.kind === 'prompt-started'
		? started.event.promptId
		: ''
}
