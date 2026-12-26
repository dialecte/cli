/**
 * What `runner run` and `runner attach` put on the streams through the cli's own printing: JSON that parses whatever
 * the agent said or the lot answered, and the watch line of an exit with no code. The lines are written out here.
 */
import { END_TURN } from '../factory/runner/__tests__/chat-kit.ts'
import { fakeClaudeRowOf } from '../factory/runner/__tests__/fake-agent-row.ts'
import { runAddressOf } from './__tests__/relay-case.ts'
import { runnerDepsOf, runnerLotOf } from './__tests__/runner-station-kit.ts'
import { runnerFaultsOf } from './__tests__/runner-verb-case.ts'
import { fakeRelayAt } from './__tests__/runner-verb-fake-relay.ts'
import { printedRunOf } from './__tests__/runner-verb-print.ts'
import {
	allowOf,
	ASKING_TURN,
	endVerbCases,
	SESSION,
	withHeldRun,
	withHeldTurn,
} from './__tests__/runner-verb-run.ts'
import { defaultRunnerDeps } from './runner-deps.ts'

import { afterEach, describe, expect, it } from 'vitest'

import type { FakeTurn } from '../factory/runner/__tests__/fake-acp-script.types.ts'
import type { PrintedRun } from './__tests__/runner-verb-print.ts'
import type { StationCase } from './__tests__/station-case.ts'

afterEach(endVerbCases)

/** Runs `runner run <lot> <flags>` with an end the lot refuses, through the cli's printing. */
async function refusedEndOf(flags: string[]): Promise<PrintedRun> {
	const lot = runnerLotOf({ station: 'test-writer', step: 1 })
	const fake = fakeClaudeRowOf({ script: { turns: [{ steps: [], end: END_TURN }] } })
	const kit = runnerDepsOf({ lot, rows: { acp: [fake.row] } })
	try {
		return await printedRunOf({
			argv: ['run', lot.name, ...flags],
			cwd: lot.worktree,
			env: { ...process.env, ...kit.home.env },
			deps: {
				...kit.deps,
				station: (call) =>
					call.words.includes('end')
						? { exitCode: 2, lines: ['the end is refused'] }
						: kit.deps.station(call),
			},
		})
	} finally {
		kit.home.dispose()
		fake.dispose()
	}
}

/** Runs `runner <argv>` on a live run, through the cli's printing. */
function printedOnRun(params: {
	run: StationCase
	argv: string[]
	onOut?(line: string): void
}): Promise<PrintedRun> {
	const env = { ...process.env, XDG_STATE_HOME: params.run.home.path }
	const cwd = params.run.lot.worktree
	const deps = defaultRunnerDeps({ env, cwd, out: () => undefined })
	const { argv, onOut } = params
	return printedRunOf({ argv, cwd, env, deps, ...(onOut !== undefined && { onOut }) })
}

/** Runs `runner <argv>` against a relay on the live run that says hello, then `frames`, then closes. */
async function printedAgainstFrames(params: {
	run: StationCase
	argv: string[]
	frames: readonly object[]
}): Promise<PrintedRun> {
	const { run, argv, frames } = params
	const lines = frames.map((frame) => `${JSON.stringify(frame)}\n`).join('')
	const relay = await fakeRelayAt({
		run,
		path: runAddressOf({ home: run.home.path })?.path ?? '',
		answer: ({ socket, helloLine }) => socket.end(`${helloLine}${lines}`),
	})
	try {
		return await printedOnRun({ run, argv })
	} finally {
		relay.close()
	}
}

function linesOf(text: string): string[] {
	return text.split('\n').filter((line) => line !== '')
}

describe('runner run through the print path, an end the lot refuses -> the report on stdout, the refusal on stderr', () => {
	it.skipIf(process.platform === 'win32')(
		'--json -> stdout is one object valid against the schema, exit 1',
		async () => {
			const printed = await refusedEndOf(['--json'])

			expect(runnerFaultsOf(printed.stdout)).toEqual([])
			expect(JSON.parse(printed.stdout)).toMatchObject({ schema: 1, kind: 'run', exit: 0 })
			expect(printed.exitCode).toBe(1)
			expect(printed.stderr).toContain('the end is refused\n')
		},
	)

	it.skipIf(process.platform === 'win32')(
		'as text -> the ended line last on stdout, the refusal on stderr, exit 1',
		async () => {
			const printed = await refusedEndOf([])

			expect(linesOf(printed.stdout).at(-1)).toMatch(
				/^runner: \S+ test-writer step 1 ended no verdict, exit 0 /,
			)
			expect({ exitCode: printed.exitCode, stderr: printed.stderr }).toEqual({
				exitCode: 1,
				stderr: 'the end is refused\n',
			})
		},
	)
})

/** DEL, a C1 control and a right-to-left override. */
const HOSTILE_TEXT = 'a\u007fb\u009bc\u202ed'

/** A line separator: sent as a frame, the runner's reading of the agent's own lines not being under test. */
const SEPARATOR_TEXT = 'd\u2028e'

/** The frame of a chunk of agent text, as `attach --json` says it. */
function chunkFrameOf(text: string): unknown {
	return expect.objectContaining({
		type: 'event',
		event: expect.objectContaining({
			update: expect.objectContaining({ content: { type: 'text', text } }),
		}),
	})
}

/** What `attach --json` printed: exit 0, nothing on stderr, every line one object valid against the schema. */
function framesOf(printed: PrintedRun): unknown[] {
	expect({ exitCode: printed.exitCode, stderr: printed.stderr }).toEqual({
		exitCode: 0,
		stderr: '',
	})
	const lines = linesOf(printed.stdout)
	expect(lines.flatMap((line) => runnerFaultsOf(line))).toEqual([])
	return lines.map((line) => JSON.parse(line) as unknown)
}

describe('runner attach --json through the print path: any agent text -> every line parses and validates', () => {
	it.skipIf(process.platform === 'win32')(
		'a chunk with DEL, a C1 and a bidi mark -> one valid object a line, the text whole',
		async () => {
			const turn: FakeTurn = {
				steps: [{ kind: 'chunk', text: HOSTILE_TEXT }, ...ASKING_TURN.steps],
				end: END_TURN,
			}
			await withHeldTurn({
				turn,
				check: async ({ run, reader, requestId }) => {
					const printed = await printedOnRun({
						run,
						argv: ['attach', SESSION, '--json'],
						onOut: () => allowOf({ reader, requestId }),
					})

					expect(framesOf(printed)).toContainEqual(chunkFrameOf(HOSTILE_TEXT))
				},
			})
		},
		30_000,
	)
})

describe('runner attach --json through the print path: a relayed text holding U+2028 -> it parses', () => {
	it.skipIf(process.platform === 'win32')(
		'an event frame with U+2028 in its text -> one valid object a line, the text whole',
		async () => {
			await withHeldRun(async ({ run }) => {
				const update = {
					sessionUpdate: 'agent_message_chunk',
					content: { type: 'text', text: SEPARATOR_TEXT },
				}
				const printed = await printedAgainstFrames({
					run,
					argv: ['attach', SESSION, '--json'],
					frames: [
						{ type: 'event', seq: 1, event: { kind: 'update', update } },
						{ type: 'ended', outcome: { kind: 'ended', stopReason: 'end_turn' }, exit: 0 },
					],
				})

				expect(framesOf(printed)).toContainEqual(chunkFrameOf(SEPARATOR_TEXT))
			})
		},
		20_000,
	)
})

describe('runner attach: an exit with neither a code nor a signal -> exit alone', () => {
	it.skipIf(process.platform === 'win32')(
		'an exit event with a null code and a null signal -> the line `exit`',
		async () => {
			await withHeldRun(async ({ run }) => {
				const exit = { code: null, signal: null, stderrTail: '' }
				const frames = [
					{ type: 'event', seq: 1, event: { kind: 'exit', exit } },
					{ type: 'ended', outcome: { kind: 'exited', exit }, exit: 14 },
				]
				const printed = await printedAgainstFrames({ run, argv: ['attach', SESSION], frames })

				expect(linesOf(printed.stdout).slice(1)).toEqual([
					'exit',
					'runner: session session-claude ended: exited, exit 14',
				])
			})
		},
		20_000,
	)
})

describe('runner attach: an exit with a code or a signal -> it names it', () => {
	it.skipIf(process.platform === 'win32').each<{
		name: string
		exit: { code: number | null; signal: string | null; stderrTail: string }
		line: string
	}>([
		{
			name: 'an exit event with code 3 -> the line `exit 3`',
			exit: { code: 3, signal: null, stderrTail: '' },
			line: 'exit 3',
		},
		{
			name: 'an exit event with signal SIGKILL -> the line `exit SIGKILL`',
			exit: { code: null, signal: 'SIGKILL', stderrTail: '' },
			line: 'exit SIGKILL',
		},
	])(
		'$name',
		async ({ exit, line }) => {
			await withHeldRun(async ({ run }) => {
				const frames = [
					{ type: 'event', seq: 1, event: { kind: 'exit', exit } },
					{ type: 'ended', outcome: { kind: 'exited', exit }, exit: 14 },
				]

				const printed = await printedAgainstFrames({ run, argv: ['attach', SESSION], frames })

				expect(linesOf(printed.stdout)[1]).toBe(line)
			})
		},
		20_000,
	)
})
